using System.ComponentModel.DataAnnotations;
using ECommerce.Api.Data;
using ECommerce.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace ECommerce.Api.Controllers;

[Authorize(Roles = "Admin")]
[ApiController]
[Route("api/categories")]
public class CategoriesController(
    AppDbContext db,
    CategoryService service,
    ILogger<CategoriesController> logger)
    : ControllerBase
{
    [AllowAnonymous]
    [HttpGet]
    public async Task<ActionResult<List<CategoryResponse>>> GetAll(
        CancellationToken cancellationToken)
    {
        var categories = await db.Categories
            .AsNoTracking()
            .OrderBy(category => category.Name)
            .Select(category => new CategoryResponse(
                category.Id,
                category.Name,
                category.Description,
                category.IsActive))
            .ToListAsync(cancellationToken);

        return Ok(categories);
    }

    [AllowAnonymous]
    [HttpGet("{id:int}")]
    public async Task<ActionResult<CategoryResponse>> GetById(
        int id,
        CancellationToken cancellationToken)
    {
        var category = await db.Categories
            .AsNoTracking()
            .Where(category => category.Id == id)
            .Select(category => new CategoryResponse(
                category.Id,
                category.Name,
                category.Description,
                category.IsActive))
            .SingleOrDefaultAsync(cancellationToken);

        if (category is null)
        {
            return NotFound();
        }

        return Ok(category);
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(
        int id,
        CreateCategoryRequest request,
        CancellationToken cancellationToken)
    {
        var category = await db.Categories
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);

        if (category is null)
        {
            return NotFound();
        }

        category.Name = request.Name.Trim();
        category.Description = string.IsNullOrWhiteSpace(request.Description)
            ? null
            : request.Description.Trim();
        category.IsActive = request.IsActive;

        try
        {
            await db.SaveChangesAsync(cancellationToken);
            logger.LogInformation("Updated category {CategoryId} ({CategoryName})", category.Id, category.Name);
        }
        catch (DbUpdateException ex) when (
            ex.InnerException is SqlException { Number: 2601 or 2627 })
        {
            logger.LogWarning("Duplicate category name conflict on update for {CategoryId}", id);
            return Conflict(new { message = "A category with this name already exists." });
        }

        return NoContent();
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(
        int id,
        CancellationToken cancellationToken)
    {
        var category = await db.Categories
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);

        if (category is null)
        {
            return NotFound();
        }

        db.Categories.Remove(category);

        try
        {
            await db.SaveChangesAsync(cancellationToken);
            logger.LogInformation("Deleted category {CategoryId}", id);
        }
        catch (DbUpdateConcurrencyException)
        {
            return NotFound();
        }
        catch (DbUpdateException ex) when (
            ex.InnerException is SqlException { Number: 547 })
        {
            logger.LogWarning("Cannot delete category {CategoryId} with existing products", id);
            return Conflict(new
            {
                message = "Move or remove this category's products before deleting it."
            });
        }

        return NoContent();
    }

    [HttpPost]
    public async Task<ActionResult<CategoryResponse>> Create(
        CreateCategoryRequest request,
        CancellationToken cancellationToken)
    {
        var category = await service.CreateAsync(
            request.Name,
            request.Description,
            request.IsActive,
            cancellationToken);

        if (category is null)
        {
            logger.LogWarning("Duplicate category creation rejected for {CategoryName}", request.Name);
            return Conflict(new { message = "A category with this name already exists." });
        }

        logger.LogInformation("Created category {CategoryId} ({CategoryName})", category.Id, category.Name);
        var response = new CategoryResponse(
            category.Id,
            category.Name,
            category.Description,
            category.IsActive);
        return CreatedAtAction(nameof(GetById), new { id = category.Id }, response);
    }
}

public sealed record CategoryResponse(
    int Id,
    string Name,
    string? Description = null,
    bool IsActive = true);

public sealed record CreateCategoryRequest(
    [Required, StringLength(100)] string Name,
    [StringLength(500)] string? Description = null,
    bool IsActive = true);
