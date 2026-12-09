using ECommerce.Api.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using ECommerce.Api.Models;
using Microsoft.Data.SqlClient;
using ECommerce.Api.Services;
using Microsoft.AspNetCore.Authorization;
namespace ECommerce.Api.Controllers;

[Authorize(Roles = "Admin")]
[ApiController]
[Route("api/products")]
public class ProductsController(AppDbContext db) : ControllerBase
{
    [AllowAnonymous]
    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken cancellationToken)
    {
        var products = await db.Products
            .OrderBy(product => product.Id)
            .Select(product => new
            {
                product.Id,
                product.Name,
                product.Price,
                product.CategoryId
            })
            .ToListAsync(cancellationToken);

        return Ok(products);
    }

    [AllowAnonymous]
    [HttpGet("search")]
    public async Task<ActionResult<ProductSearchResponse>> Search(
        CancellationToken cancellationToken,
        [FromQuery, StringLength(100)] string? search = null,
        [FromQuery, Range(1, int.MaxValue)] int? categoryId = null,
        [FromQuery] string sort = "name",
        [FromQuery, Range(1, int.MaxValue)] int page = 1,
        [FromQuery, Range(1, 50)] int pageSize = 10)
    {
        var query = db.Products.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(product => product.Name.Contains(term));
        }

        if (categoryId.HasValue)
        {
            query = query.Where(product => product.CategoryId == categoryId.Value);
        }

        if (sort is not ("name" or "price-asc" or "price-desc"))
        {
            ModelState.AddModelError(nameof(sort), "Use name, price-asc, or price-desc.");
            return ValidationProblem(ModelState);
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
                product.Id, product.Name, product.Price, product.CategoryId))
            .ToListAsync(cancellationToken);

        return Ok(new ProductSearchResponse(items, totalCount, page, pageSize));
    }

    [AllowAnonymous]
    [HttpGet("{id:int}")]
    public async Task<ActionResult<ProductResponse>> GetById(
    int id,
    CancellationToken cancellationToken)
    {
        var product = await db.Products
            .Where(item => item.Id == id)
            .Select(item => new ProductResponse(
                item.Id, item.Name, item.Price, item.CategoryId))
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

        var categoryExists = await db.Categories
            .AnyAsync(category => category.Id == request.CategoryId, cancellationToken);

        if (!categoryExists)
        {
            ModelState.AddModelError(nameof(request.CategoryId),
                "The selected category does not exist.");
            return ValidationProblem(ModelState);
        }

        var product = new Product
        {
            Name = request.Name.Trim(),
            Price = price,
            CategoryId = request.CategoryId
        };

        db.Products.Add(product);

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (ex.InnerException is SqlException { Number: 547 })
        {
            return Conflict(new { message = "The product could not be saved. Check that the category still exists." });
        }

        var response = new ProductResponse(
            product.Id, product.Name, product.Price, product.CategoryId);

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
        product.Price = price;
        product.CategoryId = request.CategoryId;

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            return NotFound();
        }
        catch (DbUpdateException ex) when (
            ex.InnerException is SqlException { Number: 547 })
        {
            return Conflict(new { message = "This product is referenced and cannot be deleted." });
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
        }
        catch (DbUpdateConcurrencyException)
        {
            return NotFound();
        }
        catch (DbUpdateException ex) when (
            ex.InnerException is SqlException { Number: 547 })
        {
            return Conflict(new { message = "This product is referenced and cannot be deleted." });
        }

        return NoContent();
    }
}
public sealed record CreateProductRequest(
    [Required, StringLength(100)] string Name,
    decimal? Price,
    [Range(1, int.MaxValue)] int CategoryId);

public sealed record ProductResponse(
    int Id, string Name, decimal Price, int CategoryId);

public sealed record ProductSearchResponse(
    IReadOnlyList<ProductResponse> Items,
    int TotalCount,
    int Page,
    int PageSize);