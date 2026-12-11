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
    IWebHostEnvironment environment) : ControllerBase
{
    private const decimal MaxPaymentAmount = 9999999999999999.99m;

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
                CreatedAtUtc = DateTimeOffset.UtcNow
            };

            decimal total = 0;

            foreach (var item in cartItems)
            {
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

            foreach (var item in cartItems)
            {
                var affected = await db.Inventory
                    .Where(stock => stock.ProductId == item.ProductId &&
                                    stock.QuantityOnHand >= item.Quantity)
                    .ExecuteUpdateAsync(
                        setters => setters.SetProperty(
                            stock => stock.QuantityOnHand,
                            stock => stock.QuantityOnHand - item.Quantity),
                        cancellationToken);

                if (affected == 0)
                {
                    await transaction.RollbackAsync(cancellationToken);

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
                return Conflict(new
                {
                    message = "Simulated payment declined. Your cart is unchanged."
                });
            }

            order.Payment = new Payment
            {
                OrderId = order.Id,
                Amount = total,
                PaidAtUtc = DateTimeOffset.UtcNow
            };
            order.Status = OrderStatus.Confirmed;

            db.CartItems.RemoveRange(cartItems);
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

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
                Total = order.Payment == null ? (decimal?)null : order.Payment.Amount
            })
            .ToListAsync(cancellationToken);

        return Ok(orders.Select(order => new OrderSummaryResponse(
            order.Id,
            order.CreatedAtUtc,
            order.Status.ToString(),
            order.Total)).ToList());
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
            .SingleOrDefaultAsync(
                item => item.Id == id && item.UserId == userId,
                cancellationToken);

        if (order is null)
        {
            return NotFound();
        }

        return Ok(ToDetails(order));
    }

    [Authorize(Roles = "Admin")]
    [HttpPatch("{id:int}/status")]
    public async Task<IActionResult> UpdateStatus(
        int id,
        UpdateOrderStatusRequest request,
        CancellationToken cancellationToken)
    {
        if (request.Status != nameof(OrderStatus.Cancelled))
        {
            return BadRequest(new
            {
                message = "The supported status change is Cancelled."
            });
        }

        var affected = await db.Orders
            .Where(order => order.Id == id && order.Status == OrderStatus.Confirmed)
            .ExecuteUpdateAsync(
                setters => setters.SetProperty(order => order.Status, OrderStatus.Cancelled),
                cancellationToken);

        if (affected == 1)
        {
            return NoContent();
        }

        var status = await db.Orders.AsNoTracking()
            .Where(order => order.Id == id)
            .Select(order => (OrderStatus?)order.Status)
            .SingleOrDefaultAsync(cancellationToken);

        return status switch
        {
            null => NotFound(),
            OrderStatus.Cancelled => NoContent(),
            _ => Conflict(new { message = "Only confirmed orders can be cancelled." })
        };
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
            items);
    }
}

public sealed record CheckoutRequest(bool SimulateDecline = false);

public sealed record UpdateOrderStatusRequest(string Status);

public sealed record OrderSummaryResponse(
    int Id,
    DateTimeOffset CreatedAtUtc,
    string Status,
    decimal? Total);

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
    IReadOnlyList<OrderLineResponse> Items);
