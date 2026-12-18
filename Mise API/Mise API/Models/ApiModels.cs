using System.ComponentModel.DataAnnotations;

namespace Mise_API.Models;

public sealed record LoginRequest(
    [param: Required, EmailAddress, MaxLength(200)] string Email,
    [param: Required, MinLength(8), MaxLength(128)] string Password);

public sealed record RegisterRequest(
    [param: Required, MaxLength(120)] string RestaurantName,
    [param: Required, EmailAddress, MaxLength(200)] string Email,
    [param: Required, MinLength(8), MaxLength(128)] string Password);

public sealed record AuthResponse(string AccessToken, DateTimeOffset ExpiresAt, UserDto User);
public sealed record UserDto(Guid Id, string Email, string Name, string Role, Guid TenantId);

public sealed record ProductDto(
    int Id, string Name, string Category, decimal Price, string Image, bool Available,
    string Description, string Modifiers);

public sealed record ProductRequest(
    [param: Required, MaxLength(120)] string Name,
    [param: Required, MaxLength(80)] string Category,
    [param: Range(0, 100000000)] decimal Price,
    [param: MaxLength(1000)] string? Description,
    [param: MaxLength(1000)] string? Image,
    bool Available,
    [param: MaxLength(80)] string? Modifiers);

public sealed record ModifierGroupDto(int Id, string Name, IReadOnlyList<string> Options);
public sealed record ModifierGroupRequest(
    [param: Required, MaxLength(80)] string Name,
    [param: Required, MinLength(1), MaxLength(30)] IReadOnlyList<string> Options);

public sealed record OrderItemDto(
    string Key, int? ProductId, string Name, int Quantity, decimal Price, string? Modifier, string? Note);
public sealed record OrderDto(
    long Id, long Table, string Branch, DateTimeOffset CreatedAt, string Status, IReadOnlyList<OrderItemDto> Items);
public sealed record CreateOrderRequest(
    [param: Range(1, long.MaxValue)] long TableId,
    [param: Required, MinLength(1), MaxLength(50)] IReadOnlyList<CreateOrderItemRequest> Items);
public sealed record CreateOrderItemRequest(
    [param: Range(1, int.MaxValue)] int ProductId,
    [param: Range(1, 25)] int Quantity,
    [param: MaxLength(80)] string? Modifier,
    [param: MaxLength(240)] string? Note);
public sealed record UpdateOrderStatusRequest(
    [param: Required, RegularExpression("^(New|Preparing|Ready|Served|Cancelled)$")] string Status);

public sealed record ServiceRequestDto(
    string Id, long TableId, string Type, string Note, string Status, string? Assignee,
    IReadOnlyDictionary<string, long> Events);
public sealed record CreateServiceRequest(
    [param: Required, RegularExpression("^(staff|water|utensils|napkin|help|bill|other)$")] string Type,
    [param: MaxLength(240)] string? Note);
public sealed record UpdateServiceRequest(
    [param: RegularExpression("^(NEW|ACCEPTED|IN_PROGRESS|COMPLETED|CANCELLED)$")] string? Status,
    [param: MaxLength(120)] string? Assignee);

public sealed record PageResponse<T>(
    IReadOnlyList<T> Items, int Page, int PageSize, int TotalItems, int TotalPages);
public sealed record ModuleDto(
    string Title, string Description, IReadOnlyList<string> Columns, IReadOnlyList<ModuleRowDto> Rows);
public sealed record ModuleRowDto(string Id, string Name, string Detail, string Extra, string Status, string? Email = null);
public sealed record ModuleRecordRequest(
    [param: Required, MaxLength(160)] string Name,
    [param: MaxLength(240)] string? Detail,
    [param: MaxLength(240)] string? Extra,
    [param: Required, MaxLength(40)] string Status,
    [param: EmailAddress, MaxLength(200)] string? Email = null,
    [param: MinLength(8), MaxLength(128)] string? Password = null);
public sealed record WorkspaceSettingsDto(
    string Profile, string Contact, string Hours, string Branding, bool Email, string Plan);
public sealed record PlatformSettingsDto(string Contact, bool Email);
public sealed record WorkspaceSettingsRequest(
    [param: Required, MaxLength(120)] string Profile,
    [param: Required, EmailAddress, MaxLength(200)] string Contact,
    [param: MaxLength(100)] string Hours,
    [param: RegularExpression("^#[0-9A-Fa-f]{6}$")] string Branding,
    bool Email);
public sealed record PlatformSettingsRequest(
    [param: Required, EmailAddress, MaxLength(200)] string Contact,
    bool Email);

public sealed record TableDto(
    long Id, string Name, string AreaId, int Seats, string Status, string Shape,
    int X, int Y, int W, int H, int Rotation, string Token, TableSessionDto? Session);
public sealed record TableSessionDto(long At, int Guests);
public sealed record AreaDto(string Id, string Name, string Branch);
public sealed record FloorObjectDto(
    string Id, string Name, string Kind, string AreaId, int X, int Y, int W, int H);
public sealed record FloorPlanDto(
    IReadOnlyList<TableDto> Tables, IReadOnlyList<AreaDto> Areas, IReadOnlyList<FloorObjectDto> Objects);
public sealed record SaveFloorPlanRequest(
    [param: Required] IReadOnlyList<TableDto> Tables,
    [param: Required] IReadOnlyList<AreaDto> Areas,
    [param: Required] IReadOnlyList<FloorObjectDto> Objects);
public sealed record StartSessionRequest([param: Range(1, 100)] int Guests);
public sealed record ChangeSubscriptionRequest([param: Required, MaxLength(40)] string Plan);
public sealed record DashboardSummaryDto(
    decimal Revenue, int Orders, decimal AverageOrderValue, int ActiveTables,
    IReadOnlyDictionary<string, int> OrderStatuses);

public sealed record WorkspaceBootstrapDto(
    string Profile,
    IReadOnlyList<ProductDto> Products,
    IReadOnlyList<OrderDto> Orders,
    FloorPlanDto Layout,
    IReadOnlyList<ServiceRequestDto> Requests,
    IReadOnlyDictionary<string, IReadOnlyList<string>> Modifiers,
    IReadOnlyDictionary<string, ModuleDto> Modules,
    WorkspaceSettingsDto Settings);
public sealed record GuestMenuDto(
    string Profile, long TableId, string TableName, string AreaName, string Branch,
    IReadOnlyList<ProductDto> Products, IReadOnlyDictionary<string, IReadOnlyList<string>> Modifiers,
    IReadOnlyList<ServiceRequestDto> Requests);
public sealed record PlanDto(string Name, decimal MonthlyPrice, int BranchLimit, int TableLimit);
public sealed record BranchDto(int Id, string Name, string Address, string Status);
public sealed record ProductAvailabilityRequest(bool Available);
