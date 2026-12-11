using System.ComponentModel.DataAnnotations;
using ECommerce.Api.Data;
using ECommerce.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace ECommerce.Api.Controllers;

[ApiController]
[Authorize(Roles = "Admin")]
[Route("api/admin")]
public sealed class InventoryController(AppDbContext db) : ControllerBase
{
    private const int LowStockThreshold = 5;

    [HttpGet("inventory")]
    public async Task<ActionResult<List<InventoryResponse>>> GetInventory(
        CancellationToken cancellationToken)
    {
        var rows = await (
            from product in db.Products.AsNoTracking()
            join stock in db.Inventory.AsNoTracking()
                on product.Id equals stock.ProductId into inventory
            from stock in inventory.DefaultIfEmpty()
            orderby product.Name, product.Id
            select new InventoryResponse(
                product.Id,
                product.Name,
                stock == null ? 0 : stock.QuantityOnHand,
                stock == null ? null : stock.RowVersion))
            .ToListAsync(cancellationToken);

        return Ok(rows);
    }

    [HttpPut("inventory/{productId:int}")]
    public async Task<ActionResult<InventoryResponse>> SetStock(
        int productId,
        SetStockRequest request,
        CancellationToken cancellationToken)
    {
        if (request.RowVersion is { Length: not 8 })
        {
            ModelState.AddModelError(nameof(request.RowVersion),
                "Use the rowVersion returned by the inventory API.");
            return ValidationProblem(ModelState);
        }

        var product = await db.Products.AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == productId, cancellationToken);

        if (product is null)
        {
            return NotFound();
        }

        var stock = await db.Inventory.SingleOrDefaultAsync(
            item => item.ProductId == productId, cancellationToken);

        var quantity = request.QuantityOnHand.GetValueOrDefault();

        if (stock is null)
        {
            if (request.RowVersion is not null)
            {
                return StockConflict();
            }

            stock = new InventoryItem
            {
                ProductId = productId,
                QuantityOnHand = quantity
            };

            db.Inventory.Add(stock);
        }
        else
        {
            if (request.RowVersion is null)
            {
                return StockConflict();
            }

            var entry = db.Entry(stock);
            entry.Property(item => item.RowVersion).OriginalValue = request.RowVersion;
            entry.Property(item => item.QuantityOnHand).CurrentValue = quantity;
            entry.Property(item => item.QuantityOnHand).IsModified = true;
        }

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            return StockConflict();
        }
        catch (DbUpdateException ex) when (
            ex.InnerException is SqlException { Number: 2601 or 2627 or 547 })
        {
            return StockConflict();
        }

        return Ok(new InventoryResponse(
            product.Id, product.Name, stock.QuantityOnHand, stock.RowVersion));
    }

    [HttpGet("dashboard")]
    public async Task<ActionResult<AdminDashboardResponse>> GetDashboard(
        CancellationToken cancellationToken)
    {
        var products = await db.Products.CountAsync(cancellationToken);

        var lowStockProducts = await db.Products.CountAsync(
            product => !db.Inventory.Any(stock =>
                stock.ProductId == product.Id &&
                stock.QuantityOnHand > LowStockThreshold),
            cancellationToken);

        var unitsInStock = await db.Inventory.SumAsync(
            stock => (long)stock.QuantityOnHand, cancellationToken);

        var orderCounts = await db.Orders
            .GroupBy(order => order.Status)
            .Select(group => new { Status = group.Key, Count = group.Count() })
            .ToDictionaryAsync(item => item.Status, item => item.Count, cancellationToken);

        var confirmedSales = await db.Payments
            .Where(payment => payment.Order.Status == OrderStatus.Confirmed)
            .SumAsync(payment => (decimal?)payment.Amount, cancellationToken) ?? 0m;

        return Ok(new AdminDashboardResponse(
            products,
            lowStockProducts,
            LowStockThreshold,
            unitsInStock,
            orderCounts.Values.Sum(),
            orderCounts.GetValueOrDefault(OrderStatus.Confirmed),
            orderCounts.GetValueOrDefault(OrderStatus.Cancelled),
            confirmedSales));
    }

    private ConflictObjectResult StockConflict() => Conflict(new
    {
        message = "Inventory changed. Reload the list and try again."
    });
}

public sealed record SetStockRequest(
    [Required, Range(0, int.MaxValue)] int? QuantityOnHand,
    byte[]? RowVersion);

public sealed record InventoryResponse(
    int ProductId,
    string Name,
    int QuantityOnHand,
    byte[]? RowVersion);

public sealed record AdminDashboardResponse(
    int TotalProducts,
    int LowStockProducts,
    int LowStockThreshold,
    long UnitsInStock,
    int TotalOrders,
    int ConfirmedOrders,
    int CancelledOrders,
    decimal ConfirmedSales);
