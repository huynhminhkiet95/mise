using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Mise_API.Models;
using Mise_API.Services;

namespace Mise_API.Controllers;

[ApiController]
[Authorize]
[Route("api/service-requests")]
public sealed class ServiceRequestsController(MiseService service) : ControllerBase
{
    private Guid TenantId => Guid.Parse(User.FindFirstValue("tenant_id")!);

    [HttpGet]
    public async Task<ActionResult<PageResponse<ServiceRequestDto>>> List(
        [FromQuery] int? branchId, [FromQuery] string? areaId, [FromQuery] long? tableId,
        [FromQuery] string? status, [FromQuery] string? type,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken cancellationToken = default) =>
        Ok(await service.GetServiceRequestsAsync(
            TenantId, branchId, areaId, tableId, status, type, page, pageSize, cancellationToken));

    [HttpPatch("{id}")]
    public async Task<ActionResult<ServiceRequestDto>> Update(
        string id, UpdateServiceRequest request, CancellationToken cancellationToken) =>
        Ok(await service.UpdateServiceRequestAsync(TenantId, id, request, false, null, cancellationToken));
}
