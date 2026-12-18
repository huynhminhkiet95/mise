using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Mise_API.Models;
using Mise_API.Services;

namespace Mise_API.Controllers;

[ApiController]
[Authorize]
[Route("api")]
public sealed class OrdersController(MiseService service) : ControllerBase
{
    private Guid TenantId => Guid.Parse(User.FindFirstValue("tenant_id")!);

    [HttpGet("orders")]
    public async Task<ActionResult<PageResponse<OrderDto>>> List(
        [FromQuery] int? branchId, [FromQuery] string? status, [FromQuery] string? q,
        [FromQuery] DateTimeOffset? from, [FromQuery] DateTimeOffset? to,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken cancellationToken = default) =>
        Ok(await service.GetOrdersAsync(TenantId, branchId, status, q, from, to, page, pageSize, cancellationToken));

    [HttpGet("orders/{id:long}")]
    public async Task<ActionResult<OrderDto>> Get(long id, CancellationToken cancellationToken) =>
        Ok(await service.GetOrderAsync(TenantId, id, cancellationToken));

    [HttpPost("orders")]
    public async Task<ActionResult<OrderDto>> Create(CreateOrderRequest request, CancellationToken cancellationToken)
    {
        var order = await service.CreateOrderAsync(TenantId, request.TableId, request, cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = order.Id }, order);
    }

    [HttpPatch("orders/{id:long}/status")]
    public async Task<ActionResult<OrderDto>> SetStatus(
        long id, UpdateOrderStatusRequest request, CancellationToken cancellationToken) =>
        Ok(await service.SetOrderStatusAsync(TenantId, id, request.Status, cancellationToken));

    [HttpGet("reports/summary")]
    public async Task<ActionResult<DashboardSummaryDto>> Summary(
        [FromQuery] int? branchId, [FromQuery] DateTimeOffset from, [FromQuery] DateTimeOffset to,
        CancellationToken cancellationToken) =>
        Ok(await service.GetDashboardSummaryAsync(TenantId, branchId, from, to, cancellationToken));
}
