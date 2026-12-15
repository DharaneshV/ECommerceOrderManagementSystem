namespace ECommerce.Api.Models;

public class Payment
{
    public int OrderId { get; set; }
    public Order Order { get; set; } = null!;
    public string PaymentMethod { get; set; } = "Simulated Card";
    public string PaymentStatus { get; set; } = "Paid";
    public decimal Amount { get; set; }
    public DateTimeOffset PaidAtUtc { get; set; }
}
