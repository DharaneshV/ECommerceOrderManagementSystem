using System.Globalization;
using ECommerce.Api.Services;
using Xunit;

namespace ECommerce.Api.Tests;

public class ProductServiceTests
{
    [Theory]
    [InlineData("0", true)]
    [InlineData("799.99", true)]
    [InlineData("9999999999999999.99", true)]
    [InlineData("-0.01", false)]
    [InlineData("19.999", false)]
    [InlineData("10000000000000000", false)]
    public void IsValidPrice_ChecksSqlDecimalLimits(string input, bool expected)
    {
        var price = decimal.Parse(input, CultureInfo.InvariantCulture);

        Assert.Equal(expected, ProductService.IsValidPrice(price));
    }
}