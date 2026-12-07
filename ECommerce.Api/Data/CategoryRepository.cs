using ECommerce.Api.Models;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace ECommerce.Api.Data;

public interface ICategoryRepository
{
    Task<bool> TryAddAsync(Category category, CancellationToken cancellationToken);
}

public sealed class CategoryRepository(AppDbContext db) : ICategoryRepository
{
    public async Task<bool> TryAddAsync(
        Category category,
        CancellationToken cancellationToken)
    {
        db.Categories.Add(category);

        try
        {
            await db.SaveChangesAsync(cancellationToken);
            return true;
        }
        catch (DbUpdateException ex) when (
            ex.InnerException is SqlException { Number: 2601 or 2627 })
        {
            db.Entry(category).State = EntityState.Detached;
            return false;
        }
    }
}