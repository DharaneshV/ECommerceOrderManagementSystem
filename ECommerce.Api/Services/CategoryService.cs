using ECommerce.Api.Data;
using ECommerce.Api.Models;

namespace ECommerce.Api.Services;

public sealed class CategoryService(ICategoryRepository repository)
{
    public Task<Category?> CreateAsync(
        string name,
        CancellationToken cancellationToken) =>
        CreateAsync(name, null, true, cancellationToken);

    public async Task<Category?> CreateAsync(
        string name,
        string? description,
        bool isActive,
        CancellationToken cancellationToken)
    {
        var category = new Category
        {
            Name = name.Trim(),
            Description = string.IsNullOrWhiteSpace(description) ? null : description.Trim(),
            IsActive = isActive
        };
        var saved = await repository.TryAddAsync(category, cancellationToken);

        return saved ? category : null;
    }
}
