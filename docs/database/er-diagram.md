# E-Commerce Order Management System — Database Design & ER Diagram

## Entity-Relationship Diagram

```mermaid
erDiagram
    AspNetUsers ||--o| Carts : "has one"
    AspNetUsers ||--o{ Orders : "places"
    Categories ||--o{ Products : "contains"
    Carts ||--o{ CartItems : "has"
    Products ||--o{ CartItems : "referenced in"
    Orders ||--o{ OrderItems : "contains"
    Products ||--o{ OrderItems : "ordered as"
    Orders ||--o| Payments : "paid by"
    Products ||--|| Inventory : "tracked in"

    AspNetUsers {
        nvarchar Id PK
        nvarchar FullName
        nvarchar Email UK
        nvarchar PasswordHash
        bit IsActive
    }
    Categories {
        int Id PK
        nvarchar Name UK
        nvarchar Description
        bit IsActive
    }
    Products {
        int Id PK
        nvarchar Name
        nvarchar Description
        decimal Price
        int CategoryId FK
        bit IsActive
    }
    Inventory {
        int ProductId PK,FK
        int QuantityOnHand
        int ReorderLevel
        datetimeoffset LastUpdatedUtc
        rowversion RowVersion
    }
    Carts {
        int Id PK
        nvarchar UserId FK,UK
    }
    CartItems {
        int CartId PK,FK
        int ProductId PK,FK
        int Quantity
    }
    Orders {
        int Id PK
        nvarchar UserId FK
        datetimeoffset CreatedAtUtc
        int Status
        nvarchar DeliveryAddress
    }
    OrderItems {
        int OrderId PK,FK
        int ProductId PK
        nvarchar ProductName
        decimal UnitPrice
        int Quantity
    }
    Payments {
        int OrderId PK,FK
        nvarchar PaymentMethod
        nvarchar PaymentStatus
        decimal Amount
        datetimeoffset PaidAtUtc
    }
```

## Normalization & Integrity Summary

1. **First Normal Form (1NF):** Atomic columns across all tables (`OrderItems` and `CartItems` decompose multi-item orders/carts into rows with composite primary keys).
2. **Second Normal Form (2NF):** Every non-key attribute in `CartItems` (`Quantity`) and `OrderItems` (`ProductName`, `UnitPrice`, `Quantity`) depends on the full composite primary key.
3. **Third Normal Form (3NF):** `Categories`, `Products`, `Inventory`, `Orders`, and `Payments` separate entity attributes to eliminate transitive dependencies; `OrderItems` intentionally snapshots `ProductName` and `UnitPrice` at checkout so historical orders remain immutable when catalog prices change.
4. **Constraints & Indexes:**
   - **Unique constraints:** `Categories.Name`, `Carts.UserId`, `AspNetUsers.NormalizedEmail`, `AspNetUsers.NormalizedUserName`.
   - **Check constraints:** `Products.Price >= 0`, `CartItems.Quantity > 0`, `OrderItems.Quantity > 0`, `OrderItems.UnitPrice >= 0`, `Payments.Amount >= 0`, `Inventory.QuantityOnHand >= 0`, `Inventory.ReorderLevel >= 0`.
   - **Search & Lookup Indexes:** `IX_Products_Name`, `IX_Products_Price`, `IX_Products_CategoryId`, `IX_Orders_UserId_CreatedAtUtc`.
   - **Concurrency:** `Inventory.RowVersion` (`rowversion`) prevents lost updates during stock adjustments, and `Serializable` transactions guard cart-to-order checkout and cancellation stock restoration.
