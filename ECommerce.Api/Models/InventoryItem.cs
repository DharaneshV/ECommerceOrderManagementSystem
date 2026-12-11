namespace ECommerce.Api.Models;

public sealed class InventoryItem
{
    public int ProductId { get; set; }
    public Product Product { get; set; } = null!;
    public int QuantityOnHand { get; set; }
    public byte[] RowVersion { get; set; } = null!;
}
