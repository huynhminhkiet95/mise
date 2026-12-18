using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Mise_API.Models;
using Mise_API.Services;

namespace Mise_API.Controllers;

[ApiController]
[Authorize]
[Route("api/products")]
public sealed class ProductsController(MiseService service) : ControllerBase
{
    private Guid TenantId => Guid.Parse(User.FindFirstValue("tenant_id")!);

    [HttpGet]
    public async Task<ActionResult<PageResponse<ProductDto>>> List(
        [FromQuery] string? search, [FromQuery] bool? available,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken cancellationToken = default) =>
        Ok(await service.GetProductsAsync(TenantId, search, available, page, pageSize, cancellationToken));

    [HttpPost]
    public async Task<ActionResult<ProductDto>> Create(ProductRequest request, CancellationToken cancellationToken)
    {
        var product = await service.SaveProductAsync(TenantId, null, request, cancellationToken);
        return CreatedAtAction(nameof(List), new { search = product.Name }, product);
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<ProductDto>> Update(int id, ProductRequest request, CancellationToken cancellationToken) =>
        Ok(await service.SaveProductAsync(TenantId, id, request, cancellationToken));

    [HttpPatch("{id:int}/availability")]
    public async Task<ActionResult<ProductDto>> SetAvailability(
        int id, ProductAvailabilityRequest request, CancellationToken cancellationToken) =>
        Ok(await service.SetProductAvailabilityAsync(TenantId, id, request.Available, cancellationToken));

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken cancellationToken)
    {
        await service.DeleteProductAsync(TenantId, id, cancellationToken);
        return NoContent();
    }
}
