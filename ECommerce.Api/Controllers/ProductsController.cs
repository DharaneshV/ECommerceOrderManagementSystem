using System.ComponentModel.DataAnnotations;
using ECommerce.Api.Data;
using ECommerce.Api.Models;
using ECommerce.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace ECommerce.Api.Controllers;

[Authorize(Roles = "Admin")]
[ApiController]
[Route("api/products")]
public class ProductsController(
    AppDbContext db,
    ILogger<ProductsController> logger) : ControllerBase
{
    [AllowAnonymous]
    [HttpGet]
    public async Task<ActionResult<List<ProductResponse>>> Get(CancellationToken cancellationToken)
    {
        var products = await (
            from product in db.Products.AsNoTracking()
            join category in db.Categories.AsNoTracking()
                on product.CategoryId equals category.Id
            join stock in db.Inventory.AsNoTracking()
                on product.Id equals stock.ProductId into inventory
            from stock in inventory.DefaultIfEmpty()
            orderby product.Id
            select new ProductResponse(
                product.Id,
                product.Name,
                product.Price,
                product.CategoryId,
                product.Description,
                product.IsActive,
                category.Name,
                stock == null ? 0 : stock.QuantityOnHand))
            .ToListAsync(cancellationToken);

        return Ok(products);
    }

    [AllowAnonymous]
    [HttpGet("search")]
    public async Task<ActionResult<ProductSearchResponse>> Search(
        CancellationToken cancellationToken,
        [FromQuery, StringLength(100)] string? search = null,
        [FromQuery, Range(1, int.MaxValue)] int? categoryId = null,
        [FromQuery, Range(0, double.MaxValue)] decimal? minPrice = null,
        [FromQuery, Range(0, double.MaxValue)] decimal? maxPrice = null,
        [FromQuery] string sort = "name",
        [FromQuery, Range(1, int.MaxValue)] int page = 1,
        [FromQuery, Range(1, 50)] int pageSize = 10)
    {
        if (minPrice.HasValue && maxPrice.HasValue && minPrice.Value > maxPrice.Value)
        {
            ModelState.AddModelError(nameof(minPrice),
                "Minimum price cannot exceed maximum price.");
            return ValidationProblem(ModelState);
        }

        if (sort is not ("name" or "price-asc" or "price-desc"))
        {
            ModelState.AddModelError(nameof(sort), "Use name, price-asc, or price-desc.");
            return ValidationProblem(ModelState);
        }

        var query =
            from product in db.Products.AsNoTracking()
            join category in db.Categories.AsNoTracking()
                on product.CategoryId equals category.Id
            join stock in db.Inventory.AsNoTracking()
                on product.Id equals stock.ProductId into inventory
            from stock in inventory.DefaultIfEmpty()
            where product.IsActive && category.IsActive
            select new
            {
                product.Id,
                product.Name,
                product.Price,
                product.CategoryId,
                product.Description,
                product.IsActive,
                CategoryName = category.Name,
                AvailableStock = stock == null ? 0 : stock.QuantityOnHand
            };

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(product =>
                product.Name.Contains(term) ||
                (product.Description != null && product.Description.Contains(term)));
        }

        if (categoryId.HasValue)
        {
            query = query.Where(product => product.CategoryId == categoryId.Value);
        }

        if (minPrice.HasValue)
        {
            query = query.Where(product => product.Price >= minPrice.Value);
        }

        if (maxPrice.HasValue)
        {
            query = query.Where(product => product.Price <= maxPrice.Value);
        }

        var ordered = sort switch
        {
            "price-asc" => query.OrderBy(product => product.Price),
            "price-desc" => query.OrderByDescending(product => product.Price),
            _ => query.OrderBy(product => product.Name)
        };

        var totalCount = await query.CountAsync(cancellationToken);
        var offset = ((long)page - 1) * pageSize;

        if (offset >= totalCount)
        {
            return Ok(new ProductSearchResponse(
                Array.Empty<ProductResponse>(), totalCount, page, pageSize));
        }

        var items = await ordered
            .ThenBy(product => product.Id)
            .Skip((int)offset)
            .Take(pageSize)
            .Select(product => new ProductResponse(
                product.Id,
                product.Name,
                product.Price,
                product.CategoryId,
                product.Description,
                product.IsActive,
                product.CategoryName,
                product.AvailableStock))
            .ToListAsync(cancellationToken);

        return Ok(new ProductSearchResponse(items, totalCount, page, pageSize));
    }

    [AllowAnonymous]
    [HttpGet("{id:int}")]
    public async Task<ActionResult<ProductResponse>> GetById(
        int id,
        CancellationToken cancellationToken)
    {
        var product = await (
            from item in db.Products.AsNoTracking()
            join category in db.Categories.AsNoTracking()
                on item.CategoryId equals category.Id
            join stock in db.Inventory.AsNoTracking()
                on item.Id equals stock.ProductId into inventory
            from stock in inventory.DefaultIfEmpty()
            where item.Id == id
            select new ProductResponse(
                item.Id,
                item.Name,
                item.Price,
                item.CategoryId,
                item.Description,
                item.IsActive,
                category.Name,
                stock == null ? 0 : stock.QuantityOnHand))
            .SingleOrDefaultAsync(cancellationToken);

        if (product is null)
        {
            return NotFound();
        }

        return Ok(product);
    }

    [HttpPost]
    public async Task<ActionResult<ProductResponse>> Create(
        CreateProductRequest request,
        CancellationToken cancellationToken)
    {
        if (request.Price is not decimal price || !ProductService.IsValidPrice(price))
        {
            ModelState.AddModelError(nameof(request.Price),
                "Enter a non-negative price that fits decimal(18,2).");
            return ValidationProblem(ModelState);
        }

        var category = await db.Categories
            .AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == request.CategoryId, cancellationToken);

        if (category is null)
        {
            ModelState.AddModelError(nameof(request.CategoryId),
                "The selected category does not exist.");
            return ValidationProblem(ModelState);
        }

        var product = new Product
        {
            Name = request.Name.Trim(),
            Description = string.IsNullOrWhiteSpace(request.Description)
                ? null
                : request.Description.Trim(),
            Price = price,
            CategoryId = request.CategoryId,
            IsActive = request.IsActive
        };

        db.Products.Add(product);

        try
        {
            await db.SaveChangesAsync(cancellationToken);
            logger.LogInformation("Created product {ProductId} ({ProductName})", product.Id, product.Name);
        }
        catch (DbUpdateException ex) when (ex.InnerException is SqlException { Number: 547 })
        {
            return Conflict(new { message = "The product could not be saved. Check that the category still exists." });
        }

        var response = new ProductResponse(
            product.Id,
            product.Name,
            product.Price,
            product.CategoryId,
            product.Description,
            product.IsActive,
            category.Name,
            0);

        return CreatedAtAction(nameof(GetById), new { id = product.Id }, response);
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(
        int id,
        CreateProductRequest request,
        CancellationToken cancellationToken)
    {
        if (request.Price is not decimal price || !ProductService.IsValidPrice(price))
        {
            ModelState.AddModelError(nameof(request.Price),
                "Enter a non-negative price that fits decimal(18,2).");
            return ValidationProblem(ModelState);
        }

        var product = await db.Products
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);

        if (product is null)
        {
            return NotFound();
        }

        var categoryExists = await db.Categories
            .AnyAsync(category => category.Id == request.CategoryId, cancellationToken);

        if (!categoryExists)
        {
            ModelState.AddModelError(nameof(request.CategoryId),
                "The selected category does not exist.");
            return ValidationProblem(ModelState);
        }

        product.Name = request.Name.Trim();
        product.Description = string.IsNullOrWhiteSpace(request.Description)
            ? null
            : request.Description.Trim();
        product.Price = price;
        product.CategoryId = request.CategoryId;
        product.IsActive = request.IsActive;

        try
        {
            await db.SaveChangesAsync(cancellationToken);
            logger.LogInformation("Updated product {ProductId} ({ProductName})", product.Id, product.Name);
        }
        catch (DbUpdateConcurrencyException)
        {
            return NotFound();
        }
        catch (DbUpdateException ex) when (ex.InnerException is SqlException { Number: 547 })
        {
            return Conflict(new { message = "The product could not be saved. Check that the category still exists." });
        }

        return NoContent();
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(
        int id,
        CancellationToken cancellationToken)
    {
        var product = await db.Products
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);

        if (product is null)
        {
            return NotFound();
        }

        db.Products.Remove(product);

        try
        {
            await db.SaveChangesAsync(cancellationToken);
            logger.LogInformation("Deleted product {ProductId}", id);
        }
        catch (DbUpdateConcurrencyException)
        {
            return NotFound();
        }
        catch (DbUpdateException ex) when (
            ex.InnerException is SqlException { Number: 547 })
        {
            logger.LogWarning("Cannot delete referenced product {ProductId}", id);
            return Conflict(new { message = "This product is referenced and cannot be deleted." });
        }

        return NoContent();
    }
}

public sealed record CreateProductRequest(
    [Required, StringLength(100)] string Name,
    decimal? Price,
    [Range(1, int.MaxValue)] int CategoryId,
    [StringLength(1000)] string? Description = null,
    bool IsActive = true);

public sealed record ProductResponse(
    int Id,
    string Name,
    decimal Price,
    int CategoryId,
    string? Description = null,
    bool IsActive = true,
    string? CategoryName = null,
    int AvailableStock = 0);

public sealed record ProductSearchResponse(
    IReadOnlyList<ProductResponse> Items,
    int TotalCount,
    int Page,
    int PageSize);
