using ECommerce.Api.Models;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace ECommerce.Api.Data
{
    public class AppDbContext : IdentityDbContext<ApplicationUser>
    {
        public AppDbContext(DbContextOptions<AppDbContext> options)
            : base(options)
        {
        }

        public DbSet<Category> Categories => Set<Category>();
        public DbSet<Product> Products => Set<Product>();
        public DbSet<Cart> Carts => Set<Cart>();
        public DbSet<CartItem> CartItems => Set<CartItem>();
        public DbSet<Order> Orders => Set<Order>();
        public DbSet<OrderItem> OrderItems => Set<OrderItem>();
        public DbSet<Payment> Payments => Set<Payment>();
        public DbSet<InventoryItem> Inventory => Set<InventoryItem>();

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            modelBuilder.Entity<ApplicationUser>(user =>
            {
                user.Property(item => item.FullName).HasMaxLength(100);
                user.Property(item => item.IsActive).HasDefaultValue(true);
            });

            modelBuilder.Entity<Category>(category =>
            {
                category.Property(item => item.Name).HasMaxLength(100);
                category.Property(item => item.Description).HasMaxLength(500);
                category.Property(item => item.IsActive).HasDefaultValue(true);
                category.HasIndex(item => item.Name).IsUnique();
            });

            modelBuilder.Entity<Product>(product =>
            {
                product.Property(item => item.Name).HasMaxLength(100);
                product.Property(item => item.Description).HasMaxLength(1000);
                product.Property(item => item.Price).HasPrecision(18, 2);
                product.Property(item => item.IsActive).HasDefaultValue(true);

                product.HasIndex(item => item.Name);
                product.HasIndex(item => item.Price);

                product.ToTable(table => table.HasCheckConstraint(
                    "CK_Products_Price_NonNegative",
                    "[Price] >= 0"));

                product.HasOne<Category>()
                    .WithMany()
                    .HasForeignKey(item => item.CategoryId)
                    .OnDelete(DeleteBehavior.Restrict);
            });

            modelBuilder.Entity<Cart>(cart =>
            {
                cart.HasIndex(item => item.UserId).IsUnique();

                cart.HasOne(item => item.User)
                    .WithOne()
                    .HasForeignKey<Cart>(item => item.UserId)
                    .OnDelete(DeleteBehavior.Cascade);
            });

            modelBuilder.Entity<CartItem>(item =>
            {
                item.HasKey(line => new { line.CartId, line.ProductId });

                item.HasOne(line => line.Cart)
                    .WithMany(cart => cart.Items)
                    .HasForeignKey(line => line.CartId)
                    .OnDelete(DeleteBehavior.Cascade);

                item.HasOne(line => line.Product)
                    .WithMany()
                    .HasForeignKey(line => line.ProductId)
                    .OnDelete(DeleteBehavior.Restrict);

                item.ToTable("CartItems", table => table.HasCheckConstraint(
                    "CK_CartItems_Quantity_Positive", "[Quantity] > 0"));
            });

            modelBuilder.Entity<Order>(order =>
            {
                order.Property(item => item.DeliveryAddress).HasMaxLength(500);

                order.HasOne(item => item.User)
                    .WithMany()
                    .HasForeignKey(item => item.UserId)
                    .OnDelete(DeleteBehavior.Restrict);

                order.HasIndex(item => new { item.UserId, item.CreatedAtUtc });
            });

            modelBuilder.Entity<OrderItem>(item =>
            {
                item.HasKey(line => new { line.OrderId, line.ProductId });

                item.HasOne(line => line.Order)
                    .WithMany(order => order.Items)
                    .HasForeignKey(line => line.OrderId)
                    .OnDelete(DeleteBehavior.Cascade);

                item.Property(line => line.ProductName).HasMaxLength(100);
                item.Property(line => line.UnitPrice).HasPrecision(18, 2);

                item.ToTable("OrderItems", table =>
                {
                    table.HasCheckConstraint(
                        "CK_OrderItems_Quantity_Positive", "[Quantity] > 0");
                    table.HasCheckConstraint(
                        "CK_OrderItems_UnitPrice_NonNegative", "[UnitPrice] >= 0");
                });
            });

            modelBuilder.Entity<Payment>(payment =>
            {
                payment.HasKey(item => item.OrderId);

                payment.HasOne(item => item.Order)
                    .WithOne(order => order.Payment)
                    .HasForeignKey<Payment>(item => item.OrderId)
                    .OnDelete(DeleteBehavior.Cascade);

                payment.Property(item => item.PaymentMethod).HasMaxLength(50);
                payment.Property(item => item.PaymentStatus).HasMaxLength(30);
                payment.Property(item => item.Amount).HasPrecision(18, 2);

                payment.ToTable("Payments", table => table.HasCheckConstraint(
                    "CK_Payments_Amount_NonNegative", "[Amount] >= 0"));
            });

            modelBuilder.Entity<InventoryItem>(inventory =>
            {
                inventory.HasKey(item => item.ProductId);

                inventory.HasOne(item => item.Product)
                    .WithOne()
                    .HasForeignKey<InventoryItem>(item => item.ProductId)
                    .OnDelete(DeleteBehavior.Cascade);

                inventory.Property(item => item.ReorderLevel).HasDefaultValue(5);
                inventory.Property(item => item.RowVersion).IsRowVersion();

                inventory.ToTable("Inventory", table =>
                {
                    table.HasCheckConstraint(
                        "CK_Inventory_QuantityOnHand_NonNegative", "[QuantityOnHand] >= 0");
                    table.HasCheckConstraint(
                        "CK_Inventory_ReorderLevel_NonNegative", "[ReorderLevel] >= 0");
                });
            });
        }
    }
}
