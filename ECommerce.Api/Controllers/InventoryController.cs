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
public sealed class InventoryController(
    AppDbContext db,
    ILogger<InventoryController> logger) : ControllerBase
{
    private const int DefaultLowStockThreshold = 5;

    [HttpGet("inventory")]
    public async Task<ActionResult<List<InventoryResponse>>> GetInventory(
        CancellationToken cancellationToken)
    {
        var rows = await BuildInventoryQuery()
            .ToListAsync(cancellationToken);

        return Ok(rows);
    }

    [HttpGet("inventory/low-stock")]
    public async Task<ActionResult<List<InventoryResponse>>> GetLowStock(
        CancellationToken cancellationToken)
    {
        var rows = await BuildInventoryQuery(lowStockOnly: true)
            .ToListAsync(cancellationToken);

        return Ok(rows);
    }

    [HttpGet("inventory/out-of-stock")]
    public async Task<ActionResult<List<InventoryResponse>>> GetOutOfStock(
        CancellationToken cancellationToken)
    {
        var rows = await BuildInventoryQuery(outOfStockOnly: true)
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
        var reorderLevel = request.ReorderLevel ?? stock?.ReorderLevel ?? DefaultLowStockThreshold;
        var now = DateTimeOffset.UtcNow;

        if (stock is null)
        {
            if (request.RowVersion is not null)
            {
                return StockConflict();
            }

            stock = new InventoryItem
            {
                ProductId = productId,
                QuantityOnHand = quantity,
                ReorderLevel = reorderLevel,
                LastUpdatedUtc = now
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
            entry.Property(item => item.ReorderLevel).CurrentValue = reorderLevel;
            entry.Property(item => item.ReorderLevel).IsModified = true;
            entry.Property(item => item.LastUpdatedUtc).CurrentValue = now;
            entry.Property(item => item.LastUpdatedUtc).IsModified = true;
        }

        try
        {
            await db.SaveChangesAsync(cancellationToken);
            logger.LogInformation(
                "Set inventory for product {ProductId} to {QuantityOnHand} (reorder {ReorderLevel})",
                productId, stock.QuantityOnHand, stock.ReorderLevel);
        }
        catch (DbUpdateConcurrencyException)
        {
            logger.LogWarning("Concurrency conflict updating inventory for product {ProductId}", productId);
            return StockConflict();
        }
        catch (DbUpdateException ex) when (
            ex.InnerException is SqlException { Number: 2601 or 2627 or 547 })
        {
            return StockConflict();
        }

        return Ok(new InventoryResponse(
            product.Id,
            product.Name,
            stock.QuantityOnHand,
            stock.RowVersion,
            stock.ReorderLevel,
            stock.LastUpdatedUtc));
    }

    [HttpPatch("inventory/{productId:int}/adjust")]
    public async Task<ActionResult<InventoryResponse>> AdjustStock(
        int productId,
        AdjustStockRequest request,
        CancellationToken cancellationToken)
    {
        if (request.Delta == 0)
        {
            ModelState.AddModelError(nameof(request.Delta),
                "Stock adjustment delta must be non-zero.");
            return ValidationProblem(ModelState);
        }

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

        var currentQuantity = stock?.QuantityOnHand ?? 0;
        var nextQuantity = (long)currentQuantity + request.Delta;

        if (nextQuantity < 0)
        {
            return Conflict(new
            {
                message = $"Cannot reduce stock below 0 (current stock: {currentQuantity})."
            });
        }

        if (nextQuantity > int.MaxValue)
        {
            return BadRequest(new { message = "The resulting stock quantity is too large." });
        }

        var now = DateTimeOffset.UtcNow;

        if (stock is null)
        {
            if (request.RowVersion is not null)
            {
                return StockConflict();
            }

            stock = new InventoryItem
            {
                ProductId = productId,
                QuantityOnHand = (int)nextQuantity,
                ReorderLevel = DefaultLowStockThreshold,
                LastUpdatedUtc = now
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
            entry.Property(item => item.QuantityOnHand).CurrentValue = (int)nextQuantity;
            entry.Property(item => item.QuantityOnHand).IsModified = true;
            entry.Property(item => item.LastUpdatedUtc).CurrentValue = now;
            entry.Property(item => item.LastUpdatedUtc).IsModified = true;
        }

        try
        {
            await db.SaveChangesAsync(cancellationToken);
            logger.LogInformation(
                "Adjusted inventory for product {ProductId} by {Delta} -> {QuantityOnHand}",
                productId, request.Delta, stock.QuantityOnHand);
        }
        catch (DbUpdateConcurrencyException)
        {
            return StockConflict();
        }

        return Ok(new InventoryResponse(
            product.Id,
            product.Name,
            stock.QuantityOnHand,
            stock.RowVersion,
            stock.ReorderLevel,
            stock.LastUpdatedUtc));
    }

    [HttpGet("dashboard")]
    public async Task<ActionResult<AdminDashboardResponse>> GetDashboard(
        CancellationToken cancellationToken)
    {
        var products = await db.Products.CountAsync(cancellationToken);

        var lowStockProducts = await db.Products.CountAsync(
            product => !db.Inventory.Any(stock =>
                stock.ProductId == product.Id &&
                stock.QuantityOnHand > stock.ReorderLevel),
            cancellationToken);

        var outOfStockProducts = await db.Products.CountAsync(
            product => !db.Inventory.Any(stock =>
                stock.ProductId == product.Id &&
                stock.QuantityOnHand > 0),
            cancellationToken);

        var unitsInStock = await db.Inventory.SumAsync(
            stock => (long)stock.QuantityOnHand, cancellationToken);

        var adminRoleId = await db.Roles
            .Where(role => role.Name == "Admin")
            .Select(role => role.Id)
            .SingleOrDefaultAsync(cancellationToken);

        var totalCustomers = adminRoleId is null
            ? await db.Users.CountAsync(cancellationToken)
            : await db.Users.CountAsync(
                user => !db.UserRoles.Any(ur => ur.UserId == user.Id && ur.RoleId == adminRoleId),
                cancellationToken);

        var orderCounts = await db.Orders
            .GroupBy(order => order.Status)
            .Select(group => new { Status = group.Key, Count = group.Count() })
            .ToDictionaryAsync(item => item.Status, item => item.Count, cancellationToken);

        var confirmedSales = await db.Payments
            .Where(payment => payment.Order.Status == OrderStatus.Confirmed)
            .SumAsync(payment => (decimal?)payment.Amount, cancellationToken) ?? 0m;

        var productSalesRows = await db.OrderItems
            .AsNoTracking()
            .Where(item => item.Order.Status == OrderStatus.Confirmed)
            .GroupBy(item => new { item.ProductId, item.ProductName })
            .Select(group => new
            {
                group.Key.ProductId,
                group.Key.ProductName,
                UnitsSold = group.Sum(item => item.Quantity),
                TotalRevenue = group.Sum(item => item.UnitPrice * item.Quantity)
            })
            .OrderByDescending(item => item.TotalRevenue)
            .ThenByDescending(item => item.UnitsSold)
            .ToListAsync(cancellationToken);

        var productSales = productSalesRows
            .Select(item => new ProductSaleSummaryResponse(
                item.ProductId,
                item.ProductName,
                item.UnitsSold,
                item.TotalRevenue))
            .ToList();

        return Ok(new AdminDashboardResponse(
            products,
            lowStockProducts,
            DefaultLowStockThreshold,
            unitsInStock,
            orderCounts.Values.Sum(),
            orderCounts.GetValueOrDefault(OrderStatus.Confirmed),
            orderCounts.GetValueOrDefault(OrderStatus.Cancelled),
            confirmedSales,
            outOfStockProducts,
            totalCustomers,
            productSales));
    }

    private IQueryable<InventoryResponse> BuildInventoryQuery(
        bool lowStockOnly = false,
        bool outOfStockOnly = false)
    {
        var query = from product in db.Products.AsNoTracking()
                    join stock in db.Inventory.AsNoTracking()
                        on product.Id equals stock.ProductId into inventory
                    from stock in inventory.DefaultIfEmpty()
                    select new
                    {
                        product.Id,
                        product.Name,
                        QuantityOnHand = stock == null ? 0 : stock.QuantityOnHand,
                        RowVersion = stock == null ? null : stock.RowVersion,
                        ReorderLevel = stock == null ? DefaultLowStockThreshold : stock.ReorderLevel,
                        LastUpdatedUtc = stock == null ? (DateTimeOffset?)null : stock.LastUpdatedUtc
                    };

        if (lowStockOnly)
        {
            query = query.Where(row => row.QuantityOnHand <= row.ReorderLevel);
        }

        if (outOfStockOnly)
        {
            query = query.Where(row => row.QuantityOnHand == 0);
        }

        return query
            .OrderBy(row => row.Name)
            .ThenBy(row => row.Id)
            .Select(row => new InventoryResponse(
                row.Id,
                row.Name,
                row.QuantityOnHand,
                row.RowVersion,
                row.ReorderLevel,
                row.LastUpdatedUtc));
    }

    private ConflictObjectResult StockConflict() => Conflict(new
    {
        message = "Inventory changed. Reload the list and try again."
    });
}

public sealed record SetStockRequest(
    [Required, Range(0, int.MaxValue)] int? QuantityOnHand,
    byte[]? RowVersion,
    [Range(0, int.MaxValue)] int? ReorderLevel = null);

public sealed record AdjustStockRequest(
    int Delta,
    byte[]? RowVersion);

public sealed record InventoryResponse(
    int ProductId,
    string Name,
    int QuantityOnHand,
    byte[]? RowVersion,
    int ReorderLevel = 5,
    DateTimeOffset? LastUpdatedUtc = null);

public sealed record ProductSaleSummaryResponse(
    int ProductId,
    string ProductName,
    int UnitsSold,
    decimal TotalRevenue);

public sealed record AdminDashboardResponse(
    int TotalProducts,
    int LowStockProducts,
    int LowStockThreshold,
    long UnitsInStock,
    int TotalOrders,
    int ConfirmedOrders,
    int CancelledOrders,
    decimal ConfirmedSales,
    int OutOfStockProducts = 0,
    int TotalCustomers = 0,
    IReadOnlyList<ProductSaleSummaryResponse>? ProductSales = null);
