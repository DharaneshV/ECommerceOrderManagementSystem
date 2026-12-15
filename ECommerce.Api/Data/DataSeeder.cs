using ECommerce.Api.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace ECommerce.Api.Data;

public sealed class DataSeeder(
    AppDbContext db,
    UserManager<ApplicationUser> users,
    RoleManager<IdentityRole> roles)
{
    public async Task SeedAsync(IConfiguration configuration, CancellationToken cancellationToken)
    {
        await db.Database.MigrateAsync(cancellationToken);

        await EnsureRoleAsync("Admin");
        await EnsureRoleAsync("Customer");

        var adminEmail = configuration["DevelopmentAdmin:Email"];
        var adminPassword = configuration["DevelopmentAdmin:Password"];
        var customerEmail = configuration["DevelopmentCustomer:Email"];
        var customerPassword = configuration["DevelopmentCustomer:Password"];

        var admin = await EnsureUserAsync(adminEmail, adminPassword, "Store Admin", cancellationToken);
        var customer = await EnsureUserAsync(customerEmail, customerPassword, "Demo Customer", cancellationToken);

        if (admin is not null &&
            !await users.IsInRoleAsync(admin, "Admin"))
        {
            var result = await users.AddToRoleAsync(admin, "Admin");
            EnsureSucceeded(result);
        }

        if (customer is not null &&
            !await users.IsInRoleAsync(customer, "Customer"))
        {
            var result = await users.AddToRoleAsync(customer, "Customer");
            EnsureSucceeded(result);
        }

        var categories = await SeedCategoriesAsync(cancellationToken);
        await SeedProductsAsync(categories, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);

        await SeedInventoryAsync(cancellationToken);
        await SeedCustomerDataAsync(customer, cancellationToken);
    }

    private async Task EnsureRoleAsync(string roleName)
    {
        if (!await roles.RoleExistsAsync(roleName))
        {
            EnsureSucceeded(await roles.CreateAsync(new IdentityRole(roleName)));
        }
    }

    private async Task<ApplicationUser?> EnsureUserAsync(
        string? email,
        string? password,
        string fullName,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
        {
            return null;
        }

        var normalizedEmail = email.Trim();
        var user = await users.FindByEmailAsync(normalizedEmail);
        if (user is not null)
        {
            if (await users.HasPasswordAsync(user))
            {
                EnsureSucceeded(await users.RemovePasswordAsync(user));
            }

            EnsureSucceeded(await users.AddPasswordAsync(user, password));
            user.FullName ??= fullName;
            user.IsActive = true;
            user.AccessFailedCount = 0;
            user.LockoutEnd = null;
            user.LockoutEnabled = false;
            user.EmailConfirmed = true;
            EnsureSucceeded(await users.UpdateAsync(user));
            if (!await users.CheckPasswordAsync(user, password))
            {
                throw new InvalidOperationException(
                    $"The development password for {normalizedEmail} could not be verified.");
            }
            return user;
        }

        user = new ApplicationUser
        {
            UserName = normalizedEmail,
            Email = normalizedEmail,
            FullName = fullName,
            IsActive = true,
            EmailConfirmed = true
        };

        EnsureSucceeded(await users.CreateAsync(user, password));
        await db.SaveChangesAsync(cancellationToken);
        return user;
    }

    private async Task<IReadOnlyList<Category>> SeedCategoriesAsync(
        CancellationToken cancellationToken)
    {
        var items = new[]
        {
            ("Electronics", "Cameras, chargers, projectors, and everyday smart devices."),
            ("Computers", "Monitors, hubs, storage drives, and creative peripherals."),
            ("Accessories", "Mice, keyboards, and desk essentials."),
            ("Home & Office", "Ergonomic furniture, stands, and workspace lighting."),
            ("Gaming", "Controllers, RGB gear, and gaming peripherals."),
            ("Audio", "Speakers, headphones, and wireless earbuds.")
        };

        foreach (var (name, description) in items)
        {
            var existing = await db.Categories
                .SingleOrDefaultAsync(category => category.Name == name, cancellationToken);
            if (existing is null)
            {
                db.Categories.Add(new Category
                {
                    Name = name,
                    Description = description,
                    IsActive = true
                });
            }
            else if (string.IsNullOrWhiteSpace(existing.Description))
            {
                existing.Description = description;
            }
        }

        await db.SaveChangesAsync(cancellationToken);
        var names = items.Select(item => item.Item1).ToArray();
        return await db.Categories
            .Where(category => names.Contains(category.Name))
            .ToListAsync(cancellationToken);
    }

    private async Task SeedProductsAsync(
        IReadOnlyList<Category> categories,
        CancellationToken cancellationToken)
    {
        var categoriesByName = categories.ToDictionary(category => category.Name);
        var products = new[]
        {
            ("Wireless Mouse", 29.99m, "Accessories"),
            ("Mechanical Keyboard", 89.99m, "Accessories"),
            ("USB-C Hub", 49.99m, "Computers"),
            ("27-inch Monitor", 249.99m, "Computers"),
            ("Laptop Stand", 39.99m, "Home & Office"),
            ("Webcam HD", 69.99m, "Electronics"),
            ("Bluetooth Speaker", 59.99m, "Audio"),
            ("Noise-Canceling Headphones", 179.99m, "Audio"),
            ("Gaming Controller", 64.99m, "Gaming"),
            ("RGB Mouse Pad", 24.99m, "Gaming"),
            ("Portable SSD 1 TB", 119.99m, "Computers"),
            ("Smart Desk Lamp", 44.99m, "Home & Office"),
            ("Phone Charger 30W", 34.99m, "Electronics"),
            ("Wireless Earbuds", 99.99m, "Audio"),
            ("Mini Projector", 219.99m, "Electronics"),
            ("Ergonomic Chair", 299.99m, "Home & Office"),
            ("Gaming Keyboard", 129.99m, "Gaming"),
            ("Drawing Tablet", 149.99m, "Computers")
        };

        foreach (var (name, price, categoryName) in products)
        {
            var existing = await db.Products
                .SingleOrDefaultAsync(product => product.Name == name, cancellationToken);
            if (existing is null)
            {
                db.Products.Add(new Product
                {
                    Name = name,
                    Description = $"{name} in {categoryName}.",
                    Price = price,
                    CategoryId = categoriesByName[categoryName].Id,
                    IsActive = true
                });
            }
            else if (string.IsNullOrWhiteSpace(existing.Description))
            {
                existing.Description = $"{name} in {categoryName}.";
            }
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    private async Task SeedInventoryAsync(CancellationToken cancellationToken)
    {
        var products = await db.Products
            .OrderBy(product => product.Id)
            .ToListAsync(cancellationToken);

        foreach (var product in products)
        {
            if (!await db.Inventory.AnyAsync(
                    stock => stock.ProductId == product.Id,
                    cancellationToken))
            {
                var quantity = product.Id % 5 == 0 ? 4 : 15 + (product.Id * 7 % 36);
                db.Inventory.Add(new InventoryItem
                {
                    ProductId = product.Id,
                    QuantityOnHand = quantity
                });
            }
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    private async Task SeedCustomerDataAsync(
        ApplicationUser? customer,
        CancellationToken cancellationToken)
    {
        if (customer is null)
        {
            return;
        }

        var cart = await db.Carts
            .Include(item => item.Items)
            .SingleOrDefaultAsync(item => item.UserId == customer.Id, cancellationToken);

        if (cart is null)
        {
            cart = new Cart { UserId = customer.Id };
            db.Carts.Add(cart);
            await db.SaveChangesAsync(cancellationToken);
        }

        if (cart.Items.Count == 0)
        {
            var cartProducts = await db.Products
                .OrderBy(product => product.Id)
                .Take(3)
                .ToListAsync(cancellationToken);

            foreach (var (product, quantity) in cartProducts.Select((product, index) =>
                         (product, index + 1)))
            {
                cart.Items.Add(new CartItem
                {
                    CartId = cart.Id,
                    ProductId = product.Id,
                    Quantity = quantity
                });
            }

            await db.SaveChangesAsync(cancellationToken);
        }

        if (await db.Orders.AnyAsync(order => order.UserId == customer.Id, cancellationToken))
        {
            return;
        }

        var products = await db.Products
            .OrderBy(product => product.Id)
            .Take(5)
            .ToListAsync(cancellationToken);

        await SeedOrderAsync(
            customer.Id,
            products[0],
            products[1],
            2,
            1,
            OrderStatus.Confirmed,
            cancellationToken);
        await SeedOrderAsync(
            customer.Id,
            products[2],
            products[3],
            1,
            2,
            OrderStatus.Cancelled,
            cancellationToken);
        await SeedOrderAsync(
            customer.Id,
            products[4],
            products[0],
            1,
            1,
            OrderStatus.Pending,
            cancellationToken);

        await db.SaveChangesAsync(cancellationToken);
    }

    private async Task SeedOrderAsync(
        string userId,
        Product first,
        Product second,
        int firstQuantity,
        int secondQuantity,
        OrderStatus status,
        CancellationToken cancellationToken)
    {
        var order = new Order
        {
            UserId = userId,
            CreatedAtUtc = DateTimeOffset.UtcNow.AddDays(-((int)status + 1)),
            Status = status,
            DeliveryAddress = "221B Baker Street, Bengaluru 560001"
        };

        order.Items.Add(new OrderItem
        {
            ProductId = first.Id,
            ProductName = first.Name,
            UnitPrice = first.Price,
            Quantity = firstQuantity
        });
        order.Items.Add(new OrderItem
        {
            ProductId = second.Id,
            ProductName = second.Name,
            UnitPrice = second.Price,
            Quantity = secondQuantity
        });

        if (status is OrderStatus.Confirmed or OrderStatus.Cancelled)
        {
            order.Payment = new Payment
            {
                PaymentMethod = "Simulated Card",
                PaymentStatus = status == OrderStatus.Cancelled ? "Refunded" : "Paid",
                Amount = (first.Price * firstQuantity) + (second.Price * secondQuantity),
                PaidAtUtc = order.CreatedAtUtc
            };
        }

        db.Orders.Add(order);
        await db.SaveChangesAsync(cancellationToken);
    }

    private static void EnsureSucceeded(IdentityResult result)
    {
        if (!result.Succeeded)
        {
            throw new InvalidOperationException(
                string.Join("; ", result.Errors.Select(error => error.Description)));
        }
    }
}
