using System.ComponentModel.DataAnnotations;
using System.Data;
using System.IdentityModel.Tokens.Jwt;
using ECommerce.Api.Data;
using ECommerce.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace ECommerce.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/orders")]
public class OrdersController(
    AppDbContext db,
    IWebHostEnvironment environment,
    ILogger<OrdersController> logger) : ControllerBase
{
    private const decimal MaxPaymentAmount = 9999999999999999.99m;

    private static readonly string[] SupportedPaymentMethods =
    [
        "Simulated Card",
        "UPI (Simulated)",
        "Cash on Delivery"
    ];

    private string? CurrentUserId =>
        User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;

    [HttpPost("checkout")]
    public async Task<ActionResult<OrderDetailsResponse>> Checkout(
        CheckoutRequest request,
        CancellationToken cancellationToken)
    {
        var userId = CurrentUserId;
        if (string.IsNullOrWhiteSpace(userId))
        {
            return Unauthorized();
        }

        var deliveryAddress = request.DeliveryAddress?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(deliveryAddress))
        {
            ModelState.AddModelError(nameof(request.DeliveryAddress),
                "Enter a delivery address.");
            return ValidationProblem(ModelState);
        }

        var paymentMethod = string.IsNullOrWhiteSpace(request.PaymentMethod)
            ? "Simulated Card"
            : request.PaymentMethod.Trim();

        if (!SupportedPaymentMethods.Contains(paymentMethod))
        {
            ModelState.AddModelError(nameof(request.PaymentMethod),
                "Select a valid payment method.");
            return ValidationProblem(ModelState);
        }

        if (request.SimulateDecline && !environment.IsDevelopment())
        {
            return BadRequest(new
            {
                message = "Decline simulation is available in Development."
            });
        }

        try
        {
            await using var transaction = await db.Database.BeginTransactionAsync(
                IsolationLevel.Serializable, cancellationToken);

            var cartItems = await db.CartItems
                .Where(item => item.Cart.UserId == userId)
                .Include(item => item.Product)
                .OrderBy(item => item.ProductId)
                .ToListAsync(cancellationToken);

            if (cartItems.Count == 0)
            {
                return Conflict(new { message = "Your cart is empty." });
            }

            var order = new Order
            {
                UserId = userId,
                CreatedAtUtc = DateTimeOffset.UtcNow,
                DeliveryAddress = deliveryAddress
            };

            decimal total = 0;

            foreach (var item in cartItems)
            {
                if (!item.Product.IsActive)
                {
                    await transaction.RollbackAsync(cancellationToken);
                    return Conflict(new
                    {
                        message = $"{item.Product.Name} is no longer available.",
                        productId = item.ProductId
                    });
                }

                var lineTotal = item.Product.Price * item.Quantity;
                if (lineTotal > MaxPaymentAmount - total)
                {
                    return BadRequest(new { message = "The order total is too large." });
                }

                total += lineTotal;
                order.Items.Add(new OrderItem
                {
                    ProductId = item.ProductId,
                    ProductName = item.Product.Name,
                    UnitPrice = item.Product.Price,
                    Quantity = item.Quantity
                });
            }

            db.Orders.Add(order);
            await db.SaveChangesAsync(cancellationToken);

            var now = DateTimeOffset.UtcNow;
            foreach (var item in cartItems)
            {
                var affected = await db.Inventory
                    .Where(stock => stock.ProductId == item.ProductId &&
                                    stock.QuantityOnHand >= item.Quantity)
                    .ExecuteUpdateAsync(
                        setters => setters
                            .SetProperty(
                                stock => stock.QuantityOnHand,
                                stock => stock.QuantityOnHand - item.Quantity)
                            .SetProperty(
                                stock => stock.LastUpdatedUtc,
                                now),
                        cancellationToken);

                if (affected == 0)
                {
                    await transaction.RollbackAsync(cancellationToken);
                    logger.LogWarning(
                        "Checkout failed due to insufficient stock for product {ProductId} (User {UserId})",
                        item.ProductId, userId);

                    return Conflict(new
                    {
                        message = $"Insufficient stock for {item.Product.Name}.",
                        productId = item.ProductId
                    });
                }
            }

            if (request.SimulateDecline)
            {
                await transaction.RollbackAsync(cancellationToken);
                logger.LogInformation("Simulated payment declined for user {UserId}", userId);
                return Conflict(new
                {
                    message = "Simulated payment declined. Your cart is unchanged."
                });
            }

            order.Payment = new Payment
            {
                OrderId = order.Id,
                PaymentMethod = paymentMethod,
                PaymentStatus = paymentMethod == "Cash on Delivery" ? "Pending" : "Paid",
                Amount = total,
                PaidAtUtc = now
            };
            order.Status = OrderStatus.Confirmed;

            db.CartItems.RemoveRange(cartItems);
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            logger.LogInformation(
                "Order {OrderId} placed by user {UserId} for {Total:C}",
                order.Id, userId, total);

            return CreatedAtAction(
                nameof(GetById),
                new { id = order.Id },
                ToDetails(order));
        }
        catch (Exception ex) when (
            ex is SqlException { Number: 1205 } ||
            ex is DbUpdateException { InnerException: SqlException { Number: 1205 } })
        {
            return Conflict(new
            {
                message = "Checkout conflicted with another update. Refresh your cart and try again."
            });
        }
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<OrderSummaryResponse>>> GetAll(
        CancellationToken cancellationToken)
    {
        var userId = CurrentUserId;
        if (string.IsNullOrWhiteSpace(userId))
        {
            return Unauthorized();
        }

        var orders = await db.Orders.AsNoTracking()
            .Where(order => order.UserId == userId)
            .OrderByDescending(order => order.CreatedAtUtc)
            .ThenByDescending(order => order.Id)
            .Select(order => new
            {
                order.Id,
                order.CreatedAtUtc,
                order.Status,
                order.DeliveryAddress,
                PaymentMethod = order.Payment == null ? null : order.Payment.PaymentMethod,
                PaymentStatus = order.Payment == null ? null : order.Payment.PaymentStatus,
                Total = order.Payment == null ? (decimal?)null : order.Payment.Amount
            })
            .ToListAsync(cancellationToken);

        return Ok(orders.Select(order => new OrderSummaryResponse(
            order.Id,
            order.CreatedAtUtc,
            order.Status.ToString(),
            order.Total,
            order.DeliveryAddress,
            order.PaymentMethod,
            order.PaymentStatus)).ToList());
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<OrderDetailsResponse>> GetById(
        int id,
        CancellationToken cancellationToken)
    {
        var userId = CurrentUserId;
        if (string.IsNullOrWhiteSpace(userId))
        {
            return Unauthorized();
        }

        var order = await db.Orders.AsNoTracking()
            .Include(item => item.Items)
            .Include(item => item.Payment)
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);

        if (order is null)
        {
            return NotFound();
        }

        if (order.UserId != userId && !User.IsInRole("Admin"))
        {
            logger.LogWarning(
                "User {UserId} attempted unauthorized access to order {OrderId}",
                userId, id);
            return Forbid();
        }

        return Ok(ToDetails(order));
    }

    [HttpPost("{id:int}/cancel")]
    public async Task<ActionResult<OrderDetailsResponse>> Cancel(
        int id,
        CancellationToken cancellationToken)
    {
        var userId = CurrentUserId;
        if (string.IsNullOrWhiteSpace(userId))
        {
            return Unauthorized();
        }

        await using var transaction = await db.Database.BeginTransactionAsync(
            IsolationLevel.Serializable, cancellationToken);

        var order = await db.Orders
            .Include(item => item.Items)
            .Include(item => item.Payment)
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);

        if (order is null)
        {
            return NotFound();
        }

        if (order.UserId != userId && !User.IsInRole("Admin"))
        {
            logger.LogWarning(
                "User {UserId} attempted unauthorized cancellation of order {OrderId}",
                userId, id);
            return Forbid();
        }

        if (order.Status == OrderStatus.Cancelled)
        {
            return Conflict(new { message = "Order is already cancelled." });
        }

        await CancelOrderCoreAsync(order, cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        logger.LogInformation("Order {OrderId} cancelled by user {UserId}", id, userId);
        return Ok(ToDetails(order));
    }

    [Authorize(Roles = "Admin")]
    [HttpGet("/api/admin/orders")]
    public async Task<ActionResult<IReadOnlyList<AdminOrderSummaryResponse>>> GetAllAdmin(
        CancellationToken cancellationToken)
    {
        var orders = await db.Orders.AsNoTracking()
            .Include(order => order.User)
            .Include(order => order.Payment)
            .OrderByDescending(order => order.CreatedAtUtc)
            .ThenByDescending(order => order.Id)
            .Select(order => new AdminOrderSummaryResponse(
                order.Id,
                order.UserId,
                order.User.Email ?? string.Empty,
                order.CreatedAtUtc,
                order.Status.ToString(),
                order.DeliveryAddress,
                order.Payment == null ? null : order.Payment.PaymentMethod,
                order.Payment == null ? null : order.Payment.PaymentStatus,
                order.Payment == null ? null : order.Payment.Amount,
                order.Items.Sum(item => item.Quantity)))
            .ToListAsync(cancellationToken);

        return Ok(orders);
    }

    [Authorize(Roles = "Admin")]
    [HttpPatch("{id:int}/status")]
    public async Task<IActionResult> UpdateStatus(
        int id,
        UpdateOrderStatusRequest request,
        CancellationToken cancellationToken)
    {
        if (request.Status is not (nameof(OrderStatus.Cancelled) or nameof(OrderStatus.Confirmed)))
        {
            return BadRequest(new
            {
                message = "The supported status changes are Confirmed and Cancelled."
            });
        }

        await using var transaction = await db.Database.BeginTransactionAsync(
            IsolationLevel.Serializable, cancellationToken);

        var order = await db.Orders
            .Include(item => item.Items)
            .Include(item => item.Payment)
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);

        if (order is null)
        {
            return NotFound();
        }

        if (request.Status == nameof(OrderStatus.Cancelled))
        {
            if (order.Status == OrderStatus.Cancelled)
            {
                return NoContent();
            }

            await CancelOrderCoreAsync(order, cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            logger.LogInformation("Admin cancelled order {OrderId}", id);
            return NoContent();
        }

        if (order.Status != OrderStatus.Pending)
        {
            return Conflict(new { message = "Only pending orders can be confirmed." });
        }

        order.Status = OrderStatus.Confirmed;
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        logger.LogInformation("Admin confirmed order {OrderId}", id);
        return NoContent();
    }

    private async Task CancelOrderCoreAsync(Order order, CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;

        if (order.Status == OrderStatus.Confirmed)
        {
            foreach (var item in order.Items)
            {
                await db.Inventory
                    .Where(stock => stock.ProductId == item.ProductId)
                    .ExecuteUpdateAsync(
                        setters => setters
                            .SetProperty(
                                stock => stock.QuantityOnHand,
                                stock => stock.QuantityOnHand + item.Quantity)
                            .SetProperty(
                                stock => stock.LastUpdatedUtc,
                                now),
                        cancellationToken);
            }
        }

        order.Status = OrderStatus.Cancelled;
        if (order.Payment is not null)
        {
            order.Payment.PaymentStatus =
                order.Payment.PaymentStatus == "Paid" ? "Refunded" : "Voided";
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    private static OrderDetailsResponse ToDetails(Order order)
    {
        var items = order.Items
            .OrderBy(item => item.ProductId)
            .Select(item => new OrderLineResponse(
                item.ProductId,
                item.ProductName,
                item.UnitPrice,
                item.Quantity,
                item.UnitPrice * item.Quantity))
            .ToList();

        return new OrderDetailsResponse(
            order.Id,
            order.CreatedAtUtc,
            order.Status.ToString(),
            order.Payment?.Amount,
            items,
            order.DeliveryAddress,
            order.Payment?.PaymentMethod,
            order.Payment?.PaymentStatus);
    }
}

public sealed record CheckoutRequest(
    [StringLength(500)] string? DeliveryAddress = null,
    [StringLength(50)] string? PaymentMethod = null,
    bool SimulateDecline = false);

public sealed record UpdateOrderStatusRequest(string Status);

public sealed record OrderSummaryResponse(
    int Id,
    DateTimeOffset CreatedAtUtc,
    string Status,
    decimal? Total,
    string DeliveryAddress = "",
    string? PaymentMethod = null,
    string? PaymentStatus = null);

public sealed record OrderLineResponse(
    int ProductId,
    string ProductName,
    decimal UnitPrice,
    int Quantity,
    decimal LineTotal);

public sealed record OrderDetailsResponse(
    int Id,
    DateTimeOffset CreatedAtUtc,
    string Status,
    decimal? Total,
    IReadOnlyList<OrderLineResponse> Items,
    string DeliveryAddress = "",
    string? PaymentMethod = null,
    string? PaymentStatus = null);

public sealed record AdminOrderSummaryResponse(
    int Id,
    string UserId,
    string CustomerEmail,
    DateTimeOffset CreatedAtUtc,
    string Status,
    string DeliveryAddress,
    string? PaymentMethod,
    string? PaymentStatus,
    decimal? Total,
    int ItemCount);
