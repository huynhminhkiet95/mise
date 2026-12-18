using System.Globalization;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Mise_API.Models;
using Mise_API.Repositories;

namespace Mise_API.Services;

public sealed class MiseService(IMiseRepository repository)
{
    private static readonly string[] OrderStatuses = ["New", "Preparing", "Ready", "Served", "Cancelled"];
    private static readonly string[] RequestStatuses = ["NEW", "ACCEPTED", "IN_PROGRESS", "COMPLETED", "CANCELLED"];
    private static readonly string[] StaffRoles = ["Owner", "Manager", "Chef", "Server"];
    private static readonly string[] PlatformOnlyModules = ["tenants", "users", "subscriptions", "activity", "audit", "support"];
    private readonly PasswordHasher<AppUser> passwordHasher = new();
    private static readonly Dictionary<string, (string Title, string Description, string[] Columns)> ModuleInfo = new()
    {
        ["branches"] = ("Branches", "Manage locations and the teams that operate them.", ["Branch", "Address", "Team"]),
        ["staff"] = ("Staff & roles", "Manage your team, locations and access permissions.", ["Team member", "Role", "Branch"]),
        ["tenants"] = ("Restaurants", "Manage restaurant workspaces across the platform.", ["Restaurant", "Location", "Plan"]),
        ["users"] = ("Platform users", "Review and manage accounts across workspaces.", ["User", "Restaurant", "Role"]),
        ["plans"] = ("Subscription plans", "Configure available plans and their usage limits.", ["Plan", "Price", "Usage limits"]),
        ["subscriptions"] = ("Subscriptions", "Review current subscriptions and renewal status.", ["Restaurant", "Plan", "Renewal"]),
        ["activity"] = ("System activity", "Monitor recent platform events.", ["Event", "Workspace", "Time"]),
        ["audit"] = ("Audit logs", "Review administrative actions across the platform.", ["Action", "Actor", "Workspace"]),
        ["support"] = ("Support", "Track requests from restaurant teams.", ["Request", "Workspace", "Priority"])
    };

    public async Task<WorkspaceBootstrapDto> GetBootstrapAsync(
        Guid tenantId, bool platformAdmin, CancellationToken cancellationToken)
    {
        var products = await repository.Query<Product>().Where(x => x.TenantId == tenantId).OrderBy(x => x.Id).ToListAsync(cancellationToken);
        var branchesQuery = repository.Query<Branch>();
        var ordersQuery = repository.Query<DiningOrder>();
        if (!platformAdmin)
        {
            branchesQuery = branchesQuery.Where(x => x.TenantId == tenantId);
            ordersQuery = ordersQuery.Where(x => x.TenantId == tenantId);
        }
        var branches = await branchesQuery.ToListAsync(cancellationToken);
        var orders = await ordersQuery.Include(x => x.Items)
            .OrderByDescending(x => x.CreatedAt).ToListAsync(cancellationToken);
        var tables = await repository.Query<DiningTable>().Where(x => x.TenantId == tenantId).ToListAsync(cancellationToken);
        var areas = await repository.Query<Area>().Where(x => x.TenantId == tenantId).ToListAsync(cancellationToken);
        var objects = await repository.Query<FloorObject>().Where(x => x.TenantId == tenantId).ToListAsync(cancellationToken);
        var requests = await repository.Query<ServiceRequestEntity>().Include(x => x.Events)
            .Where(x => x.TenantId == tenantId).OrderByDescending(x => x.CreatedAt).ToListAsync(cancellationToken);
        var groups = await repository.Query<ModifierGroup>().Where(x => x.TenantId == tenantId).ToListAsync(cancellationToken);
        var settings = await GetSettingsAsync(tenantId, cancellationToken);
        var modules = await GetModulesAsync(tenantId, cancellationToken);
        if (!platformAdmin)
        {
            modules = modules.Where(x => !PlatformOnlyModules.Contains(x.Key))
                .ToDictionary(x => x.Key, x => x.Value);
        }
        var tenant = await repository.Query<Tenant>().SingleAsync(x => x.Id == tenantId, cancellationToken);

        return new WorkspaceBootstrapDto(
            tenant.Name,
            products.Select(ToProductDto).ToArray(),
            orders.Select(x => ToOrderDto(x, branches)).ToArray(),
            new FloorPlanDto(
                tables.Select(ToTableDto).ToArray(),
                areas.Select(x => new AreaDto(x.Id, x.Name, branches.Single(b => b.Id == x.BranchId).Name)).ToArray(),
                objects.Select(x => new FloorObjectDto(x.Id, x.Name, x.Kind, x.AreaId, x.X, x.Y, x.Width, x.Height)).ToArray()),
            requests.Select(ToServiceRequestDto).ToArray(),
            groups.ToDictionary(x => x.Name, x => (IReadOnlyList<string>)x.Options),
            modules,
            settings);
    }

