using Microsoft.AspNetCore.Identity;

namespace ECommerce.Api.Models;

public class Cart
{
    public int Id { get; set; }
    public required string UserId { get; set; }
    public IdentityUser User { get; set; } = null!;
    public ICollection<CartItem> Items { get; set; } = new List<CartItem>();
}
