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
[Route("api/cart")]
public class CartController(
    AppDbContext db,
    ILogger<CartController> logger) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<CartResponse>> Get(
        CancellationToken cancellationToken)
    {
        var userId = User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
        if (string.IsNullOrWhiteSpace(userId))
        {
            return Unauthorized();
        }

        var items = await (
            from item in db.CartItems.AsNoTracking()
            join stock in db.Inventory.AsNoTracking()
                on item.ProductId equals stock.ProductId into inventory
            from stock in inventory.DefaultIfEmpty()
            where item.Cart.UserId == userId
            orderby item.ProductId
            select new CartItemResponse(
                item.ProductId,
                item.Product.Name,
                item.Product.Price,
                item.Quantity,
                stock == null ? 0 : stock.QuantityOnHand))
            .ToListAsync(cancellationToken);

        return Ok(new CartResponse(items, items.Sum(item => item.LineTotal)));
    }

    [HttpPost("items")]
    public async Task<IActionResult> AddItem(
        AddCartItemRequest request,
        CancellationToken cancellationToken)
    {
        var userId = User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
        if (string.IsNullOrWhiteSpace(userId))
        {
            return Unauthorized();
        }

        try
        {
            await using var transaction = await db.Database.BeginTransactionAsync(
                IsolationLevel.Serializable, cancellationToken);

            var product = await db.Products
                .AsNoTracking()
                .SingleOrDefaultAsync(p => p.Id == request.ProductId, cancellationToken);

            if (product is null)
            {
                return NotFound(new { message = "Product not found." });
            }

            if (!product.IsActive)
            {
                return Conflict(new { message = $"{product.Name} is currently unavailable." });
            }

            var availableStock = await db.Inventory
                .AsNoTracking()
                .Where(stock => stock.ProductId == request.ProductId)
                .Select(stock => (int?)stock.QuantityOnHand)
                .SingleOrDefaultAsync(cancellationToken) ?? 0;

            var cart = await db.Carts
                .Include(cart => cart.Items.Where(item => item.ProductId == request.ProductId))
                .SingleOrDefaultAsync(cart => cart.UserId == userId, cancellationToken);

            if (cart is null)
            {
                cart = new Cart { UserId = userId };
                db.Carts.Add(cart);
            }

            var item = cart.Items.SingleOrDefault();
            var quantity = (long)(item?.Quantity ?? 0) + request.Quantity;

            if (quantity > int.MaxValue)
            {
                return BadRequest(new { message = "The resulting quantity is too large." });
            }

            if (quantity > availableStock)
            {
                logger.LogWarning(
                    "Insufficient stock adding product {ProductId} for user {UserId}: requested {Quantity}, available {Available}",
                    request.ProductId, userId, quantity, availableStock);
                return Conflict(new
                {
                    message = availableStock == 0
                        ? $"{product.Name} is out of stock."
                        : $"Only {availableStock} units available for {product.Name}."
                });
            }

            if (item is null)
            {
                cart.Items.Add(new CartItem
                {
                    ProductId = request.ProductId,
                    Quantity = (int)quantity
                });
            }
            else
            {
                item.Quantity = (int)quantity;
            }

            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            logger.LogInformation(
                "Added {Quantity} of product {ProductId} to cart for user {UserId}",
                request.Quantity, request.ProductId, userId);

            return NoContent();
        }
        catch (Exception ex) when (
            ex is SqlException { Number: 1205 } ||
            ex is DbUpdateException
            {
                InnerException: SqlException { Number: 1205 or 2601 or 2627 }
            })
        {
            return Conflict(new { message = "The cart changed concurrently. Try again." });
        }
    }

    [HttpPut("items/{productId:int}")]
    public async Task<IActionResult> UpdateQuantity(
        int productId,
        UpdateCartItemRequest request,
        CancellationToken cancellationToken)
    {
        var userId = User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
        if (string.IsNullOrWhiteSpace(userId))
        {
            return Unauthorized();
        }

        var item = await db.CartItems
            .Include(line => line.Product)
            .SingleOrDefaultAsync(
                line => line.Cart.UserId == userId && line.ProductId == productId,
                cancellationToken);

        if (item is null)
        {
            return NotFound();
        }

        if (!item.Product.IsActive)
        {
            return Conflict(new { message = $"{item.Product.Name} is currently unavailable." });
        }

        var availableStock = await db.Inventory
            .AsNoTracking()
            .Where(stock => stock.ProductId == productId)
            .Select(stock => (int?)stock.QuantityOnHand)
            .SingleOrDefaultAsync(cancellationToken) ?? 0;

        if (request.Quantity > availableStock)
        {
            logger.LogWarning(
                "Insufficient stock updating product {ProductId} for user {UserId}: requested {Quantity}, available {Available}",
                productId, userId, request.Quantity, availableStock);
            return Conflict(new
            {
                message = availableStock == 0
                    ? $"{item.Product.Name} is out of stock."
                    : $"Only {availableStock} units available for {item.Product.Name}."
            });
        }

        item.Quantity = request.Quantity;
        await db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    [HttpDelete("items/{productId:int}")]
    public async Task<IActionResult> RemoveItem(
        int productId,
        CancellationToken cancellationToken)
    {
        var userId = User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
        if (string.IsNullOrWhiteSpace(userId))
        {
            return Unauthorized();
        }

        var affected = await db.CartItems
            .Where(item => item.Cart.UserId == userId && item.ProductId == productId)
            .ExecuteDeleteAsync(cancellationToken);

        return affected == 0 ? NotFound() : NoContent();
    }
}

public sealed record AddCartItemRequest(
    [Range(1, int.MaxValue)] int ProductId,
    [Range(1, int.MaxValue)] int Quantity);

public sealed record UpdateCartItemRequest(
    [Range(1, int.MaxValue)] int Quantity);

public sealed record CartItemResponse(
    int ProductId,
    string Name,
    decimal UnitPrice,
    int Quantity,
    int AvailableStock = 0)
{
    public decimal LineTotal => UnitPrice * Quantity;
}

public sealed record CartResponse(
    IReadOnlyList<CartItemResponse> Items,
    decimal Total);
