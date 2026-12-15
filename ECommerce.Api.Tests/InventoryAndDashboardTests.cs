using System.Net;
using System.Net.Http.Json;
using ECommerce.Api.Controllers;

namespace ECommerce.Api.Tests;

[Collection(DatabaseIntegrationCollection.Name)]
public sealed class InventoryAndDashboardTests(IntegrationApiFactory factory)
{
    [Fact]
    public async Task Inventory_SupportsSetAdjustConcurrencyLowStockAndOutOfStock()
    {
        var (_, adminToken) = await factory.CreateAuthenticatedUserAsync(
            $"admin-inv-{Guid.NewGuid():N}@example.com", "ValidPass123!", isAdmin: true);

        var categoryId = await factory.SeedCategoryAsync($"InvCat-{Guid.NewGuid():N}");
        var lowProductId = await factory.SeedProductAsync($"LowItem-{Guid.NewGuid():N}", 20m, categoryId, initialStock: 3);
        var zeroProductId = await factory.SeedProductAsync($"ZeroItem-{Guid.NewGuid():N}", 30m, categoryId, initialStock: 0);

        using var client = factory.CreateApiClient();
        IntegrationApiFactory.Authorize(client, adminToken);

        var allRows = await client.GetFromJsonAsync<List<InventoryResponse>>("/api/admin/inventory");
        Assert.NotNull(allRows);
        var lowRow = allRows.Single(r => r.ProductId == lowProductId);

        // Zero delta rejected
        Assert.Equal(HttpStatusCode.BadRequest,
            (await client.PatchAsJsonAsync($"/api/admin/inventory/{lowProductId}/adjust",
                new AdjustStockRequest(0, lowRow.RowVersion))).StatusCode);

        // Negative resulting stock rejected
        Assert.Equal(HttpStatusCode.Conflict,
            (await client.PatchAsJsonAsync($"/api/admin/inventory/{lowProductId}/adjust",
                new AdjustStockRequest(-5, lowRow.RowVersion))).StatusCode);

        // Valid adjustment (+4 => 7)
        var adjustResponse = await client.PatchAsJsonAsync(
            $"/api/admin/inventory/{lowProductId}/adjust",
            new AdjustStockRequest(4, lowRow.RowVersion));
        Assert.Equal(HttpStatusCode.OK, adjustResponse.StatusCode);
        var adjusted = await adjustResponse.Content.ReadFromJsonAsync<InventoryResponse>();
        Assert.Equal(7, adjusted?.QuantityOnHand);

        // Stale rowVersion rejected with 409 Conflict
        var staleAttempt = await client.PutAsJsonAsync(
            $"/api/admin/inventory/{lowProductId}",
            new SetStockRequest(12, lowRow.RowVersion));
        Assert.Equal(HttpStatusCode.Conflict, staleAttempt.StatusCode);

        // Low-stock and out-of-stock filters
        var lowStock = await client.GetFromJsonAsync<List<InventoryResponse>>("/api/admin/inventory/low-stock");
        Assert.Contains(lowStock!, r => r.ProductId == zeroProductId);
        Assert.DoesNotContain(lowStock!, r => r.ProductId == lowProductId);

        var outOfStock = await client.GetFromJsonAsync<List<InventoryResponse>>("/api/admin/inventory/out-of-stock");
        Assert.Contains(outOfStock!, r => r.ProductId == zeroProductId);
        Assert.DoesNotContain(outOfStock!, r => r.ProductId == lowProductId);
    }

    [Fact]
    public async Task Dashboard_AggregatesCustomersOrdersSalesAndProductSales()
    {
        var (_, customerToken) = await factory.CreateAuthenticatedUserAsync(
            $"dash-cust-{Guid.NewGuid():N}@example.com", "ValidPass123!");
        var (_, adminToken) = await factory.CreateAuthenticatedUserAsync(
            $"dash-admin-{Guid.NewGuid():N}@example.com", "ValidPass123!", isAdmin: true);

        var categoryId = await factory.SeedCategoryAsync($"DashCat-{Guid.NewGuid():N}");
        var productName = $"DashProd-{Guid.NewGuid():N}";
        var productId = await factory.SeedProductAsync(productName, 75m, categoryId, initialStock: 10);

        using var custClient = factory.CreateApiClient();
        IntegrationApiFactory.Authorize(custClient, customerToken);
        await custClient.PostAsJsonAsync("/api/cart/items", new AddCartItemRequest(productId, 2));
        var orderRes = await custClient.PostAsJsonAsync(
            "/api/orders/checkout",
            new CheckoutRequest("10 Residency Rd", "Simulated Card"));
        Assert.Equal(HttpStatusCode.Created, orderRes.StatusCode);

        using var adminClient = factory.CreateApiClient();
        IntegrationApiFactory.Authorize(adminClient, adminToken);
        var dashboard = await adminClient.GetFromJsonAsync<AdminDashboardResponse>("/api/admin/dashboard");

        Assert.NotNull(dashboard);
        Assert.True(dashboard.TotalProducts >= 1);
        Assert.True(dashboard.TotalCustomers >= 1);
        Assert.True(dashboard.ConfirmedOrders >= 1);
        Assert.True(dashboard.ConfirmedSales >= 150m);
        Assert.NotNull(dashboard.ProductSales);
        var productSale = Assert.Single(dashboard.ProductSales!, p => p.ProductId == productId);
        Assert.Equal(2, productSale.UnitsSold);
        Assert.Equal(150m, productSale.TotalRevenue);
    }
}
