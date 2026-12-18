using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Mise_API.Models;
using Mise_API.Services;

namespace Mise_API.Controllers;

[ApiController]
[Authorize]
[Route("api")]
public sealed class WorkspaceController(MiseService service) : ControllerBase
{
    private Guid TenantId => Guid.TryParse(User.FindFirstValue("tenant_id"), out var tenantId)
        ? tenantId
        : throw new ApiException(StatusCodes.Status401Unauthorized, "The access token has no workspace claim.");

    [HttpGet("workspace/bootstrap")]
    public async Task<ActionResult<WorkspaceBootstrapDto>> Bootstrap(CancellationToken cancellationToken)
    {
        var bootstrap = await service.GetBootstrapAsync(
            TenantId, User.IsInRole("PlatformAdmin"), cancellationToken);
        if (User.IsInRole("Owner"))
        {
            return Ok(bootstrap);
        }
        var modules = bootstrap.Modules.ToDictionary(x => x.Key, x =>
            x.Key == "staff" ? HideStaffEmails(x.Key, x.Value) : x.Value);
        return Ok(bootstrap with { Modules = modules });
    }

    [HttpGet("workspace/settings")]
    public async Task<ActionResult<WorkspaceSettingsDto>> GetSettings(CancellationToken cancellationToken) =>
        Ok(await service.GetSettingsAsync(TenantId, cancellationToken));

    [HttpPut("workspace/settings")]
    public async Task<ActionResult<WorkspaceSettingsDto>> SaveSettings(
        WorkspaceSettingsRequest request, CancellationToken cancellationToken) =>
        Ok(await service.SaveSettingsAsync(TenantId, request, cancellationToken));

    [HttpGet("branches")]
    public async Task<ActionResult<IReadOnlyList<BranchDto>>> Branches(CancellationToken cancellationToken) =>
        Ok(await service.GetBranchesAsync(TenantId, cancellationToken));

    [HttpGet("modules/{type}")]
    public async Task<ActionResult<ModuleDto>> GetModule(string type, CancellationToken cancellationToken)
    {
        if (IsPlatformModule(type) && !User.IsInRole("PlatformAdmin"))
        {
            return Forbid();
        }
        return Ok(HideStaffEmails(type, await service.GetModuleAsync(TenantId, type, cancellationToken)));
    }

    [HttpPost("modules/{type}")]
    public async Task<ActionResult<ModuleDto>> AddModuleRecord(
        string type, ModuleRecordRequest request, CancellationToken cancellationToken)
    {
        if (IsPlatformModule(type) && !User.IsInRole("PlatformAdmin"))
        {
            return Forbid();
        }
        if (type == "staff" && !User.IsInRole("Owner"))
        {
            return Forbid();
        }
        var result = await service.SaveModuleRecordAsync(TenantId, type, null, request, cancellationToken);
        return CreatedAtAction(nameof(GetModule), new { type }, HideStaffEmails(type, result));
    }

    [HttpPut("modules/{type}/{id}")]
    public async Task<ActionResult<ModuleDto>> UpdateModuleRecord(
        string type, string id, ModuleRecordRequest request, CancellationToken cancellationToken)
    {
        if (IsPlatformModule(type) && !User.IsInRole("PlatformAdmin"))
        {
            return Forbid();
        }
        if (type == "staff" && !User.IsInRole("Owner"))
        {
            return Forbid();
        }
        return Ok(HideStaffEmails(type, await service.SaveModuleRecordAsync(TenantId, type, id, request, cancellationToken)));
    }

    [HttpDelete("modules/{type}/{id}")]
    public async Task<ActionResult<ModuleDto>> DeleteModuleRecord(
        string type, string id, CancellationToken cancellationToken)
    {
        if (IsPlatformModule(type) && !User.IsInRole("PlatformAdmin"))
        {
            return Forbid();
        }
        return Ok(HideStaffEmails(type, await service.DeleteModuleRecordAsync(TenantId, type, id, cancellationToken)));
    }

    [HttpGet("plans")]
    public async Task<ActionResult<IReadOnlyList<PlanDto>>> GetPlans(CancellationToken cancellationToken) =>
        Ok(await service.GetPlansAsync(cancellationToken));

    [HttpGet("subscriptions/current")]
    public async Task<ActionResult<WorkspaceSettingsDto>> CurrentSubscription(CancellationToken cancellationToken) =>
        Ok(await service.GetSettingsAsync(TenantId, cancellationToken));

    [HttpPost("subscriptions/current/plan")]
    public async Task<ActionResult<WorkspaceSettingsDto>> ChangePlan(
        ChangeSubscriptionRequest request, CancellationToken cancellationToken) =>
        Ok(await service.ChangeSubscriptionAsync(TenantId, request.Plan, cancellationToken));

    private static bool IsPlatformModule(string type) =>
        type is "tenants" or "users" or "plans" or "subscriptions" or "activity" or "audit" or "support";

    private ModuleDto HideStaffEmails(string type, ModuleDto module) =>
        type != "staff" || User.IsInRole("Owner")
            ? module
            : module with { Rows = module.Rows.Select(row => row with { Email = null }).ToArray() };
}
