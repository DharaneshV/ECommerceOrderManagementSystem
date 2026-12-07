using ECommerce.Api.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ECommerce.Api.Controllers;

[ApiController]
[Route("api/products")]
public class ProductsController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken cancellationToken)
    {
        var products = await db.Products
            .OrderBy(product => product.Id)
            .Select(product => new { product.Id, product.Name, product.Price })
            .ToListAsync(cancellationToken);

        return Ok(products);
    }
}