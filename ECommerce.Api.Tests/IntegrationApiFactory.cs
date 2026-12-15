using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using ECommerce.Api.Data;
using ECommerce.Api.Models;
using ECommerce.Api.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace ECommerce.Api.Tests;

[CollectionDefinition(Name)]
public sealed class DatabaseIntegrationCollection : ICollectionFixture<IntegrationApiFactory>
{
    public const string Name = "DatabaseIntegration";
}

public sealed class IntegrationApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private const string TestDbName = "ECommerceApiIntegrationTests";
    public static string ConnectionString =>
        $@"Server=(localdb)\MSSQLLocalDB;Database={TestDbName};Trusted_Connection=True;TrustServerCertificate=True";

    private readonly string signingKey = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.ConfigureAppConfiguration((_, configuration) =>
        {
            configuration.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Jwt:SigningKey"] = signingKey,
                ["ConnectionStrings:DefaultConnection"] = ConnectionString,
                ["Cors:AllowedOrigins:0"] = "http://localhost:4200"
            });
        });
    }

    public async Task InitializeAsync()
    {
        await using var scope = Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.Database.EnsureDeletedAsync();
        await db.Database.MigrateAsync();

        var roles = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();
        foreach (var roleName in new[] { "Admin", "Customer" })
        {
            if (!await roles.RoleExistsAsync(roleName))
            {
                await roles.CreateAsync(new IdentityRole(roleName));
            }
        }
    }

    async Task IAsyncLifetime.DisposeAsync()
    {
        await using var scope = Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.Database.EnsureDeletedAsync();
    }

    public HttpClient CreateApiClient() => CreateClient(new WebApplicationFactoryClientOptions
    {
        BaseAddress = new Uri("https://localhost"),
        AllowAutoRedirect = false
    });

    public async Task<(string UserId, string Token)> CreateAuthenticatedUserAsync(
        string email,
        string password,
        bool isAdmin = false,
        bool isActive = true)
    {
        await using var scope = Services.CreateAsyncScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var jwt = scope.ServiceProvider.GetRequiredService<JwtTokenService>();

        var user = new ApplicationUser
        {
            UserName = email,
            Email = email,
            FullName = isAdmin ? "Test Admin" : "Test Customer",
            IsActive = isActive,
            EmailConfirmed = true
        };

        var createResult = await userManager.CreateAsync(user, password);
        Assert.True(createResult.Succeeded, string.Join("; ", createResult.Errors.Select(e => e.Description)));

        var role = isAdmin ? "Admin" : "Customer";
        await userManager.AddToRoleAsync(user, role);

        return (user.Id, jwt.CreateToken(user.Id, new[] { role }));
    }

    public static void Authorize(HttpClient client, string token)
    {
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
    }

    public async Task<int> SeedCategoryAsync(string name, bool isActive = true)
    {
        await using var scope = Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var category = new Category { Name = name, Description = $"{name} description", IsActive = isActive };
        db.Categories.Add(category);
        await db.SaveChangesAsync();
        return category.Id;
    }

    public async Task<int> SeedProductAsync(
        string name,
        decimal price,
        int categoryId,
        int initialStock = 10,
        bool isActive = true)
    {
        await using var scope = Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var product = new Product
        {
            Name = name,
            Description = $"{name} description",
            Price = price,
            CategoryId = categoryId,
            IsActive = isActive
        };
        db.Products.Add(product);
        await db.SaveChangesAsync();

        db.Inventory.Add(new InventoryItem
        {
            ProductId = product.Id,
            QuantityOnHand = initialStock,
            ReorderLevel = 5,
            LastUpdatedUtc = DateTimeOffset.UtcNow
        });
        await db.SaveChangesAsync();
        return product.Id;
    }
}
