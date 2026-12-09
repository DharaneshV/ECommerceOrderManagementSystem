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
public class CartController(AppDbContext db) : ControllerBase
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

        var items = await db.CartItems
            .AsNoTracking()
            .Where(item => item.Cart.UserId == userId)
            .OrderBy(item => item.ProductId)
            .Select(item => new CartItemResponse(
                item.ProductId,
                item.Product.Name,
                item.Product.Price,
                item.Quantity))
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

            var productExists = await db.Products.AnyAsync(
                product => product.Id == request.ProductId, cancellationToken);

            if (!productExists)
            {
                return NotFound(new { message = "Product not found." });
            }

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

        var affected = await db.CartItems
            .Where(item => item.Cart.UserId == userId && item.ProductId == productId)
            .ExecuteUpdateAsync(
                setters => setters.SetProperty(item => item.Quantity, request.Quantity),
                cancellationToken);

        return affected == 0 ? NotFound() : NoContent();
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
    int Quantity)
{
    public decimal LineTotal => UnitPrice * Quantity;
}

public sealed record CartResponse(
    IReadOnlyList<CartItemResponse> Items,
    decimal Total);
