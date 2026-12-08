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

        return NoContent();
    }
}
public sealed record CreateProductRequest(
    [Required, StringLength(100)] string Name,
    decimal? Price,
    [Range(1, int.MaxValue)] int CategoryId);

public sealed record ProductResponse(
    int Id, string Name, decimal Price, int CategoryId);