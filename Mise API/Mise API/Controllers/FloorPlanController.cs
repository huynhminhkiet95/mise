using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Mise_API.Models;
using Mise_API.Services;

namespace Mise_API.Controllers;

[ApiController]
[Authorize]
[Route("api")]
public sealed class FloorPlanController(MiseService service) : ControllerBase
{
    private Guid TenantId => Guid.Parse(User.FindFirstValue("tenant_id")!);

    [HttpGet("branches/{branchId:int}/floor-plan")]
    public async Task<ActionResult<FloorPlanDto>> Get(int branchId, CancellationToken cancellationToken) =>
        Ok(await service.GetFloorPlanAsync(TenantId, branchId, cancellationToken));

    [HttpPut("branches/{branchId:int}/floor-plan")]
    public async Task<ActionResult<FloorPlanDto>> Save(
        int branchId, SaveFloorPlanRequest request, CancellationToken cancellationToken) =>
        Ok(await service.SaveFloorPlanAsync(TenantId, branchId, request, cancellationToken));

    [HttpPatch("tables/{id:long}/status")]
    public async Task<ActionResult<TableDto>> SetStatus(
        long id, TableStatusRequest request, CancellationToken cancellationToken) =>
        Ok(await service.SetTableStatusAsync(TenantId, id, request.Status, cancellationToken));

    [HttpPost("tables/{id:long}/sessions")]
    public async Task<ActionResult<TableDto>> StartSession(
        long id, StartSessionRequest request, CancellationToken cancellationToken) =>
        Ok(await service.StartSessionAsync(TenantId, id, request.Guests, cancellationToken));

    [HttpDelete("tables/{id:long}/sessions/current")]
    public async Task<ActionResult<TableDto>> EndSession(long id, CancellationToken cancellationToken) =>
        Ok(await service.EndSessionAsync(TenantId, id, cancellationToken));

    [HttpPost("tables/{id:long}/qr/regenerate")]
    public async Task<ActionResult<TableDto>> RegenerateQr(long id, CancellationToken cancellationToken) =>
        Ok(await service.RegenerateQrAsync(TenantId, id, cancellationToken));
}

public sealed record TableStatusRequest(
    [param: Required, RegularExpression("^(Available|Occupied|Reserved|Disabled)$")] string Status);