    public async Task<PageResponse<ProductDto>> GetProductsAsync(
        Guid tenantId, string? search, bool? available, int page, int pageSize, CancellationToken cancellationToken)
    {
        var query = repository.Query<Product>().Where(x => x.TenantId == tenantId);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var value = search.Trim();
            query = query.Where(x => x.Name.Contains(value) || x.Category.Contains(value));
        }
        if (available.HasValue)
        {
            query = query.Where(x => x.Available == available.Value);
        }
        return await ToPageAsync(query.OrderBy(x => x.Name), x => ToProductDto(x), page, pageSize, cancellationToken);
    }

    public async Task<ProductDto> SaveProductAsync(
        Guid tenantId, int? id, ProductRequest request, CancellationToken cancellationToken)
    {
        Product product;
        if (id.HasValue)
        {
            product = await repository.Query<Product>().SingleOrDefaultAsync(
                x => x.TenantId == tenantId && x.Id == id.Value, cancellationToken)
                ?? throw new ApiException(StatusCodes.Status404NotFound, "Product was not found.");
        }
        else
        {
            product = new Product { TenantId = tenantId };
            repository.Add(product);
        }
        product.Name = request.Name.Trim();
        product.Category = request.Category.Trim();
        product.Price = request.Price;
        product.Description = request.Description?.Trim() ?? "";
        product.Image = request.Image?.Trim() ?? "";
        product.Available = request.Available;
        product.ModifierGroup = request.Modifiers?.Trim() ?? "";
        await repository.SaveChangesAsync(cancellationToken);
        return ToProductDto(product);
    }

    public async Task DeleteProductAsync(Guid tenantId, int id, CancellationToken cancellationToken)
    {
        var product = await repository.Query<Product>().SingleOrDefaultAsync(
            x => x.TenantId == tenantId && x.Id == id, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Product was not found.");
        repository.Remove(product);
        await repository.SaveChangesAsync(cancellationToken);
    }

    public async Task<ProductDto> SetProductAvailabilityAsync(
        Guid tenantId, int id, bool available, CancellationToken cancellationToken)
    {
        var product = await repository.Query<Product>().SingleOrDefaultAsync(
            x => x.TenantId == tenantId && x.Id == id, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Product was not found.");
        product.Available = available;
        await repository.SaveChangesAsync(cancellationToken);
        return ToProductDto(product);
    }

    public async Task<IReadOnlyList<ModifierGroupDto>> GetModifierGroupsAsync(Guid tenantId, CancellationToken cancellationToken)
    {
        var groups = await repository.Query<ModifierGroup>().Where(x => x.TenantId == tenantId)
            .OrderBy(x => x.Name).ToListAsync(cancellationToken);
        return groups.Select(x => new ModifierGroupDto(x.Id, x.Name, x.Options)).ToArray();
    }

    public async Task<ModifierGroupDto> SaveModifierGroupAsync(
        Guid tenantId, int? id, ModifierGroupRequest request, CancellationToken cancellationToken)
    {
        var name = request.Name.Trim();
        var options = request.Options.Select(x => x.Trim()).Where(x => x.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (options.Count == 0)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "At least one non-empty modifier option is required.");
        }
        var duplicate = await repository.Query<ModifierGroup>().AnyAsync(
            x => x.TenantId == tenantId && x.Name == name && (!id.HasValue || x.Id != id.Value), cancellationToken);
        if (duplicate)
        {
            throw new ApiException(StatusCodes.Status409Conflict, "A modifier group with this name already exists.");
        }
        var group = id.HasValue
            ? await repository.Query<ModifierGroup>().SingleOrDefaultAsync(x => x.TenantId == tenantId && x.Id == id.Value, cancellationToken)
                ?? throw new ApiException(StatusCodes.Status404NotFound, "Modifier group was not found.")
            : new ModifierGroup { TenantId = tenantId };
        var oldName = group.Name;
        group.Name = name;
        group.Options = options;
        if (!id.HasValue)
        {
            repository.Add(group);
        }
        if (id.HasValue && oldName != name)
        {
            var products = await repository.Query<Product>().Where(x => x.TenantId == tenantId && x.ModifierGroup == oldName).ToListAsync(cancellationToken);
            products.ForEach(x => x.ModifierGroup = name);
        }
        await repository.SaveChangesAsync(cancellationToken);
        return new ModifierGroupDto(group.Id, group.Name, group.Options);
    }

    public async Task DeleteModifierGroupAsync(Guid tenantId, int id, CancellationToken cancellationToken)
    {
        var group = await repository.Query<ModifierGroup>().SingleOrDefaultAsync(
            x => x.TenantId == tenantId && x.Id == id, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Modifier group was not found.");
        var products = await repository.Query<Product>().Where(x => x.TenantId == tenantId && x.ModifierGroup == group.Name).ToListAsync(cancellationToken);
        products.ForEach(x => x.ModifierGroup = "");
        repository.Remove(group);
        await repository.SaveChangesAsync(cancellationToken);
    }

    public async Task<PageResponse<OrderDto>> GetOrdersAsync(
        Guid tenantId, int? branchId, string? status, string? search, DateTimeOffset? from, DateTimeOffset? to,
        int page, int pageSize, CancellationToken cancellationToken)
    {
        var query = repository.Query<DiningOrder>().Include(x => x.Items).Where(x => x.TenantId == tenantId);
        if (branchId.HasValue) query = query.Where(x => x.BranchId == branchId.Value);
        if (!string.IsNullOrWhiteSpace(status) && status != "All statuses") query = query.Where(x => x.Status == status);
        if (from.HasValue) query = query.Where(x => x.CreatedAt >= from.Value);
        if (to.HasValue) query = query.Where(x => x.CreatedAt < to.Value);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var value = search.Trim().TrimStart('#');
            query = query.Where(x => x.TableName.Contains(value) || x.Items.Any(i => i.Name.Contains(value)) ||
                x.Id.ToString().Contains(value));
        }
        var branches = await repository.Query<Branch>().Where(x => x.TenantId == tenantId).ToListAsync(cancellationToken);
        return await ToPageAsync(query.OrderByDescending(x => x.CreatedAt), x => ToOrderDto(x, branches), page, pageSize, cancellationToken);
    }

    public async Task<OrderDto> GetOrderAsync(Guid tenantId, long id, CancellationToken cancellationToken)
    {
        var order = await repository.Query<DiningOrder>().Include(x => x.Items)
            .SingleOrDefaultAsync(x => x.TenantId == tenantId && x.Id == id, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Order was not found.");
        var branches = await repository.Query<Branch>().Where(x => x.TenantId == tenantId).ToListAsync(cancellationToken);
        return ToOrderDto(order, branches);
    }

    public async Task<OrderDto> CreateOrderAsync(
        Guid tenantId, long tableId, CreateOrderRequest request, CancellationToken cancellationToken)
    {
        var table = await repository.Query<DiningTable>().SingleOrDefaultAsync(
            x => x.TenantId == tenantId && x.Id == tableId, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Table was not found.");
        if (table.Status == "Disabled")
        {
            throw new ApiException(StatusCodes.Status409Conflict, "Orders cannot be placed at a disabled table.");
        }
        var products = await repository.Query<Product>()
            .Where(x => x.TenantId == tenantId && request.Items.Select(i => i.ProductId).Contains(x.Id))
            .ToDictionaryAsync(x => x.Id, cancellationToken);
        if (products.Count != request.Items.Select(x => x.ProductId).Distinct().Count())
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "One or more products are unavailable.");
        }
        var order = new DiningOrder
        {
            TenantId = tenantId,
            BranchId = table.BranchId,
            TableId = table.Id,
            TableName = table.Name,
            CreatedAt = DateTimeOffset.UtcNow,
            Status = "New",
            Items = request.Items.Select(item =>
            {
                var product = products[item.ProductId];
                if (!product.Available)
                {
                    throw new ApiException(StatusCodes.Status409Conflict, $"'{product.Name}' is not currently available.");
                }
                return new OrderItem
                {
                    ProductId = product.Id,
                    Name = product.Name,
                    Quantity = item.Quantity,
                    UnitPrice = product.Price,
                    Modifier = item.Modifier?.Trim() ?? "",
                    Note = item.Note?.Trim() ?? ""
                };
            }).ToList()
        };
        repository.Add(order);
        await repository.SaveChangesAsync(cancellationToken);
        var branches = await repository.Query<Branch>().Where(x => x.TenantId == tenantId).ToListAsync(cancellationToken);
        return ToOrderDto(order, branches);
    }

    public async Task<OrderDto> CreateGuestOrderAsync(
        string token, CreateOrderRequest request, CancellationToken cancellationToken)
    {
        var table = await repository.Query<DiningTable>().SingleOrDefaultAsync(x => x.Token == token, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "QR code was not found.");
        return await CreateOrderAsync(table.TenantId, table.Id, request, cancellationToken);
    }

    public async Task<OrderDto> GetGuestOrderAsync(
        string token, long orderId, CancellationToken cancellationToken)
    {
        var table = await repository.Query<DiningTable>().SingleOrDefaultAsync(x => x.Token == token, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "QR code was not found.");
        var order = await repository.Query<DiningOrder>().Include(x => x.Items)
            .SingleOrDefaultAsync(x => x.TenantId == table.TenantId && x.Id == orderId && x.TableId == table.Id, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Order was not found for this table.");
        var branches = await repository.Query<Branch>().Where(x => x.TenantId == table.TenantId).ToListAsync(cancellationToken);
        return ToOrderDto(order, branches);
    }

    public async Task<OrderDto> SetOrderStatusAsync(
        Guid tenantId, long id, string status, CancellationToken cancellationToken)
    {
        if (!OrderStatuses.Contains(status, StringComparer.Ordinal))
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Order status is not supported.");
        }
        var order = await repository.Query<DiningOrder>().Include(x => x.Items)
            .SingleOrDefaultAsync(x => x.TenantId == tenantId && x.Id == id, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Order was not found.");
        order.Status = status;
        await repository.SaveChangesAsync(cancellationToken);
        var branches = await repository.Query<Branch>().Where(x => x.TenantId == tenantId).ToListAsync(cancellationToken);
        return ToOrderDto(order, branches);
    }

    public async Task<FloorPlanDto> SaveFloorPlanAsync(
        Guid tenantId, int branchId, SaveFloorPlanRequest request, CancellationToken cancellationToken)
    {
        var branch = await repository.Query<Branch>().SingleOrDefaultAsync(
            x => x.TenantId == tenantId && x.Id == branchId, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Branch was not found.");
        var areaInputs = request.Areas.Where(x => x.Branch == branch.Name).ToArray();
        var areaIds = areaInputs.Select(x => x.Id).ToHashSet(StringComparer.Ordinal);
        if (areaInputs.Any(x => string.IsNullOrWhiteSpace(x.Id) || string.IsNullOrWhiteSpace(x.Name)) ||
            areaInputs.Select(x => x.Name.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).Count() != areaInputs.Length)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Area names must be unique within a branch.");
        }

        var tableInputs = request.Tables.Where(x => areaIds.Contains(x.AreaId)).ToArray();
        var objectInputs = request.Objects.Where(x => areaIds.Contains(x.AreaId)).ToArray();
        if (tableInputs.GroupBy(x => x.AreaId).Any(group =>
            group.Select(x => x.Name.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).Count() != group.Count()))
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Table names must be unique within each area.");
        }
        ValidateFloorItems(tableInputs, objectInputs, areaIds);

        var currentAreas = await repository.Query<Area>().Where(x => x.TenantId == tenantId && x.BranchId == branchId).ToListAsync(cancellationToken);
        var currentTables = await repository.Query<DiningTable>().Where(x => x.TenantId == tenantId && x.BranchId == branchId).ToListAsync(cancellationToken);
        var currentObjects = await repository.Query<FloorObject>().Where(x => x.TenantId == tenantId && x.BranchId == branchId).ToListAsync(cancellationToken);
        var tableIds = tableInputs.Select(x => x.Id).ToHashSet();
        var removedTables = currentTables.Where(x => !tableIds.Contains(x.Id)).ToList();
        if (removedTables.Any(x => x.SessionAt.HasValue) ||
            await repository.Query<ServiceRequestEntity>().AnyAsync(
                x => removedTables.Select(t => t.Id).Contains(x.TableId) && x.Status != "COMPLETED" && x.Status != "CANCELLED",
                cancellationToken))
        {
            throw new ApiException(StatusCodes.Status409Conflict, "Close table sessions and resolve requests before deleting tables.");
        }

        var areaMap = currentAreas.ToDictionary(x => x.Id);
        foreach (var input in areaInputs)
        {
            if (areaMap.TryGetValue(input.Id, out var area))
            {
                area.Name = input.Name.Trim();
            }
            else
            {
                repository.Add(new Area { Id = input.Id, TenantId = tenantId, BranchId = branchId, Name = input.Name.Trim() });
            }
        }
        repository.RemoveRange(currentAreas.Where(x => !areaIds.Contains(x.Id)));

        var tableMap = currentTables.ToDictionary(x => x.Id);
        foreach (var input in tableInputs)
        {
            if (tableMap.TryGetValue(input.Id, out var table))
            {
                table.Name = input.Name.Trim();
                table.AreaId = input.AreaId;
                table.Seats = input.Seats;
                table.Status = input.Status;
                table.Shape = input.Shape;
                table.X = input.X;
                table.Y = input.Y;
                table.Width = input.W;
                table.Height = input.H;
                table.Rotation = input.Rotation;
                table.Token = input.Token;
                table.SessionAt = input.Session is null ? null : DateTimeOffset.FromUnixTimeMilliseconds(input.Session.At);
                table.SessionGuests = input.Session?.Guests;
            }
            else
            {
                repository.Add(new DiningTable
                {
                    Id = input.Id,
                    TenantId = tenantId,
                    BranchId = branchId,
                    AreaId = input.AreaId,
                    Name = input.Name.Trim(),
                    Seats = input.Seats,
                    Status = input.Status,
                    Shape = input.Shape,
                    X = input.X,
                    Y = input.Y,
                    Width = input.W,
                    Height = input.H,
                    Rotation = input.Rotation,
                    Token = string.IsNullOrWhiteSpace(input.Token) ? Guid.NewGuid().ToString("N") : input.Token,
                    SessionAt = input.Session is null ? null : DateTimeOffset.FromUnixTimeMilliseconds(input.Session.At),
                    SessionGuests = input.Session?.Guests
                });
            }
        }
        repository.RemoveRange(removedTables);

        var objectMap = currentObjects.ToDictionary(x => x.Id);
        foreach (var input in objectInputs)
        {
            if (objectMap.TryGetValue(input.Id, out var obj))
            {
                obj.Name = input.Name.Trim();
                obj.AreaId = input.AreaId;
                obj.Kind = input.Kind;
                obj.X = input.X;
                obj.Y = input.Y;
                obj.Width = input.W;
                obj.Height = input.H;
            }
            else
            {
                repository.Add(new FloorObject
                {
                    Id = input.Id,
                    TenantId = tenantId,
                    BranchId = branchId,
                    AreaId = input.AreaId,
                    Name = input.Name.Trim(),
                    Kind = input.Kind,
                    X = input.X,
                    Y = input.Y,
                    Width = input.W,
                    Height = input.H
                });
            }
        }
        repository.RemoveRange(currentObjects.Where(x => !objectInputs.Any(input => input.Id == x.Id)));
        await repository.SaveChangesAsync(cancellationToken);
        var updatedAreas = await repository.Query<Area>().Where(x => x.TenantId == tenantId).ToListAsync(cancellationToken);
        var updatedTables = await repository.Query<DiningTable>().Where(x => x.TenantId == tenantId).ToListAsync(cancellationToken);
        var updatedObjects = await repository.Query<FloorObject>().Where(x => x.TenantId == tenantId).ToListAsync(cancellationToken);
        return new FloorPlanDto(
            updatedTables.Select(ToTableDto).ToArray(),
            updatedAreas.Select(x => new AreaDto(x.Id, x.Name, repository.Query<Branch>().Where(b => b.Id == x.BranchId).Select(b => b.Name).First())).ToArray(),
            updatedObjects.Select(x => new FloorObjectDto(x.Id, x.Name, x.Kind, x.AreaId, x.X, x.Y, x.Width, x.Height)).ToArray());
    }

    public async Task<FloorPlanDto> GetFloorPlanAsync(Guid tenantId, int branchId, CancellationToken cancellationToken)
    {
        var branch = await repository.Query<Branch>().SingleOrDefaultAsync(
            x => x.TenantId == tenantId && x.Id == branchId, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Branch was not found.");
        var areas = await repository.Query<Area>().Where(x => x.TenantId == tenantId && x.BranchId == branchId).ToListAsync(cancellationToken);
        var tables = await repository.Query<DiningTable>().Where(x => x.TenantId == tenantId && x.BranchId == branchId).ToListAsync(cancellationToken);
        var objects = await repository.Query<FloorObject>().Where(x => x.TenantId == tenantId && x.BranchId == branchId).ToListAsync(cancellationToken);
        return new FloorPlanDto(
            tables.Select(ToTableDto).ToArray(),
            areas.Select(x => new AreaDto(x.Id, x.Name, branch.Name)).ToArray(),
            objects.Select(x => new FloorObjectDto(x.Id, x.Name, x.Kind, x.AreaId, x.X, x.Y, x.Width, x.Height)).ToArray());
    }

    public async Task<TableDto> SetTableStatusAsync(Guid tenantId, long tableId, string status, CancellationToken cancellationToken)
    {
        if (!new[] { "Available", "Occupied", "Reserved", "Disabled" }.Contains(status, StringComparer.Ordinal))
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Table status is not supported.");
        }
        var table = await FindTableAsync(tenantId, tableId, cancellationToken);
        table.Status = status;
        if (status != "Occupied")
        {
            table.SessionAt = null;
            table.SessionGuests = null;
        }
        await repository.SaveChangesAsync(cancellationToken);
        return ToTableDto(table);
    }

    public async Task<TableDto> StartSessionAsync(Guid tenantId, long tableId, int guests, CancellationToken cancellationToken)
    {
        var table = await FindTableAsync(tenantId, tableId, cancellationToken);
        if (table.Status == "Disabled" || table.SessionAt.HasValue || guests > table.Seats)
        {
            throw new ApiException(StatusCodes.Status409Conflict, "This table cannot start the requested session.");
        }
        table.Status = "Occupied";
        table.SessionAt = DateTimeOffset.UtcNow;
        table.SessionGuests = guests;
        await repository.SaveChangesAsync(cancellationToken);
        return ToTableDto(table);
    }

    public async Task<TableDto> EndSessionAsync(Guid tenantId, long tableId, CancellationToken cancellationToken)
    {
        var table = await FindTableAsync(tenantId, tableId, cancellationToken);
        table.Status = "Available";
        table.SessionAt = null;
        table.SessionGuests = null;
        await repository.SaveChangesAsync(cancellationToken);
        return ToTableDto(table);
    }

    public async Task<TableDto> RegenerateQrAsync(Guid tenantId, long tableId, CancellationToken cancellationToken)
    {
        var table = await FindTableAsync(tenantId, tableId, cancellationToken);
        table.Token = $"mise-{Guid.NewGuid():N}";
        await repository.SaveChangesAsync(cancellationToken);
        return ToTableDto(table);
    }

    public async Task<GuestMenuDto> GetGuestMenuAsync(string token, CancellationToken cancellationToken)
    {
        var table = await repository.Query<DiningTable>().SingleOrDefaultAsync(x => x.Token == token, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "QR code was not found.");
        var area = await repository.Query<Area>().SingleAsync(x => x.Id == table.AreaId, cancellationToken);
        var branch = await repository.Query<Branch>().SingleAsync(x => x.Id == table.BranchId, cancellationToken);
        var tenant = await repository.Query<Tenant>().SingleAsync(x => x.Id == table.TenantId, cancellationToken);
        var products = await repository.Query<Product>()
            .Where(x => x.TenantId == table.TenantId && x.Available).OrderBy(x => x.Category).ThenBy(x => x.Name)
            .Select(x => new ProductDto(x.Id, x.Name, x.Category, x.Price, x.Image, x.Available, x.Description, x.ModifierGroup))
            .ToListAsync(cancellationToken);
        var groups = await repository.Query<ModifierGroup>().Where(x => x.TenantId == table.TenantId)
            .ToDictionaryAsync(x => x.Name, x => (IReadOnlyList<string>)x.Options, cancellationToken);
        var requests = await repository.Query<ServiceRequestEntity>().Include(x => x.Events)
            .Where(x => x.TenantId == table.TenantId && x.TableId == table.Id)
            .OrderByDescending(x => x.CreatedAt).Take(20).ToListAsync(cancellationToken);
        return new GuestMenuDto(tenant.Name, table.Id, table.Name, area.Name, branch.Name, products, groups,
            requests.Select(ToServiceRequestDto).ToArray());
    }

    public async Task<IReadOnlyList<ServiceRequestDto>> GetGuestRequestsAsync(
        string token, CancellationToken cancellationToken)
    {
        var table = await repository.Query<DiningTable>().SingleOrDefaultAsync(x => x.Token == token, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "QR code was not found.");
        var requests = await repository.Query<ServiceRequestEntity>().Include(x => x.Events)
            .Where(x => x.TenantId == table.TenantId && x.TableId == table.Id)
            .OrderByDescending(x => x.CreatedAt).Take(20).ToListAsync(cancellationToken);
        return requests.Select(ToServiceRequestDto).ToArray();
    }

    public async Task<PageResponse<ServiceRequestDto>> GetServiceRequestsAsync(
        Guid tenantId, int? branchId, string? areaId, long? tableId, string? status, string? type,
        int page, int pageSize, CancellationToken cancellationToken)
    {
        var tableQuery = repository.Query<DiningTable>().Where(x => x.TenantId == tenantId);
        if (branchId.HasValue) tableQuery = tableQuery.Where(x => x.BranchId == branchId.Value);
        if (!string.IsNullOrWhiteSpace(areaId)) tableQuery = tableQuery.Where(x => x.AreaId == areaId);
        if (tableId.HasValue) tableQuery = tableQuery.Where(x => x.Id == tableId.Value);
        var tableIds = await tableQuery.Select(x => x.Id).ToListAsync(cancellationToken);
        var query = repository.Query<ServiceRequestEntity>().Include(x => x.Events)
            .Where(x => x.TenantId == tenantId && tableIds.Contains(x.TableId));
        if (!string.IsNullOrWhiteSpace(status) && status != "All")
        {
            if (status == "Pending") query = query.Where(x => x.Status != "COMPLETED" && x.Status != "CANCELLED");
            else query = query.Where(x => x.Status == status);
        }
        if (!string.IsNullOrWhiteSpace(type) && type != "All") query = query.Where(x => x.Type == type);
        return await ToPageAsync(query.OrderByDescending(x => x.Status == "NEW").ThenByDescending(x => x.CreatedAt),
            ToServiceRequestDto, page, pageSize, cancellationToken);
    }

    public async Task<ServiceRequestDto> CreateServiceRequestAsync(
        string token, CreateServiceRequest request, CancellationToken cancellationToken)
    {
        var table = await repository.Query<DiningTable>().SingleOrDefaultAsync(x => x.Token == token, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "QR code was not found.");
        var now = DateTimeOffset.UtcNow;
        var existing = await repository.Query<ServiceRequestEntity>().Include(x => x.Events)
            .Where(x => x.TenantId == table.TenantId && x.TableId == table.Id && x.Type == request.Type)
            .OrderByDescending(x => x.CreatedAt).FirstOrDefaultAsync(cancellationToken);
        if (existing is not null &&
            (existing.Status is not "COMPLETED" and not "CANCELLED" || now - existing.CreatedAt < TimeSpan.FromSeconds(45)))
        {
            return ToServiceRequestDto(existing);
        }
        var entity = new ServiceRequestEntity
        {
            Id = $"SR-{Guid.NewGuid():N}"[..11].ToUpperInvariant(),
            TenantId = table.TenantId,
            TableId = table.Id,
            Type = request.Type,
            Note = request.Note?.Trim() ?? "",
            Status = "NEW",
            CreatedAt = now,
            Events = [new ServiceRequestEvent { Status = "NEW", At = now }]
        };
        repository.Add(entity);
        await repository.SaveChangesAsync(cancellationToken);
        return ToServiceRequestDto(entity);
    }

    public async Task<ServiceRequestDto> UpdateServiceRequestAsync(
        Guid tenantId, string id, UpdateServiceRequest request, bool guest, long? guestTableId, CancellationToken cancellationToken)
    {
        var entity = await repository.Query<ServiceRequestEntity>().Include(x => x.Events)
            .SingleOrDefaultAsync(x => x.TenantId == tenantId && x.Id == id, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Service request was not found.");
        if (entity.Status is "COMPLETED" or "CANCELLED")
        {
            throw new ApiException(StatusCodes.Status409Conflict, "This service request is already closed.");
        }
        if (guest && (entity.TableId != guestTableId || entity.Status != "NEW" || request.Status != "CANCELLED"))
        {
            throw new ApiException(StatusCodes.Status403Forbidden, "Guests may cancel only their own new requests.");
        }
        var status = request.Status;
        if (status is null && request.Assignee is not null && entity.Status == "NEW")
        {
            status = "ACCEPTED";
        }
        if (status is not null && !CanTransitionRequest(entity.Status, status))
        {
            throw new ApiException(StatusCodes.Status409Conflict, $"Cannot change a request from {entity.Status} to {status}.");
        }
        if (status is not null && status != entity.Status)
        {
            entity.Status = status;
            entity.Events.Add(new ServiceRequestEvent { Status = status, At = DateTimeOffset.UtcNow });
        }
        if (request.Assignee is not null)
        {
            entity.Assignee = request.Assignee.Trim();
        }
        await repository.SaveChangesAsync(cancellationToken);
        return ToServiceRequestDto(entity);
    }

    public async Task<ServiceRequestDto> CancelGuestServiceRequestAsync(
        string token, string id, CancellationToken cancellationToken)
    {
        var table = await repository.Query<DiningTable>().SingleOrDefaultAsync(x => x.Token == token, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "QR code was not found.");
        return await UpdateServiceRequestAsync(
            table.TenantId, id, new UpdateServiceRequest("CANCELLED", null), true, table.Id, cancellationToken);
    }

    public async Task<IReadOnlyList<ModuleDto>> GetAllModulesAsync(Guid tenantId, CancellationToken cancellationToken)
    {
        var modules = await GetModulesAsync(tenantId, cancellationToken);
        return modules.Values.ToArray();
    }

    public async Task<ModuleDto> SaveModuleRecordAsync(
        Guid tenantId, string type, string? id, ModuleRecordRequest request, CancellationToken cancellationToken)
    {
        if (!ModuleInfo.TryGetValue(type, out var info) || type is "activity" or "audit")
        {
            throw new ApiException(StatusCodes.Status404NotFound, "This module does not support editing.");
        }
        if (type == "staff")
        {
            return await SaveStaffRecordAsync(tenantId, id, request, cancellationToken);
        }
        if (type == "tenants")
        {
            return await SaveTenantRecordAsync(id, request, cancellationToken);
        }
        if (type == "users")
        {
            return await SavePlatformUserRecordAsync(id, request, cancellationToken);
        }
        if (type == "plans")
        {
            return await SavePlanRecordAsync(id, request, cancellationToken);
        }
        if (type == "subscriptions")
        {
            return await SaveSubscriptionRecordAsync(id, request, cancellationToken);
        }
        if (type == "branches")
        {
            int? branchId = id is null ? null : int.TryParse(id, out var parsedBranchId)
                ? parsedBranchId
                : throw new ApiException(StatusCodes.Status400BadRequest, "Branch ID is invalid.");
            var branch = branchId.HasValue
                ? await repository.Query<Branch>().SingleOrDefaultAsync(
                    x => x.TenantId == tenantId && x.Id == branchId.Value, cancellationToken)
                    ?? throw new ApiException(StatusCodes.Status404NotFound, "Branch was not found.")
                : new Branch { TenantId = tenantId };
            var branchOldName = branch.Name;
            branch.Name = request.Name.Trim();
            branch.Address = request.Detail?.Trim() ?? "";
            branch.Status = request.Status.Trim();
            var assignedUsers = await repository.Query<AppUser>()
                .Where(x => x.TenantId == tenantId && x.BranchName == branchOldName).ToListAsync(cancellationToken);
            assignedUsers.ForEach(x => x.BranchName = branch.Name);
            if (!branchId.HasValue) repository.Add(branch);
            await repository.SaveChangesAsync(cancellationToken);
            return (await GetModulesAsync(tenantId, cancellationToken))[type];
        }
        long? recordId = id is null ? null : long.TryParse(id, out var parsedRecordId)
            ? parsedRecordId
            : throw new ApiException(StatusCodes.Status400BadRequest, "Record ID is invalid.");
        var entity = recordId.HasValue
            ? await repository.Query<AdminRecord>().SingleOrDefaultAsync(
                x => x.Id == recordId.Value && x.Type == type && (x.TenantId == tenantId || x.TenantId == null), cancellationToken)
                ?? throw new ApiException(StatusCodes.Status404NotFound, "Record was not found.")
            : new AdminRecord { Type = type, TenantId = type is "tenants" or "users" or "plans" or "subscriptions" ? null : tenantId };
        entity.Name = request.Name.Trim();
        entity.Detail = request.Detail?.Trim() ?? "";
        entity.Extra = request.Extra?.Trim() ?? "";
        entity.Status = request.Status.Trim();
        if (!recordId.HasValue)
        {
            repository.Add(entity);
        }
        await repository.SaveChangesAsync(cancellationToken);
        var modules = await GetModulesAsync(tenantId, cancellationToken);
        return modules[type];
    }

    private async Task<ModuleDto> SaveTenantRecordAsync(
        string? id, ModuleRecordRequest request, CancellationToken cancellationToken)
    {
        var name = request.Name.Trim();
        var location = request.Detail?.Trim() ?? "";
        var planName = request.Extra?.Trim() ?? "";
        if (name.Length == 0 || location.Length == 0 ||
            request.Status is not "Active" and not "Inactive")
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "A tenant needs a name, location and valid status.");
        }
        var plan = await repository.Query<Plan>().SingleOrDefaultAsync(
            x => x.Name == planName && x.Status == "Active", cancellationToken)
            ?? throw new ApiException(StatusCodes.Status400BadRequest, "Choose an active subscription plan.");
        var tenantId = id is null ? (Guid?)null : Guid.TryParse(id, out var parsedTenantId)
            ? parsedTenantId
            : throw new ApiException(StatusCodes.Status400BadRequest, "Tenant ID is invalid.");
        var tenant = tenantId.HasValue
            ? await repository.Query<Tenant>().SingleOrDefaultAsync(
                x => x.Id == tenantId.Value, cancellationToken)
                ?? throw new ApiException(StatusCodes.Status404NotFound, "Tenant was not found.")
            : new Tenant { Id = Guid.NewGuid() };
        if (await repository.Query<Tenant>().AnyAsync(
            x => x.Name == name && (!tenantId.HasValue || x.Id != tenantId.Value), cancellationToken))
        {
            throw new ApiException(StatusCodes.Status409Conflict, "A tenant with this name already exists.");
        }

        tenant.Name = name;
        tenant.Location = location;
        tenant.Status = request.Status;
        var subscription = await repository.Query<Subscription>().SingleOrDefaultAsync(
            x => x.TenantId == tenant.Id, cancellationToken);
        if (subscription is null)
        {
            subscription = new Subscription
            {
                TenantId = tenant.Id,
                Plan = plan,
                Status = "Active",
                RenewalPeriod = "Monthly",
                RenewalAt = DateTimeOffset.UtcNow.AddDays(30)
            };
            repository.Add(subscription);
        }
        else
        {
            subscription.PlanId = plan.Id;
            subscription.Plan = plan;
        }
        if (!tenantId.HasValue)
        {
            repository.Add(tenant);
            repository.Add(new Branch { TenantId = tenant.Id, Name = "Main branch", Address = location });
            repository.Add(new WorkspaceSetting { TenantId = tenant.Id, Contact = "" });
        }
        await repository.SaveChangesAsync(cancellationToken);
        return (await GetModulesAsync(Guid.Empty, cancellationToken))["tenants"];
    }

    private async Task<ModuleDto> SavePlatformUserRecordAsync(
        string? id, ModuleRecordRequest request, CancellationToken cancellationToken)
    {
        var email = request.Email?.Trim().ToLowerInvariant();
        var name = request.Name.Trim();
        var tenantName = request.Detail?.Trim() ?? "";
        var role = request.Extra?.Trim() ?? "";
        Guid? userId = id is null ? null : Guid.TryParse(id, out var parsedUserId)
            ? parsedUserId
            : throw new ApiException(StatusCodes.Status400BadRequest, "User ID is invalid.");
        if (string.IsNullOrWhiteSpace(email) || name.Length == 0)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "A user needs a name and email address.");
        }
        if (role is not "Owner" and not "Manager" and not "Chef" and not "Server" and not "PlatformAdmin")
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Choose a supported account role.");
        }
        if (request.Status is not "Active" and not "Inactive")
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "User status must be Active or Inactive.");
        }
        var tenant = await repository.Query<Tenant>().SingleOrDefaultAsync(
            x => role == "PlatformAdmin" && tenantName == "Platform"
                ? x.Status == "System"
                : x.Name == tenantName && x.Status != "System", cancellationToken)
            ?? throw new ApiException(StatusCodes.Status400BadRequest, "Choose an existing tenant.");
        if (await repository.Query<AppUser>().AnyAsync(
            x => x.Email == email && (!userId.HasValue || x.Id != userId.Value), cancellationToken))
        {
            throw new ApiException(StatusCodes.Status409Conflict, "An account with this email already exists.");
        }

        AppUser user;
        if (id is null)
        {
            if (string.IsNullOrWhiteSpace(request.Password))
            {
                throw new ApiException(StatusCodes.Status400BadRequest, "An initial password of at least 8 characters is required.");
            }
            user = new AppUser
            {
                Id = Guid.NewGuid(),
                TenantId = tenant.Id,
                Tenant = tenant,
                Email = email,
                DisplayName = name,
                Role = role,
                BranchName = "All branches",
                IsActive = request.Status == "Active"
            };
            user.PasswordHash = passwordHasher.HashPassword(user, request.Password);
            repository.Add(user);
        }
        else
        {
            user = await repository.Query<AppUser>().SingleOrDefaultAsync(
                x => x.Id == userId!.Value, cancellationToken)
                ?? throw new ApiException(StatusCodes.Status404NotFound, "User was not found.");
            if (user.Role == "Owner" && user.IsActive &&
                (user.TenantId != tenant.Id || role != "Owner" || request.Status != "Active") &&
                await repository.Query<AppUser>().CountAsync(
                    x => x.TenantId == user.TenantId && x.Role == "Owner" && x.IsActive, cancellationToken) <= 1)
            {
                throw new ApiException(StatusCodes.Status409Conflict, "The tenant must keep at least one active owner.");
            }
            user.TenantId = tenant.Id;
            user.Tenant = tenant;
            user.Email = email;
            if (!string.IsNullOrWhiteSpace(request.Password))
            {
                user.PasswordHash = passwordHasher.HashPassword(user, request.Password);
            }
            if (!await repository.Query<Branch>().AnyAsync(
                x => x.TenantId == tenant.Id && x.Name == user.BranchName, cancellationToken))
            {
                user.BranchName = "All branches";
            }
        }
        user.DisplayName = name;
        user.Role = role;
        user.IsActive = request.Status == "Active";
        await repository.SaveChangesAsync(cancellationToken);
        return (await GetModulesAsync(Guid.Empty, cancellationToken))["users"];
    }

    private async Task<ModuleDto> SavePlanRecordAsync(
        string? id, ModuleRecordRequest request, CancellationToken cancellationToken)
    {
        var planId = id is null ? (int?)null : int.TryParse(id, out var parsedPlanId)
            ? parsedPlanId
            : throw new ApiException(StatusCodes.Status400BadRequest, "Plan ID is invalid.");
        var plan = planId.HasValue
            ? await repository.Query<Plan>().SingleOrDefaultAsync(
                x => x.Id == planId.Value, cancellationToken)
                ?? throw new ApiException(StatusCodes.Status404NotFound, "Plan was not found.")
            : new Plan();
        if (request.Status is not "Active" and not "Inactive")
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Plan status must be Active or Inactive.");
        }
        if (await repository.Query<Plan>().AnyAsync(
            x => x.Name == request.Name.Trim() && (!planId.HasValue || x.Id != planId.Value), cancellationToken))
        {
            throw new ApiException(StatusCodes.Status409Conflict, "A plan with this name already exists.");
        }
        var priceDigits = new string((request.Detail ?? "").Where(char.IsDigit).ToArray());
        var limits = System.Text.RegularExpressions.Regex.Matches(request.Extra ?? "", @"\d+")
            .Select(x => int.Parse(x.Value, CultureInfo.InvariantCulture)).ToArray();
        if (priceDigits.Length == 0 || limits.Length < 2 || limits[0] <= 0 || limits[1] <= 0)
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Enter a price, branch limit and table limit.");
        }
        plan.Name = request.Name.Trim();
        plan.MonthlyPrice = decimal.Parse(priceDigits, CultureInfo.InvariantCulture);
        plan.BranchLimit = limits[0];
        plan.TableLimit = limits[1];
        plan.Status = request.Status;
        if (!planId.HasValue)
        {
            repository.Add(plan);
        }
        await repository.SaveChangesAsync(cancellationToken);
        return (await GetModulesAsync(Guid.Empty, cancellationToken))["plans"];
    }

    private async Task<ModuleDto> SaveSubscriptionRecordAsync(
        string? id, ModuleRecordRequest request, CancellationToken cancellationToken)
    {
        var tenant = id is null
            ? await repository.Query<Tenant>().SingleOrDefaultAsync(x => x.Name == request.Name.Trim(), cancellationToken)
            : Guid.TryParse(id, out var tenantId)
                ? await repository.Query<Tenant>().SingleOrDefaultAsync(x => x.Id == tenantId, cancellationToken)
                : throw new ApiException(StatusCodes.Status400BadRequest, "Tenant ID is invalid.");
        if (tenant is null)
        {
            throw new ApiException(StatusCodes.Status404NotFound, "Tenant was not found.");
        }
        var planName = request.Detail?.Trim() ?? "";
        var plan = await repository.Query<Plan>().SingleOrDefaultAsync(
            x => x.Name == planName, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status400BadRequest, "Choose an existing subscription plan.");
        if (request.Status is not "Active" and not "Inactive" || string.IsNullOrWhiteSpace(request.Extra))
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Subscription status and renewal period are required.");
        }
        var subscription = await repository.Query<Subscription>().SingleOrDefaultAsync(
            x => x.TenantId == tenant.Id, cancellationToken);
        if (subscription is null)
        {
            subscription = new Subscription { TenantId = tenant.Id, RenewalAt = DateTimeOffset.UtcNow.AddDays(30) };
            repository.Add(subscription);
        }
        subscription.PlanId = plan.Id;
        subscription.Plan = plan;
        subscription.RenewalPeriod = request.Extra.Trim();
        subscription.Status = request.Status;
        await repository.SaveChangesAsync(cancellationToken);
        return (await GetModulesAsync(Guid.Empty, cancellationToken))["subscriptions"];
    }

    private async Task<ModuleDto> SaveStaffRecordAsync(
        Guid tenantId, string? id, ModuleRecordRequest request, CancellationToken cancellationToken)
    {
        var name = request.Name.Trim();
        var email = request.Email?.Trim().ToLowerInvariant();
        var role = request.Detail?.Trim() ?? "";
        var branchName = request.Extra?.Trim() ?? "";
        if (!StaffRoles.Contains(role, StringComparer.Ordinal))
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Choose a supported staff role.");
        }
        if (request.Status is not "Active" and not "Inactive")
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Staff status must be Active or Inactive.");
        }
        if (branchName.Length == 0 || (branchName != "All branches" &&
            !await repository.Query<Branch>().AnyAsync(
                x => x.TenantId == tenantId && x.Name == branchName, cancellationToken)))
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Choose an existing branch or All branches.");
        }
        if (string.IsNullOrWhiteSpace(email))
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "A staff email address is required.");
        }

        AppUser user;
        if (id is null)
        {
            if (string.IsNullOrWhiteSpace(request.Password))
            {
                throw new ApiException(StatusCodes.Status400BadRequest, "An initial password of at least 8 characters is required.");
            }
            if (await repository.Query<AppUser>().AnyAsync(x => x.Email == email, cancellationToken))
            {
                throw new ApiException(StatusCodes.Status409Conflict, "An account with this email already exists.");
            }
            user = new AppUser
            {
                Id = Guid.NewGuid(),
                TenantId = tenantId,
                Email = email,
                DisplayName = name,
                Role = role,
                BranchName = branchName,
                IsActive = request.Status == "Active"
            };
            user.PasswordHash = passwordHasher.HashPassword(user, request.Password);
            repository.Add(user);
        }
        else
        {
            if (!Guid.TryParse(id, out var userId))
            {
                throw new ApiException(StatusCodes.Status400BadRequest, "Staff ID is invalid.");
            }
            user = await repository.Query<AppUser>().SingleOrDefaultAsync(
                x => x.TenantId == tenantId && x.Id == userId, cancellationToken)
                ?? throw new ApiException(StatusCodes.Status404NotFound, "Staff account was not found.");
            if (await repository.Query<AppUser>().AnyAsync(
                x => x.Id != userId && x.Email == email, cancellationToken))
            {
                throw new ApiException(StatusCodes.Status409Conflict, "An account with this email already exists.");
            }
            if (user.Role == "Owner" && user.IsActive &&
                (role != "Owner" || request.Status != "Active") &&
                await repository.Query<AppUser>().CountAsync(
                    x => x.TenantId == tenantId && x.Role == "Owner" && x.IsActive, cancellationToken) <= 1)
            {
                throw new ApiException(StatusCodes.Status409Conflict, "The workspace must keep at least one active owner.");
            }
            user.Email = email;
            if (!string.IsNullOrWhiteSpace(request.Password))
            {
                user.PasswordHash = passwordHasher.HashPassword(user, request.Password);
            }
        }

        user.DisplayName = name;
        user.Role = role;
        user.BranchName = branchName;
        user.IsActive = request.Status == "Active";
        await repository.SaveChangesAsync(cancellationToken);
        return (await GetModulesAsync(tenantId, cancellationToken))["staff"];
    }

    public async Task<ModuleDto> DeleteModuleRecordAsync(
        Guid tenantId, string type, string id, CancellationToken cancellationToken)
    {
        if (!ModuleInfo.ContainsKey(type) || type is "activity" or "audit" or "branches" or "staff")
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "This module record cannot be deleted.");
        }
        if (!long.TryParse(id, out var recordId))
        {
            throw new ApiException(StatusCodes.Status400BadRequest, "Record ID is invalid.");
        }
        var entity = await repository.Query<AdminRecord>().SingleOrDefaultAsync(
            x => x.Id == recordId && x.Type == type && x.TenantId == tenantId, cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Record was not found.");
        repository.Remove(entity);
        await repository.SaveChangesAsync(cancellationToken);
        return (await GetModulesAsync(tenantId, cancellationToken))[type];
    }

    public async Task<IReadOnlyList<PlanDto>> GetPlansAsync(CancellationToken cancellationToken)
    {
        return await repository.Query<Plan>().Where(x => x.Status == "Active").OrderBy(x => x.MonthlyPrice)
            .Select(x => new PlanDto(x.Name, x.MonthlyPrice, x.BranchLimit, x.TableLimit)).ToListAsync(cancellationToken);
    }

    public async Task<WorkspaceSettingsDto> ChangeSubscriptionAsync(
        Guid tenantId, string planName, CancellationToken cancellationToken)
    {
        var plan = await repository.Query<Plan>().SingleOrDefaultAsync(
            x => x.Name == planName && x.Status == "Active", cancellationToken)
            ?? throw new ApiException(StatusCodes.Status404NotFound, "Subscription plan was not found.");
        var subscription = await repository.Query<Subscription>().SingleOrDefaultAsync(x => x.TenantId == tenantId, cancellationToken);
        if (subscription is null)
        {
            subscription = new Subscription { TenantId = tenantId, RenewalAt = DateTimeOffset.UtcNow.AddDays(30) };
            repository.Add(subscription);
        }
        subscription.PlanId = plan.Id;
        subscription.Status = "Active";
        subscription.RenewalPeriod = "Monthly";
        var tenant = await repository.Query<Tenant>().SingleAsync(x => x.Id == tenantId, cancellationToken);
        var subscriptionRecord = await repository.Query<AdminRecord>().FirstOrDefaultAsync(
            x => x.Type == "subscriptions" && x.Name == tenant.Name, cancellationToken);
        if (subscriptionRecord is not null)
        {
            subscriptionRecord.Detail = plan.Name;
        }
        var tenantRecord = await repository.Query<AdminRecord>().FirstOrDefaultAsync(
            x => x.Type == "tenants" && x.Name == tenant.Name, cancellationToken);
        if (tenantRecord is not null)
        {
            tenantRecord.Extra = plan.Name;
        }
        await repository.SaveChangesAsync(cancellationToken);
        return await GetSettingsAsync(tenantId, cancellationToken);
    }

    public async Task<IReadOnlyList<BranchDto>> GetBranchesAsync(Guid tenantId, CancellationToken cancellationToken)
    {
        return await repository.Query<Branch>().Where(x => x.TenantId == tenantId).OrderBy(x => x.Name)
            .Select(x => new BranchDto(x.Id, x.Name, x.Address, x.Status)).ToListAsync(cancellationToken);
    }

    public async Task<ModuleDto> GetModuleAsync(Guid tenantId, string type, CancellationToken cancellationToken)
    {
        var modules = await GetModulesAsync(tenantId, cancellationToken);
        return modules.TryGetValue(type, out var module)
            ? module
            : throw new ApiException(StatusCodes.Status404NotFound, "Module was not found.");
    }

    public async Task<DashboardSummaryDto> GetDashboardSummaryAsync(
        Guid tenantId, int? branchId, DateTimeOffset from, DateTimeOffset to, CancellationToken cancellationToken)
    {
        var orders = await repository.Query<DiningOrder>().Include(x => x.Items)
            .Where(x => x.TenantId == tenantId && x.CreatedAt >= from && x.CreatedAt < to &&
                (!branchId.HasValue || x.BranchId == branchId.Value))
            .ToListAsync(cancellationToken);
        var validOrders = orders.Where(x => x.Status != "Cancelled").ToArray();
        var statuses = OrderStatuses.ToDictionary(x => x, x => orders.Count(o => o.Status == x));
        var tables = await repository.Query<DiningTable>().Where(x => x.TenantId == tenantId &&
            (!branchId.HasValue || x.BranchId == branchId.Value)).ToListAsync(cancellationToken);
        var revenue = validOrders.Sum(x => x.Items.Sum(i => i.UnitPrice * i.Quantity));
        return new DashboardSummaryDto(
            revenue,
            orders.Count,
            validOrders.Length == 0 ? 0 : decimal.Round(revenue / validOrders.Length, 0),
            tables.Count(x => x.Status == "Occupied"),
            statuses);
    }

    public async Task<WorkspaceSettingsDto> GetSettingsAsync(Guid tenantId, CancellationToken cancellationToken)
    {
        var tenant = await repository.Query<Tenant>().SingleAsync(x => x.Id == tenantId, cancellationToken);
        var setting = await repository.Query<WorkspaceSetting>().SingleOrDefaultAsync(x => x.TenantId == tenantId, cancellationToken)
            ?? new WorkspaceSetting { TenantId = tenantId };
        var subscription = await repository.Query<Subscription>().Include(x => x.Plan)
            .SingleOrDefaultAsync(x => x.TenantId == tenantId, cancellationToken);
        return new WorkspaceSettingsDto(
            tenant.Name,
            setting.Contact,
            setting.Hours,
            setting.Branding,
            setting.EmailNotifications,
            subscription?.Plan.Name ?? "Starter");
    }

    public async Task<WorkspaceSettingsDto> SaveSettingsAsync(
        Guid tenantId, WorkspaceSettingsRequest request, CancellationToken cancellationToken)
    {
        var tenant = await repository.Query<Tenant>().SingleAsync(x => x.Id == tenantId, cancellationToken);
        var setting = await repository.Query<WorkspaceSetting>().SingleOrDefaultAsync(x => x.TenantId == tenantId, cancellationToken);
        if (setting is null)
        {
            setting = new WorkspaceSetting { TenantId = tenantId };
            repository.Add(setting);
        }
        tenant.Name = request.Profile.Trim();
        setting.Contact = request.Contact.Trim();
        setting.Hours = request.Hours?.Trim() ?? "";
        setting.Branding = request.Branding;
        setting.EmailNotifications = request.Email;
        await repository.SaveChangesAsync(cancellationToken);
        return await GetSettingsAsync(tenantId, cancellationToken);
    }

    public async Task<PlatformSettingsDto> GetPlatformSettingsAsync(CancellationToken cancellationToken)
    {
        var settings = await repository.Query<AdminRecord>().SingleOrDefaultAsync(
            x => x.TenantId == null && x.Type == "platform-settings", cancellationToken);
        return settings is null
            ? new PlatformSettingsDto("support@mise.demo", true)
            : new PlatformSettingsDto(settings.Detail, settings.Extra == "true");
    }

    public async Task<PlatformSettingsDto> SavePlatformSettingsAsync(
        PlatformSettingsRequest request, CancellationToken cancellationToken)
    {
        var settings = await repository.Query<AdminRecord>().SingleOrDefaultAsync(
            x => x.TenantId == null && x.Type == "platform-settings", cancellationToken);
        if (settings is null)
        {
            settings = new AdminRecord
            {
                Type = "platform-settings",
                Name = "Global",
                Status = "Active"
            };
            repository.Add(settings);
        }
        settings.Detail = request.Contact.Trim();
        settings.Extra = request.Email ? "true" : "false";
        await repository.SaveChangesAsync(cancellationToken);
        return new PlatformSettingsDto(settings.Detail, request.Email);
    }

    private async Task<IReadOnlyDictionary<string, ModuleDto>> GetModulesAsync(Guid tenantId, CancellationToken cancellationToken)
    {
        var records = await repository.Query<AdminRecord>().Where(x => x.TenantId == tenantId || x.TenantId == null).ToListAsync(cancellationToken);
        var result = new Dictionary<string, ModuleDto>();
        var tenants = await repository.Query<Tenant>().Where(x => x.Status != "System")
            .OrderBy(x => x.Name).ToListAsync(cancellationToken);
        var tenantNames = tenants.ToDictionary(x => x.Id, x => x.Name);
        var subscriptions = await repository.Query<Subscription>().Include(x => x.Plan).ToListAsync(cancellationToken);
        foreach (var (type, info) in ModuleInfo)
        {
            var rows = records.Where(x => x.Type == type)
                .Select(x => new ModuleRowDto(x.Id.ToString(), x.Name, x.Detail, x.Extra, x.Status)).ToList();
            if (type == "tenants")
            {
                rows = tenants.Select(x =>
                {
                    var subscription = subscriptions.FirstOrDefault(s => s.TenantId == x.Id);
                    return new ModuleRowDto(
                        x.Id.ToString(), x.Name, x.Location, subscription?.Plan.Name ?? "", x.Status);
                }).ToList();
            }
            if (type == "users")
            {
                var users = await repository.Query<AppUser>().Include(x => x.Tenant)
                    .OrderBy(x => x.DisplayName).ToListAsync(cancellationToken);
                rows = users.Select(x => new ModuleRowDto(
                    x.Id.ToString(), x.DisplayName,
                    x.Tenant.Status == "System" ? "Platform" : x.Tenant.Name, x.Role,
                    x.IsActive ? "Active" : "Inactive", x.Email)).ToList();
            }
            if (type == "branches")
            {
                var branches = await repository.Query<Branch>().Where(x => x.TenantId == tenantId).ToListAsync(cancellationToken);
                var tenantUsers = await repository.Query<AppUser>().Where(x => x.TenantId == tenantId).ToListAsync(cancellationToken);
                rows = branches.Select(x => new ModuleRowDto(
                    x.Id.ToString(), x.Name, x.Address,
                    $"{tenantUsers.Count(u => u.Role != "PlatformAdmin" && u.IsActive && (u.BranchName == x.Name || u.BranchName == "All branches"))} staff", x.Status)).ToList();
            }
            if (type == "staff")
            {
                rows = await repository.Query<AppUser>().Where(x => x.TenantId == tenantId && x.Role != "PlatformAdmin")
                    .OrderBy(x => x.DisplayName)
                    .Select(x => new ModuleRowDto(
                        x.Id.ToString(), x.DisplayName, x.Role, x.BranchName,
                        x.IsActive ? "Active" : "Inactive", x.Email))
                    .ToListAsync(cancellationToken);
            }
            if (type == "plans")
            {
                var plans = await repository.Query<Plan>().OrderBy(x => x.MonthlyPrice)
                    .ToListAsync(cancellationToken);
                var culture = CultureInfo.GetCultureInfo("vi-VN");
                rows = plans.Select(x => new ModuleRowDto(
                        x.Id.ToString(),
                        x.Name,
                        "₫" + x.MonthlyPrice.ToString("N0", culture) + " / month",
                        $"{x.BranchLimit} branch · {x.TableLimit} tables",
                        x.Status))
                    .ToList();
            }
            if (type == "subscriptions")
            {
                rows = subscriptions.Select(x => new ModuleRowDto(
                    x.TenantId.ToString(),
                    tenantNames.GetValueOrDefault(x.TenantId, "Unknown tenant"),
                    x.Plan.Name,
                    x.RenewalPeriod,
                    x.Status)).ToList();
            }
            result[type] = new ModuleDto(info.Title, info.Description, info.Columns, rows);
        }
        return result;
    }

    private static ProductDto ToProductDto(Product product) =>
        new(product.Id, product.Name, product.Category, product.Price, product.Image, product.Available, product.Description, product.ModifierGroup);

    private static OrderDto ToOrderDto(DiningOrder order, IReadOnlyCollection<Branch> branches) =>
        new(
            order.Id,
            order.TableId,
            branches.FirstOrDefault(x => x.Id == order.BranchId)?.Name ?? "",
            order.CreatedAt,
            order.Status,
            order.Items.Select(x => new OrderItemDto(
                x.Id.ToString(CultureInfo.InvariantCulture),
                x.ProductId,
                x.Name,
                x.Quantity,
                x.UnitPrice,
                x.Modifier.Length == 0 ? null : x.Modifier,
                x.Note.Length == 0 ? null : x.Note)).ToArray());

    private static TableDto ToTableDto(DiningTable table) =>
        new(table.Id, table.Name, table.AreaId, table.Seats, table.Status, table.Shape, table.X, table.Y,
            table.Width, table.Height, table.Rotation, table.Token,
            table.SessionAt.HasValue && table.SessionGuests.HasValue
                ? new TableSessionDto(table.SessionAt.Value.ToUnixTimeMilliseconds(), table.SessionGuests.Value)
                : null);

    private static ServiceRequestDto ToServiceRequestDto(ServiceRequestEntity request) =>
        new(
            request.Id,
            request.TableId,
            request.Type,
            request.Note,
            request.Status,
            request.Assignee,
            request.Events.ToDictionary(x => x.Status, x => x.At.ToUnixTimeMilliseconds()));

    private async Task<DiningTable> FindTableAsync(Guid tenantId, long tableId, CancellationToken cancellationToken) =>
        await repository.Query<DiningTable>().SingleOrDefaultAsync(
            x => x.TenantId == tenantId && x.Id == tableId, cancellationToken)
        ?? throw new ApiException(StatusCodes.Status404NotFound, "Table was not found.");

    private static void ValidateFloorItems(
        IReadOnlyList<TableDto> tables, IReadOnlyList<FloorObjectDto> objects, HashSet<string> areaIds)
    {
        var boxes = new List<(string AreaId, int X, int Y, int W, int H)>();
        foreach (var table in tables)
        {
            if (!areaIds.Contains(table.AreaId) || table.Seats is < 1 or > 100 ||
                table.W < 40 || table.H < 40 || !new[] { "Available", "Occupied", "Reserved", "Disabled" }.Contains(table.Status) ||
                !new[] { "Square", "Rectangle", "Round", "Oval", "Long", "Custom" }.Contains(table.Shape))
            {
                throw new ApiException(StatusCodes.Status400BadRequest, "A table contains invalid area, size, capacity or status data.");
            }
            boxes.Add((table.AreaId, table.X, table.Y, table.W, table.H));
        }
        foreach (var obj in objects)
        {
            if (!areaIds.Contains(obj.AreaId) || string.IsNullOrWhiteSpace(obj.Kind) || obj.W < 1 || obj.H < 1)
            {
                throw new ApiException(StatusCodes.Status400BadRequest, "A floor object contains invalid area or size data.");
            }
            boxes.Add((obj.AreaId, obj.X, obj.Y, obj.W, obj.H));
        }
        for (var i = 0; i < boxes.Count; i++)
        {
            var box = boxes[i];
            if (box.X < 12 || box.Y < 12 || box.X + box.W > 748 || box.Y + box.H > 448)
            {
                throw new ApiException(StatusCodes.Status400BadRequest, "Floor items must fit inside the floor plan.");
            }
            for (var j = i + 1; j < boxes.Count; j++)
            {
                var other = boxes[j];
                if (box.AreaId == other.AreaId && box.X < other.X + other.W + 12 &&
                    box.X + box.W + 12 > other.X && box.Y < other.Y + other.H + 12 &&
                    box.Y + box.H + 12 > other.Y)
                {
                    throw new ApiException(StatusCodes.Status400BadRequest, "Floor items cannot overlap.");
                }
            }
        }
    }

    private static bool CanTransitionRequest(string current, string next) =>
        next == "CANCELLED" ||
        current == "NEW" && next == "ACCEPTED" ||
        current == "ACCEPTED" && next == "IN_PROGRESS" ||
        current == "IN_PROGRESS" && next == "COMPLETED";

    private static async Task<PageResponse<TDto>> ToPageAsync<TEntity, TDto>(
        IQueryable<TEntity> query, Func<TEntity, TDto> map, int page, int pageSize, CancellationToken cancellationToken)
        where TEntity : class
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);
        var total = await query.CountAsync(cancellationToken);
        var items = await query.Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(cancellationToken);
        return new PageResponse<TDto>(items.Select(map).ToArray(), page, pageSize, total,
            total == 0 ? 0 : (int)Math.Ceiling(total / (double)pageSize));
    }
}
