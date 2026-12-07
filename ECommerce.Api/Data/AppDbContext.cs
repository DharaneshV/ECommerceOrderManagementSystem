using ECommerce.Api.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Identity.Client;

namespace ECommerce.Api.Data
{
    public class AppDbContext : DbContext

    {
        public AppDbContext(DbContextOptions<AppDbContext> options)
            : base(options)
        {
        }
            public DbSet<Category> Categories => Set<Category>();
            public DbSet<Product> Products => Set<Product>();
        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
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
                "CK_Products_Price_NonNegative", "[Price] >= 0"));

            modelBuilder.Entity<Product>()
                .HasOne<Category>()
                .WithMany()
                .HasForeignKey(product => product.CategoryId)
                .OnDelete(DeleteBehavior.Restrict);


        }
    }
}
