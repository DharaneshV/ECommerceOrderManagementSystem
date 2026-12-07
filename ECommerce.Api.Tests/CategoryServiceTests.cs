using ECommerce.Api.Data;
using ECommerce.Api.Models;
using ECommerce.Api.Services;
using Moq;
using Xunit;

namespace ECommerce.Api.Tests;

public class CategoryServiceTests
{
    [Fact]
    public async Task CreateAsync_TrimsNameBeforeSaving()
    {
        var repository = new Mock<ICategoryRepository>();
        repository
            .Setup(repo => repo.TryAddAsync(
                It.Is<Category>(category => category.Name == "Office Supplies"),
                CancellationToken.None))
            .ReturnsAsync(true);

        var service = new CategoryService(repository.Object);

        var result = await service.CreateAsync(
            "  Office Supplies  ", CancellationToken.None);

        Assert.NotNull(result);
        Assert.Equal("Office Supplies", result.Name);
        repository.Verify(repo => repo.TryAddAsync(
            It.Is<Category>(category => category.Name == "Office Supplies"),
            CancellationToken.None), Times.Once);
    }

    [Fact]
    public async Task CreateAsync_ReturnsNullWhenRepositoryReportsDuplicate()
    {
        var repository = new Mock<ICategoryRepository>();
        repository
            .Setup(repo => repo.TryAddAsync(
                It.IsAny<Category>(), CancellationToken.None))
            .ReturnsAsync(false);

        var service = new CategoryService(repository.Object);

        var result = await service.CreateAsync(
            "Electronics", CancellationToken.None);

        Assert.Null(result);
    }
}