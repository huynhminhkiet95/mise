using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Mise_API.Models;
using Mise_API.Services;

namespace Mise_API.Controllers;

[ApiController]
[Authorize(Roles = "PlatformAdmin")]
[Route("api/platform/settings")]
public sealed class PlatformSettingsController(MiseService service) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<PlatformSettingsDto>> Get(CancellationToken cancellationToken) =>
        Ok(await service.GetPlatformSettingsAsync(cancellationToken));

    [HttpPut]
    public async Task<ActionResult<PlatformSettingsDto>> Save(
        PlatformSettingsRequest request, CancellationToken cancellationToken) =>
        Ok(await service.SavePlatformSettingsAsync(request, cancellationToken));
}
