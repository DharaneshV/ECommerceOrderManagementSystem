using System.Net;
using System.Net.Http.Json;
using ECommerce.Api.Controllers;

namespace ECommerce.Api.Tests;

[Collection(DatabaseIntegrationCollection.Name)]
public sealed class CategoryAndProductTests(IntegrationApiFactory factory)
{
    [Fact]
    public async Task CategoriesCrud_HandlesCreateDuplicateUpdateAndDelete()
    {
        var (_, adminToken) = await factory.CreateAuthenticatedUserAsync(
            $"admin-cat-{Guid.NewGuid():N}@example.com", "ValidPass123!", isAdmin: true);

        using var client = factory.CreateApiClient();
        IntegrationApiFactory.Authorize(client, adminToken);

        var name = $"Cat-{Guid.NewGuid():N}";
        var create = await client.PostAsJsonAsync(
            "/api/categories",
            new CreateCategoryRequest(name, "Initial description"));
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var created = await create.Content.ReadFromJsonAsync<CategoryResponse>();
        Assert.NotNull(created);
        Assert.Equal("Initial description", created.Description);

        var duplicate = await client.PostAsJsonAsync(
            "/api/categories",
            new CreateCategoryRequest(name));
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);

        var update = await client.PutAsJsonAsync(
            $"/api/categories/{created.Id}",
            new CreateCategoryRequest($"{name}-Updated", "Updated description"));
        Assert.Equal(HttpStatusCode.NoContent, update.StatusCode);

        var fetched = await client.GetFromJsonAsync<CategoryResponse>($"/api/categories/{created.Id}");
        Assert.Equal($"{name}-Updated", fetched?.Name);
        Assert.Equal("Updated description", fetched?.Description);

        var delete = await client.DeleteAsync($"/api/categories/{created.Id}");
        Assert.Equal(HttpStatusCode.NoContent, delete.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,
            (await client.GetAsync($"/api/categories/{created.Id}")).StatusCode);
    }

    [Fact]
    public async Task ProductsCrud_ValidatesPriceAndMissingCategory()
    {
        var (_, adminToken) = await factory.CreateAuthenticatedUserAsync(
            $"admin-prod-{Guid.NewGuid():N}@example.com", "ValidPass123!", isAdmin: true);

        using var client = factory.CreateApiClient();
        IntegrationApiFactory.Authorize(client, adminToken);

        var categoryId = await factory.SeedCategoryAsync($"ProdCat-{Guid.NewGuid():N}");

        var invalidPrice = await client.PostAsJsonAsync(
            "/api/products",
            new CreateProductRequest("Bad Price Item", -5m, categoryId));
        Assert.Equal(HttpStatusCode.BadRequest, invalidPrice.StatusCode);

        var missingCategory = await client.PostAsJsonAsync(
            "/api/products",
            new CreateProductRequest("Missing Cat Item", 25m, 999999));
        Assert.Equal(HttpStatusCode.BadRequest, missingCategory.StatusCode);

        var create = await client.PostAsJsonAsync(
            "/api/products",
            new CreateProductRequest("Studio Monitor", 199.99m, categoryId, "Reference speaker"));
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var created = await create.Content.ReadFromJsonAsync<ProductResponse>();
        Assert.NotNull(created);

        var update = await client.PutAsJsonAsync(
            $"/api/products/{created.Id}",
            new CreateProductRequest("Studio Monitor Pro", 249.99m, categoryId, "Updated speaker"));
        Assert.Equal(HttpStatusCode.NoContent, update.StatusCode);

        var fetched = await client.GetFromJsonAsync<ProductResponse>($"/api/products/{created.Id}");
        Assert.Equal("Studio Monitor Pro", fetched?.Name);
        Assert.Equal(249.99m, fetched?.Price);

        var delete = await client.DeleteAsync($"/api/products/{created.Id}");
        Assert.Equal(HttpStatusCode.NoContent, delete.StatusCode);
    }

    [Fact]
    public async Task ProductSearch_SupportsKeywordCategoryPriceRangeSortingAndPagination()
    {
        var catA = await factory.SeedCategoryAsync($"SearchCatA-{Guid.NewGuid():N}");
        var catB = await factory.SeedCategoryAsync($"SearchCatB-{Guid.NewGuid():N}");
        var tag = Guid.NewGuid().ToString("N")[..8];

        await factory.SeedProductAsync($"Alpha {tag}", 15m, catA, 10);
        await factory.SeedProductAsync($"Beta {tag}", 50m, catA, 10);
        await factory.SeedProductAsync($"Gamma {tag}", 120m, catA, 10);
        await factory.SeedProductAsync($"Delta {tag}", 60m, catB, 10);
        await factory.SeedProductAsync($"Hidden {tag}", 40m, catA, 10, isActive: false);

        using var client = factory.CreateApiClient();

        var filtered = await client.GetFromJsonAsync<ProductSearchResponse>(
            $"/api/products/search?search={tag}&categoryId={catA}&minPrice=20&maxPrice=130&sort=price-desc&page=1&pageSize=1");

        Assert.NotNull(filtered);
        Assert.Equal(2, filtered.TotalCount);
        var firstItem = Assert.Single(filtered.Items);
        Assert.Equal($"Gamma {tag}", firstItem.Name);
        Assert.Equal(10, firstItem.AvailableStock);

        var page2 = await client.GetFromJsonAsync<ProductSearchResponse>(
            $"/api/products/search?search={tag}&categoryId={catA}&minPrice=20&maxPrice=130&sort=price-desc&page=2&pageSize=1");
        Assert.NotNull(page2);
        Assert.Equal($"Beta {tag}", Assert.Single(page2.Items).Name);

        var invalidRange = await client.GetAsync(
            "/api/products/search?minPrice=100&maxPrice=50");
        Assert.Equal(HttpStatusCode.BadRequest, invalidRange.StatusCode);
    }
}
