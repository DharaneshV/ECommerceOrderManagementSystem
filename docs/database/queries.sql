-- E-Commerce Order Management System: Reference SQL Queries
-- Covers Days 1-8 SQL verification, CRUD, JOINs, Search/Pagination, Transactions, and Dashboard Aggregation.

-- 1. Categories & Products CRUD + JOIN Queries
SELECT p.Id AS ProductId,
       p.Name AS ProductName,
       p.Description,
       p.Price,
       p.IsActive,
       c.Id AS CategoryId,
       c.Name AS CategoryName,
       ISNULL(i.QuantityOnHand, 0) AS AvailableStock
FROM Products p
INNER JOIN Categories c ON p.CategoryId = c.Id
LEFT JOIN Inventory i ON p.Id = i.ProductId
WHERE p.IsActive = 1
ORDER BY p.Name;

-- 2. Product Search, Category + Price Range Filter, Sorting & Pagination
DECLARE @Search NVARCHAR(100) = N'Keyboard';
DECLARE @CategoryId INT = NULL;
DECLARE @MinPrice DECIMAL(18,2) = 20.00;
DECLARE @MaxPrice DECIMAL(18,2) = 200.00;
DECLARE @Page INT = 1;
DECLARE @PageSize INT = 10;

SELECT p.Id, p.Name, p.Price, c.Name AS CategoryName, ISNULL(i.QuantityOnHand, 0) AS AvailableStock
FROM Products p
INNER JOIN Categories c ON p.CategoryId = c.Id
LEFT JOIN Inventory i ON p.Id = i.ProductId
WHERE p.IsActive = 1
  AND (@Search IS NULL OR p.Name LIKE N'%' + @Search + N'%')
  AND (@CategoryId IS NULL OR p.CategoryId = @CategoryId)
  AND (@MinPrice IS NULL OR p.Price >= @MinPrice)
  AND (@MaxPrice IS NULL OR p.Price <= @MaxPrice)
ORDER BY p.Price ASC, p.Id ASC
OFFSET (@Page - 1) * @PageSize ROWS FETCH NEXT @PageSize ROWS ONLY;

-- 3. Inventory Low-Stock & Out-of-Stock Queries
SELECT p.Id, p.Name, i.QuantityOnHand, i.ReorderLevel, i.LastUpdatedUtc
FROM Products p
LEFT JOIN Inventory i ON p.Id = i.ProductId
WHERE ISNULL(i.QuantityOnHand, 0) <= ISNULL(i.ReorderLevel, 5)
ORDER BY ISNULL(i.QuantityOnHand, 0) ASC, p.Name ASC;

SELECT p.Id, p.Name, ISNULL(i.QuantityOnHand, 0) AS QuantityOnHand
FROM Products p
LEFT JOIN Inventory i ON p.Id = i.ProductId
WHERE ISNULL(i.QuantityOnHand, 0) = 0;

-- 4. Dashboard Aggregate Queries (Total Sales, Order Status Breakdown, Product-wise Sales)
SELECT o.Status, COUNT(*) AS OrderCount
FROM Orders o
GROUP BY o.Status;

SELECT ISNULL(SUM(p.Amount), 0) AS ConfirmedSales
FROM Payments p
INNER JOIN Orders o ON p.OrderId = o.Id
WHERE o.Status = 1; -- 1 = Confirmed

SELECT oi.ProductId,
       oi.ProductName,
       SUM(oi.Quantity) AS UnitsSold,
       SUM(oi.UnitPrice * oi.Quantity) AS TotalRevenue
FROM OrderItems oi
INNER JOIN Orders o ON oi.OrderId = o.Id
WHERE o.Status = 1
GROUP BY oi.ProductId, oi.ProductName
ORDER BY TotalRevenue DESC, UnitsSold DESC;

-- 5. Transactional Checkout Pattern (COMMIT / ROLLBACK)
BEGIN TRANSACTION;
BEGIN TRY
    UPDATE Inventory
    SET QuantityOnHand = QuantityOnHand - 2,
        LastUpdatedUtc = SYSUTCDATETIME()
    WHERE ProductId = 1 AND QuantityOnHand >= 2;

    IF @@ROWCOUNT = 0
    BEGIN
        THROW 50001, 'Insufficient stock for product.', 1;
    END

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
