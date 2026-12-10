namespace ECommerce.Api.Models;

public class Payment
{
    public int OrderId { get; set; }
    public Order Order { get; set; } = null!;
    public decimal Amount { get; set; }
    public DateTimeOffset PaidAtUtc { get; set; }
}
