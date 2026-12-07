using ECommerce.Api.Data;
using ECommerce.Api.Models;

namespace ECommerce.Api.Services;

public sealed class CategoryService(ICategoryRepository repository)
{
    public async Task<Category?> CreateAsync(
        string name,
        CancellationToken cancellationToken)
    {
        var category = new Category { Name = name.Trim() };
        var saved = await repository.TryAddAsync(category, cancellationToken);

        return saved ? category : null;
    }
}