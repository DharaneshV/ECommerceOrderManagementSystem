namespace ECommerce.Api.Services;

public static class ProductService
{
    public static bool IsValidPrice(decimal price)
    {
        return price >= 0m &&
            price <= 9999999999999999.99m &&
            decimal.Round(price, 2) == price;
    }
}