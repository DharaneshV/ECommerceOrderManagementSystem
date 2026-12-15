using System.Net;
using System.Net.Http.Json;
using ECommerce.Api.Controllers;
using ECommerce.Api.Data;
using ECommerce.Api.Models;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;

namespace ECommerce.Api.Tests;

[Collection(DatabaseIntegrationCollection.Name)]
public sealed class CartAndOrderTests(IntegrationApiFactory factory)
{
    [Fact]
    public async Task Cart_ValidatesQuantitiesStockTotalsAndRemoval()
    {
        var (_, token) = await factory.CreateAuthenticatedUserAsync(
            $"cart-user-{Guid.NewGuid():N}@example.com", "ValidPass123!");
        var categoryId = await factory.SeedCategoryAsync($"CartCat-{Guid.NewGuid():N}");
        var activeProductId = await factory.SeedProductAsync($"Widget-{Guid.NewGuid():N}", 25.50m, categoryId, initialStock: 3);
        var inactiveProductId = await factory.SeedProductAsync($"Inactive-{Guid.NewGuid():N}", 10m, categoryId, initialStock: 5, isActive: false);

        using var client = factory.CreateApiClient();
        IntegrationApiFactory.Authorize(client, token);

        Assert.Equal(HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync("/api/cart/items", new AddCartItemRequest(activeProductId, 0))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,
            (await client.PostAsJsonAsync("/api/cart/items", new AddCartItemRequest(999999, 1))).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict,
            (await client.PostAsJsonAsync("/api/cart/items", new AddCartItemRequest(inactiveProductId, 1))).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict,
            (await client.PostAsJsonAsync("/api/cart/items", new AddCartItemRequest(activeProductId, 4))).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent,
            (await client.PostAsJsonAsync("/api/cart/items", new AddCartItemRequest(activeProductId, 2))).StatusCode);

        var cart = await client.GetFromJsonAsync<CartResponse>("/api/cart");
        Assert.NotNull(cart);
        var line = Assert.Single(cart.Items);
        Assert.Equal(51.00m, line.LineTotal);
        Assert.Equal(51.00m, cart.Total);
        Assert.Equal(3, line.AvailableStock);

        Assert.Equal(HttpStatusCode.Conflict,
            (await client.PutAsJsonAsync($"/api/cart/items/{activeProductId}", new UpdateCartItemRequest(5))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent,
            (await client.PutAsJsonAsync($"/api/cart/items/{activeProductId}", new UpdateCartItemRequest(3))).StatusCode);

        var updatedCart = await client.GetFromJsonAsync<CartResponse>("/api/cart");
        Assert.Equal(76.50m, updatedCart?.Total);

        Assert.Equal(HttpStatusCode.NoContent,
            (await client.DeleteAsync($"/api/cart/items/{activeProductId}")).StatusCode);
        var emptyCart = await client.GetFromJsonAsync<CartResponse>("/api/cart");
        Assert.Empty(emptyCart!.Items);
    }

    [Fact]
    public async Task Checkout_CreatesOrderSnapshotsPricesDeductsStockAndEnforcesOwnershipAndCancel()
    {
        var (_, customerAToken) = await factory.CreateAuthenticatedUserAsync(
            $"custA-{Guid.NewGuid():N}@example.com", "ValidPass123!");
        var (_, customerBToken) = await factory.CreateAuthenticatedUserAsync(
            $"custB-{Guid.NewGuid():N}@example.com", "ValidPass123!");
        var (_, adminToken) = await factory.CreateAuthenticatedUserAsync(
            $"admin-ord-{Guid.NewGuid():N}@example.com", "ValidPass123!", isAdmin: true);

        var categoryId = await factory.SeedCategoryAsync($"OrderCat-{Guid.NewGuid():N}");
        var productId = await factory.SeedProductAsync($"Headset-{Guid.NewGuid():N}", 100m, categoryId, initialStock: 5);

        using var clientA = factory.CreateApiClient();
        IntegrationApiFactory.Authorize(clientA, customerAToken);

        // Empty cart checkout rejected
        var emptyCheckout = await clientA.PostAsJsonAsync(
            "/api/orders/checkout",
            new CheckoutRequest("123 Main St", "Simulated Card"));
        Assert.Equal(HttpStatusCode.Conflict, emptyCheckout.StatusCode);

        // Add 2 items
        Assert.Equal(HttpStatusCode.NoContent,
            (await clientA.PostAsJsonAsync("/api/cart/items", new AddCartItemRequest(productId, 2))).StatusCode);

        // Missing delivery address rejected
        var missingAddress = await clientA.PostAsJsonAsync(
            "/api/orders/checkout",
            new CheckoutRequest("   ", "Simulated Card"));
        Assert.Equal(HttpStatusCode.BadRequest, missingAddress.StatusCode);

        // Successful checkout
        var checkoutResponse = await clientA.PostAsJsonAsync(
            "/api/orders/checkout",
            new CheckoutRequest("221B Baker St, Bengaluru", "UPI (Simulated)"));
        Assert.Equal(HttpStatusCode.Created, checkoutResponse.StatusCode);
        var order = await checkoutResponse.Content.ReadFromJsonAsync<OrderDetailsResponse>();
        Assert.NotNull(order);
        Assert.Equal("Confirmed", order.Status);
        Assert.Equal(200m, order.Total);
        Assert.Equal("221B Baker St, Bengaluru", order.DeliveryAddress);
        Assert.Equal("UPI (Simulated)", order.PaymentMethod);
        Assert.Equal("Paid", order.PaymentStatus);

        // Cart is cleared
        var cartAfter = await clientA.GetFromJsonAsync<CartResponse>("/api/cart");
        Assert.Empty(cartAfter!.Items);

        // Change product price in catalog; historical order price stays 100m
        using var adminClient = factory.CreateApiClient();
        IntegrationApiFactory.Authorize(adminClient, adminToken);
        await adminClient.PutAsJsonAsync(
            $"/api/products/{productId}",
            new CreateProductRequest("Headset", 150m, categoryId));

        var historyItem = await clientA.GetFromJsonAsync<OrderDetailsResponse>($"/api/orders/{order.Id}");
        Assert.Equal(100m, Assert.Single(historyItem!.Items).UnitPrice);

        // Verify inventory dropped from 5 -> 3
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var stock = await db.Inventory.SingleAsync(i => i.ProductId == productId);
            Assert.Equal(3, stock.QuantityOnHand);
        }

        // Customer B cannot view or cancel Customer A's order
        using var clientB = factory.CreateApiClient();
        IntegrationApiFactory.Authorize(clientB, customerBToken);
        Assert.Equal(HttpStatusCode.Forbidden,
            (await clientB.GetAsync($"/api/orders/{order.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,
            (await clientB.PostAsync($"/api/orders/{order.Id}/cancel", null)).StatusCode);

        // Customer A cancels eligible order and stock is restored (3 -> 5)
        var cancelResponse = await clientA.PostAsync($"/api/orders/{order.Id}/cancel", null);
        Assert.Equal(HttpStatusCode.OK, cancelResponse.StatusCode);
        var cancelled = await cancelResponse.Content.ReadFromJsonAsync<OrderDetailsResponse>();
        Assert.Equal("Cancelled", cancelled?.Status);
        Assert.Equal("Refunded", cancelled?.PaymentStatus);

        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var stock = await db.Inventory.SingleAsync(i => i.ProductId == productId);
            Assert.Equal(5, stock.QuantityOnHand);
        }

        // Double cancellation rejected
        Assert.Equal(HttpStatusCode.Conflict,
            (await clientA.PostAsync($"/api/orders/{order.Id}/cancel", null)).StatusCode);
    }

    [Fact]
    public async Task Checkout_RollsBackTransactionWhenInsufficientStockOrSimulatedDecline()
    {
        var (userId, token) = await factory.CreateAuthenticatedUserAsync(
            $"rollback-{Guid.NewGuid():N}@example.com", "ValidPass123!");
        var categoryId = await factory.SeedCategoryAsync($"RollbackCat-{Guid.NewGuid():N}");
        var productId = await factory.SeedProductAsync($"Keyboard-{Guid.NewGuid():N}", 80m, categoryId, initialStock: 4);

        using var client = factory.CreateApiClient();
        IntegrationApiFactory.Authorize(client, token);

        Assert.Equal(HttpStatusCode.NoContent,
            (await client.PostAsJsonAsync("/api/cart/items", new AddCartItemRequest(productId, 3))).StatusCode);

        // Simulate payment decline via controller with Development environment
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var devEnv = new Mock<IWebHostEnvironment>();
            devEnv.Setup(e => e.EnvironmentName).Returns("Development");

            var controller = new OrdersController(db, devEnv.Object, NullLogger<OrdersController>.Instance);
            controller.ControllerContext = new Microsoft.AspNetCore.Mvc.ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new System.Security.Claims.ClaimsPrincipal(
                        new System.Security.Claims.ClaimsIdentity(new[]
                        {
                            new System.Security.Claims.Claim(
                                System.IdentityModel.Tokens.Jwt.JwtRegisteredClaimNames.Sub, userId)
                        }, "Bearer"))
                }
            };

            var declineResult = await controller.Checkout(
                new CheckoutRequest("45 MG Road", "Simulated Card", SimulateDecline: true),
                CancellationToken.None);

            Assert.IsType<ConflictObjectResult>(declineResult.Result);
        }

        // Verify no order saved, stock still 4, cart still has 3
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            Assert.False(await db.Orders.AnyAsync(o => o.UserId == userId));
            var stock = await db.Inventory.SingleAsync(i => i.ProductId == productId);
            Assert.Equal(4, stock.QuantityOnHand);

            // Reduce stock to 1 so checkout fails mid-transaction for insufficient stock
            stock.QuantityOnHand = 1;
            await db.SaveChangesAsync();
        }

        var insufficientResult = await client.PostAsJsonAsync(
            "/api/orders/checkout",
            new CheckoutRequest("45 MG Road", "Simulated Card"));
        Assert.Equal(HttpStatusCode.Conflict, insufficientResult.StatusCode);

        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            Assert.False(await db.Orders.AnyAsync(o => o.UserId == userId));
            var stock = await db.Inventory.SingleAsync(i => i.ProductId == productId);
            Assert.Equal(1, stock.QuantityOnHand);
        }
    }
}
