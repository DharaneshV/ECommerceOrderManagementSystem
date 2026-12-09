using ECommerce.Api.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace ECommerce.Api.Data
{
    public class AppDbContext : IdentityDbContext<IdentityUser>
    {
        public AppDbContext(DbContextOptions<AppDbContext> options)
            : base(options)
        {
        }

        public DbSet<Category> Categories => Set<Category>();
        public DbSet<Product> Products => Set<Product>();
        public DbSet<Cart> Carts => Set<Cart>();
        public DbSet<CartItem> CartItems => Set<CartItem>();

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            modelBuilder.Entity<Category>()
                .Property(category => category.Name)
                .HasMaxLength(100);

            modelBuilder.Entity<Category>()
                .HasIndex(category => category.Name)
                .IsUnique();

            modelBuilder.Entity<Product>()
                .Property(product => product.Name)
                .HasMaxLength(100);

            modelBuilder.Entity<Product>()
                .Property(product => product.Price)
                .HasPrecision(18, 2);

            modelBuilder.Entity<Product>()
                .ToTable(table => table.HasCheckConstraint(
                    "CK_Products_Price_NonNegative",
                    "[Price] >= 0"));

            modelBuilder.Entity<Product>()
                .HasOne<Category>()
                .WithMany()
                .HasForeignKey(product => product.CategoryId)
                .OnDelete(DeleteBehavior.Restrict);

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
        }
    }
}
