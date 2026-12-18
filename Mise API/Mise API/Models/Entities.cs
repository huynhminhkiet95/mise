namespace Mise_API.Models;

public sealed class Tenant
{
    public Guid Id { get; set; }
    public string Name { get; set; } = "";
    public string Location { get; set; } = "";
    public string Status { get; set; } = "Active";
    public ICollection<AppUser> Users { get; set; } = [];
    public ICollection<Branch> Branches { get; set; } = [];
}

public sealed class AppUser
{
    public Guid Id { get; set; }
    public Guid TenantId { get; set; }
    public Tenant Tenant { get; set; } = null!;
    public string Email { get; set; } = "";
    public string DisplayName { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public string Role { get; set; } = "Server";
    public bool IsActive { get; set; } = true;
    public string BranchName { get; set; } = "All branches";
}

public sealed class Branch
{
    public int Id { get; set; }
    public Guid TenantId { get; set; }
    public Tenant Tenant { get; set; } = null!;
    public string Name { get; set; } = "";
    public string Address { get; set; } = "";
    public string Status { get; set; } = "Active";
}

public sealed class Area
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public Guid TenantId { get; set; }
    public int BranchId { get; set; }
    public string Name { get; set; } = "";
}

public sealed class DiningTable
{
    public long Id { get; set; }
    public Guid TenantId { get; set; }
    public int BranchId { get; set; }
    public string AreaId { get; set; } = "";
    public string Name { get; set; } = "";
    public int Seats { get; set; }
    public string Status { get; set; } = "Available";
    public string Shape { get; set; } = "Square";
    public int X { get; set; }
    public int Y { get; set; }
    public int Width { get; set; } = 80;
    public int Height { get; set; } = 80;
    public int Rotation { get; set; }
    public string Token { get; set; } = "";
    public DateTimeOffset? SessionAt { get; set; }
    public int? SessionGuests { get; set; }
}

public sealed class FloorObject
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public Guid TenantId { get; set; }
    public int BranchId { get; set; }
    public string AreaId { get; set; } = "";
    public string Name { get; set; } = "";
    public string Kind { get; set; } = "";
    public int X { get; set; }
    public int Y { get; set; }
    public int Width { get; set; }
    public int Height { get; set; }
}

public sealed class Product
{
    public int Id { get; set; }
    public Guid TenantId { get; set; }
    public string Name { get; set; } = "";
    public string Category { get; set; } = "";
    public decimal Price { get; set; }
    public string Image { get; set; } = "";
    public bool Available { get; set; } = true;
    public string Description { get; set; } = "";
    public string ModifierGroup { get; set; } = "";
}

public sealed class ModifierGroup
{
    public int Id { get; set; }
    public Guid TenantId { get; set; }
    public string Name { get; set; } = "";
    public List<string> Options { get; set; } = [];
}

public sealed class DiningOrder
{
    public long Id { get; set; }
    public Guid TenantId { get; set; }
    public int BranchId { get; set; }
    public long TableId { get; set; }
    public string TableName { get; set; } = "";
    public DateTimeOffset CreatedAt { get; set; }
    public string Status { get; set; } = "New";
    public List<OrderItem> Items { get; set; } = [];
}

public sealed class OrderItem
{
    public long Id { get; set; }
    public long DiningOrderId { get; set; }
    public DiningOrder Order { get; set; } = null!;
    public int? ProductId { get; set; }
    public string Name { get; set; } = "";
    public int Quantity { get; set; }
    public decimal UnitPrice { get; set; }
    public string Modifier { get; set; } = "";
    public string Note { get; set; } = "";
}

public sealed class ServiceRequestEntity
{
    public string Id { get; set; } = "";
    public Guid TenantId { get; set; }
    public long TableId { get; set; }
    public string Type { get; set; } = "";
    public string Note { get; set; } = "";
    public string Status { get; set; } = "NEW";
    public string? Assignee { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public List<ServiceRequestEvent> Events { get; set; } = [];
}

public sealed class ServiceRequestEvent
{
    public int Id { get; set; }
    public string ServiceRequestId { get; set; } = "";
    public ServiceRequestEntity Request { get; set; } = null!;
    public string Status { get; set; } = "";
    public DateTimeOffset At { get; set; }
}

public sealed class WorkspaceSetting
{
    public Guid TenantId { get; set; }
    public string Contact { get; set; } = "";
    public string Hours { get; set; } = "";
    public string Branding { get; set; } = "#6477D8";
    public bool EmailNotifications { get; set; } = true;
}

public sealed class Plan
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public decimal MonthlyPrice { get; set; }
    public int BranchLimit { get; set; }
    public int TableLimit { get; set; }
    public string Status { get; set; } = "Active";
}

public sealed class Subscription
{
    public Guid TenantId { get; set; }
    public int PlanId { get; set; }
    public Plan Plan { get; set; } = null!;
    public string Status { get; set; } = "Active";
    public string RenewalPeriod { get; set; } = "Monthly";
    public DateTimeOffset RenewalAt { get; set; }
}

public sealed class AdminRecord
{
    public long Id { get; set; }
    public Guid? TenantId { get; set; }
    public string Type { get; set; } = "";
    public string Name { get; set; } = "";
    public string Detail { get; set; } = "";
    public string Extra { get; set; } = "";
    public string Status { get; set; } = "Active";
}
