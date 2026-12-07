using ECommerce.Api.Data;
using ECommerce.Api.Models;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace ECommerce.Api.Tests;

public class AppDbContextTests
{
    [Fact]
    public void Product_UsesIdAsPrimaryKey()
    {
        // Arrange
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlServer(
                @"Server=(localdb)\MSSQLLocalDB;Database=ECommerceModelTests;Trusted_Connection=True;")
            .Options;

        using var context = new AppDbContext(options);

        // Act
        var product = context.Model.FindEntityType(typeof(Product));
        var primaryKey = product?.FindPrimaryKey();

        // Assert
        Assert.NotNull(primaryKey);
        Assert.Equal(nameof(Product.Id), Assert.Single(primaryKey.Properties).Name);
    }

    [Fact]
    public void Product_HasRequiredCategoryForeignKey()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlServer(
                @"Server=(localdb)\MSSQLLocalDB;Database=ECommerceModelTests;Trusted_Connection=True;")
            .Options;

        using var context = new AppDbContext(options);

        var product = context.Model.FindEntityType(typeof(Product));

        Assert.NotNull(product);

        var foreignKey = Assert.Single(product.GetForeignKeys());

        Assert.Equal(nameof(Product.CategoryId), Assert.Single(foreignKey.Properties).Name);
        Assert.Equal(typeof(Category), foreignKey.PrincipalEntityType.ClrType);
        Assert.Equal(nameof(Category.Id), Assert.Single(foreignKey.PrincipalKey.Properties).Name);
        Assert.True(foreignKey.IsRequired);
    }
}