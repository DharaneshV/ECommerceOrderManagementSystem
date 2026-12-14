# E-Commerce Order Management System

A full-stack e-commerce application built with Angular, ASP.NET Core, EF Core, and SQL Server.

## Features

- Customers can register, sign in, search and filter products, manage their cart, place an order with simulated payment, and view order history.
- Admins can manage products and categories, update inventory, and view dashboard metrics.
- The API uses ASP.NET Core Identity and JWT bearer authentication. Checkout creates the order and updates inventory in a database transaction.

## Run locally

Install the .NET 10 SDK, SQL Server or SQL Server LocalDB, Node.js and npm compatible with the Angular project, and the EF Core CLI.

From the repository root, configure the API with .NET user secrets. The example below uses Windows LocalDB. Change the server name if you use a different SQL Server instance.

```powershell
dotnet user-secrets init --project ECommerce.Api
dotnet user-secrets set "ConnectionStrings:DefaultConnection" 'Server=(localdb)\MSSQLLocalDB;Database=ECommerceOrderManagement;Trusted_Connection=True;TrustServerCertificate=True' --project ECommerce.Api
dotnet user-secrets set "Jwt:SigningKey" "<your-random-signing-key-of-at-least-32-bytes>" --project ECommerce.Api
dotnet user-secrets set "Cors:AllowedOrigins:0" "http://localhost:4200" --project ECommerce.Api
dotnet ef database update --project ECommerce.Api --startup-project ECommerce.Api
dotnet run --project ECommerce.Api --launch-profile https
```

In a second terminal, start Angular.

```powershell
cd ecommerce-web
npm ci
npm start
```

Open http://localhost:4200. If you change the API port, update the Angular development proxy to match.

### Create a local admin

Register a separate account while the API is running. Stop the API, configure that account's email, and restart the API in Development mode. Sign in again to receive a token with the Admin role.

```powershell
dotnet user-secrets set "DevelopmentAdmin:Email" "admin@example.com" --project ECommerce.Api
dotnet run --project ECommerce.Api --launch-profile https
```

## Build and test

From the repository root:

```powershell
dotnet build
dotnet test
cd ecommerce-web
npm run build
npm test -- --watch=false
```

The xUnit suite lives in `ECommerce.Api.Tests`. Angular Vitest specs live alongside their components and services under `ecommerce-web/src/app`.

## Demo

1. Sign in as the admin. Create a category and product if needed, then record the product's starting stock.
2. Sign out and sign in as a customer. Find the product and add two units to the cart.
3. Open checkout, review the items, and place the order. Confirm that the order appears in **My orders** and the cart is empty.
4. Sign back in as the admin. Confirm that inventory for the product dropped by two units.
5. In Development mode, try the simulated payment decline with another cart. Confirm that no order is completed and the cart remains available for retry.
