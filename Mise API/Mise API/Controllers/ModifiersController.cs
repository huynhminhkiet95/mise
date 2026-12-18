using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Mise_API.Models;
using Mise_API.Services;

namespace Mise_API.Controllers;

[ApiController]
[Authorize]
[Route("api/modifier-groups")]
public sealed class ModifiersController(MiseService service) : ControllerBase
{
    private Guid TenantId => Guid.Parse(User.FindFirstValue("tenant_id")!);

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<ModifierGroupDto>>> List(CancellationToken cancellationToken) =>
        Ok(await service.GetModifierGroupsAsync(TenantId, cancellationToken));

    [HttpPost]
    public async Task<ActionResult<ModifierGroupDto>> Create(ModifierGroupRequest request, CancellationToken cancellationToken)
    {
        var group = await service.SaveModifierGroupAsync(TenantId, null, request, cancellationToken);
        return CreatedAtAction(nameof(List), group);
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<ModifierGroupDto>> Update(int id, ModifierGroupRequest request, CancellationToken cancellationToken) =>
        Ok(await service.SaveModifierGroupAsync(TenantId, id, request, cancellationToken));

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken cancellationToken)
    {
        await service.DeleteModifierGroupAsync(TenantId, id, cancellationToken);
        return NoContent();
    }
}
