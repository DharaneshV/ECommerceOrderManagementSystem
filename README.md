# E-Commerce Order Management System

A full-stack e-commerce application built with Angular, ASP.NET Core (.NET 10), Entity Framework Core, and SQL Server.

## Technology Stack

- **Database:** SQL Server / LocalDB, EF Core 10 Migrations, normalized schema with `CHECK` constraints, unique indexes, search indexes, and `rowversion` optimistic concurrency
- **Backend:** ASP.NET Core Web API (`.NET 10`), ASP.NET Core Identity, JWT Bearer authentication, role-based authorization (`Admin` / `Customer`), `ProblemDetails` global exception handling, structured `ILogger` logging, CORS
- **Frontend:** Angular 22 standalone components, lazy-loaded routes, Reactive Forms (`FormGroup`, `FormArray`, custom validators), RxJS (`BehaviorSubject`, `Subject`, `combineLatest`, `switchMap`, `mergeMap`, `async` pipe), Angular Signals (`signal`, `computed`, `effect`), custom pipes & directives
- **Testing:** xUnit, Moq, `WebApplicationFactory<Program>` integration tests, Vitest + Angular `TestBed` + `HttpTestingController`

## Features

- **Customer Portal:** Register (with optional full name), sign in, browse `/home` and `/catalog`, search by keyword, filter by category and price range, sort and paginate, view `/products/:id` details, manage shopping cart with stock validation, place orders at `/checkout` with delivery address, payment method selection, and simulated payment decline, view `/orders` history, and cancel eligible orders (restoring stock).
- **Admin Portal:** Manage categories (`/categories`), manage products (`/products/manage`), inspect KPIs (customers, products, stock units, low-stock/out-of-stock alerts, order counts, confirmed sales, product-wise sales) and adjust inventory (`/admin/dashboard`), and review/update customer orders (`/admin/orders`).
- **Database Documentation:** See [docs/database/er-diagram.md](docs/database/er-diagram.md) for the ER diagram and normalization summary, and [docs/database/queries.sql](docs/database/queries.sql) for reference SQL queries.

## API Endpoints

| Area | Method & Route | Auth | Description |
| :--- | :--- | :--- | :--- |
| Auth | `POST /api/auth/register` | Public | Register a new Customer account |
| Auth | `POST /api/auth/login` | Public | Authenticate and receive a JWT bearer token |
| Auth | `GET /api/auth/me` | Authenticated | Return current user ID, email, full name, and admin flag |
| Categories | `GET /api/categories`, `GET /api/categories/{id}` | Public | List or retrieve categories |
| Categories | `POST /api/categories`, `PUT /api/categories/{id}`, `DELETE /api/categories/{id}` | Admin | Create, update, or delete categories |
| Products | `GET /api/products`, `GET /api/products/{id}` | Public | List products or retrieve product details with stock |
| Products | `GET /api/products/search` | Public | Keyword search, `categoryId`, `minPrice`, `maxPrice`, `sort`, `page`, `pageSize` |
| Products | `POST /api/products`, `PUT /api/products/{id}`, `DELETE /api/products/{id}` | Admin | Create, update, or delete products |
| Cart | `GET /api/cart` | Authenticated | Retrieve current user's cart with subtotals and total |
| Cart | `POST /api/cart/items`, `PUT /api/cart/items/{productId}`, `DELETE /api/cart/items/{productId}` | Authenticated | Add, update quantity (validated against stock), or remove item |
| Orders | `POST /api/orders/checkout` | Authenticated | Transactional checkout with delivery address, payment simulation, and stock deduction |
| Orders | `GET /api/orders`, `GET /api/orders/{id}` | Authenticated | View customer's order history and order details (owner or Admin) |
| Orders | `POST /api/orders/{id}/cancel` | Authenticated | Cancel an eligible order and restore inventory (owner or Admin) |
| Orders (Admin) | `GET /api/admin/orders`, `PATCH /api/orders/{id}/status` | Admin | View all orders and confirm/cancel orders |
| Inventory & Dashboard | `GET /api/admin/inventory`, `/low-stock`, `/out-of-stock` | Admin | View full, low-stock, or out-of-stock inventory |
| Inventory & Dashboard | `PUT /api/admin/inventory/{productId}`, `PATCH /api/admin/inventory/{productId}/adjust` | Admin | Set or relatively adjust stock with `rowversion` concurrency check |
| Inventory & Dashboard | `GET /api/admin/dashboard` | Admin | Sales, orders, customers, stock summary, and product-wise sales |

## Run locally

Install the .NET 10 SDK, SQL Server or SQL Server LocalDB, Node.js and npm compatible with the Angular project, and the EF Core CLI.

From the repository root, configure the API with .NET user secrets. The example below uses Windows LocalDB. Change the server name if you use a different SQL Server instance.

```powershell
dotnet user-secrets init --project ECommerce.Api
dotnet user-secrets set "ConnectionStrings:DefaultConnection" 'Server=(localdb)\MSSQLLocalDB;Database=ECommerceOrderManagement;Trusted_Connection=True;TrustServerCertificate=True' --project ECommerce.Api
dotnet user-secrets set "Jwt:SigningKey" "<your-random-signing-key-of-at-least-32-bytes>" --project ECommerce.Api
dotnet user-secrets set "Cors:AllowedOrigins:0" "http://localhost:4200" --project ECommerce.Api
dotnet ef database update --project ECommerce.Api --startup-project ECommerce.Api
dotnet run --project ECommerce.Api --launch-profile http
```

In a second terminal, start Angular:

```powershell
cd ecommerce-web
npm ci
npm start
```

Open http://localhost:4200. In Development mode, `DataSeeder` automatically seeds sample categories, products, inventory, and demo accounts configured in `appsettings.Development.json` (`admin@demo.local` / `DemoAdmin123!` and `customer@demo.local` / `DemoCustomer123!`).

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

## Demo Scenarios

1. **Admin Catalog & Inventory:** Sign in as `admin@demo.local`, create a category and product, and set or adjust stock on `/admin/dashboard`.
2. **Customer Discovery & Cart:** Sign in as `customer@demo.local`, search and filter products on `/catalog`, inspect `/products/:id`, and add items to `/cart`.
3. **Transactional Checkout & Cancellation:** Proceed to `/checkout`, enter a delivery address, select a payment method, confirm the order, verify inventory drops, and test cancelling an eligible order on `/orders` to verify stock restoration.
4. **Simulated Payment Decline:** In Development mode, test **Simulate payment decline** on `/checkout` and verify the transaction rolls back with the cart preserved.
5. **Admin Order Management:** Sign back in as Admin and review all orders on `/admin/orders` and updated sales analytics on `/admin/dashboard`.
