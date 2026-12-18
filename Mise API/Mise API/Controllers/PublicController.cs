using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Mise_API.Models;
using Mise_API.Services;

namespace Mise_API.Controllers;

[ApiController]
[AllowAnonymous]
[Route("api/public")]
public sealed class PublicController(MiseService service) : ControllerBase
{
    [HttpGet("tables/{token}/menu")]
    public async Task<ActionResult<GuestMenuDto>> Menu(string token, CancellationToken cancellationToken) =>
        Ok(await service.GetGuestMenuAsync(token, cancellationToken));

    [HttpGet("tables/{token}/service-requests")]
    public async Task<ActionResult<IReadOnlyList<ServiceRequestDto>>> RefreshGuestState(string token, CancellationToken cancellationToken) =>
        Ok(await service.GetGuestRequestsAsync(token, cancellationToken));

    [HttpPost("tables/{token}/orders")]
    public async Task<ActionResult<OrderDto>> PlaceOrder(
        string token, CreateOrderRequest request, CancellationToken cancellationToken)
    {
        var order = await service.CreateGuestOrderAsync(token, request, cancellationToken);
        return CreatedAtAction(nameof(GetOrder), new { token, id = order.Id }, order);
    }

    [HttpGet("tables/{token}/orders/{id:long}")]
    public async Task<ActionResult<OrderDto>> GetOrder(string token, long id, CancellationToken cancellationToken) =>
        Ok(await service.GetGuestOrderAsync(token, id, cancellationToken));

    [HttpPost("tables/{token}/service-requests")]
    public async Task<ActionResult<ServiceRequestDto>> CreateRequest(
        string token, CreateServiceRequest request, CancellationToken cancellationToken)
    {
        var result = await service.CreateServiceRequestAsync(token, request, cancellationToken);
        return Ok(result);
    }

    [HttpPatch("tables/{token}/service-requests/{id}")]
    public async Task<ActionResult<ServiceRequestDto>> CancelRequest(
        string token, string id, CancellationToken cancellationToken)
        => Ok(await service.CancelGuestServiceRequestAsync(token, id, cancellationToken));
}
