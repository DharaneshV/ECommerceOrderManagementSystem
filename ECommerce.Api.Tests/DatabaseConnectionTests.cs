using ECommerce.Api.Data;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace ECommerce.Api.Tests;

public class DatabaseConnectionTests
{
    [Fact]
    public async Task CatalogDatabase_CanQueryBothTables()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlServer(
                @"Server=(localdb)\MSSQLLocalDB;Database=ECommerceOrderManagement;Trusted_Connection=True;")
            .Options;

        await using var context = new AppDbContext(options);

        var categoryCount = await context.Categories.CountAsync();
        var productCount = await context.Products.CountAsync();

        Assert.True(categoryCount >= 0);
        Assert.True(productCount >= 0);
    }
}