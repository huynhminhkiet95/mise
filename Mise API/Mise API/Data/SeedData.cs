using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using Mise_API.Models;

namespace Mise_API.Data;

public static class SeedData
{
    public static async Task InitializeAsync(IServiceProvider services)
    {
        var db = services.GetRequiredService<MiseDbContext>();
        if (await db.Tenants.AnyAsync())
        {
            await SeedAdditionalTenantsAsync(db);
            return;
        }

        var tenantId = Guid.Parse("a121ea75-8004-48b6-bf5d-388e286c01a1");
        var hanoiTenantId = Guid.Parse("d18a7ac8-017d-467b-a9e1-17dcb815ce59");
        var danangTenantId = Guid.Parse("0c7f7e50-584b-40b5-9417-54e0f17fe953");
        var tenant = new Tenant { Id = tenantId, Name = "The Saigon Kitchen", Location = "Ho Chi Minh City" };
        var tenants = new[]
        {
            tenant,
            new Tenant { Id = hanoiTenantId, Name = "Hanoi Social", Location = "Hanoi" },
            new Tenant { Id = danangTenantId, Name = "Cedar & Salt", Location = "Da Nang" }
        };
        var branches = new[]
        {
            new Branch { TenantId = tenantId, Name = "District 1", Address = "18 Nguyễn Huệ, Ho Chi Minh City" },
            new Branch { TenantId = tenantId, Name = "Thảo Điền", Address = "29 Xuân Thủy, Ho Chi Minh City" },
            new Branch { TenantId = hanoiTenantId, Name = "Old Quarter", Address = "Hanoi" },
            new Branch { TenantId = danangTenantId, Name = "Hai Chau", Address = "Da Nang" }
        };
        var areas = new[]
        {
            new Area { Id = "indoor", TenantId = tenantId, BranchId = 1, Name = "Indoor" },
            new Area { Id = "outdoor", TenantId = tenantId, BranchId = 1, Name = "Outdoor" },
            new Area { Id = "vip", TenantId = tenantId, BranchId = 1, Name = "VIP Room" },
            new Area { Id = "roof", TenantId = tenantId, BranchId = 2, Name = "Rooftop" },
            new Area { Id = "private", TenantId = tenantId, BranchId = 2, Name = "Private Room" }
        };
        var users = new[]
        {
            MakeUser(tenantId, "owner@mise.demo", "Minh Nguyen", "Owner", "MiseDemo123!", "All branches"),
            MakeUser(tenantId, "manager@mise.demo", "Linh Tran", "Manager", "MiseDemo123!", "District 1"),
            MakeUser(tenantId, "chef@mise.demo", "Anh Pham", "Chef", "MiseDemo123!", "District 1"),
            MakeUser(tenantId, "server@mise.demo", "Vy Le", "Server", "MiseDemo123!", "Thảo Điền"),
            MakeUser(tenantId, "admin@mise.demo", "Platform Admin", "PlatformAdmin", "MiseAdmin123!", "All branches"),
            MakeUser(hanoiTenantId, "owner@hanoisocial.demo", "Mai Nguyen", "Owner", "MiseDemo123!", "All branches"),
            MakeUser(danangTenantId, "owner@cedar.demo", "An Le", "Owner", "MiseDemo123!", "All branches")
        };
        var products = new[]
        {
            new Product { TenantId = tenantId, Name = "Phở bò đặc biệt", Category = "Main dishes", Price = 120000, Image = "pho", Available = true, Description = "Slow-simmered beef broth, rice noodles, tender beef and fresh Vietnamese herbs.", ModifierGroup = "Noodle preferences" },
            new Product { TenantId = tenantId, Name = "Cơm tấm sườn nướng", Category = "Main dishes", Price = 135000, Image = "pork", Available = true, Description = "Chargrilled pork, broken rice, fried egg, pickles and house nước chấm.", ModifierGroup = "Noodle preferences" },
            new Product { TenantId = tenantId, Name = "Gỏi cuốn tôm", Category = "Starters", Price = 89000, Image = "rolls", Available = true, Description = "Fresh rice paper rolls with shrimp, crisp greens and a rich peanut dipping sauce." },
            new Product { TenantId = tenantId, Name = "Cà phê sữa đá", Category = "Drinks", Price = 55000, Image = "coffee", Available = true, Description = "Vietnamese slow-drip coffee poured over condensed milk and ice.", ModifierGroup = "Drink preferences" }
        };
        var modifiers = new[]
        {
            new ModifierGroup { TenantId = tenantId, Name = "Noodle preferences", Options = ["House standard", "Extra herbs", "No cilantro"] },
            new ModifierGroup { TenantId = tenantId, Name = "Drink preferences", Options = ["Regular ice", "Less ice", "No ice"] }
        };
        var tablePoints = new (string Area, int X, int Y, string Shape, string Status, int Seats)[]
        {
            ("indoor",80,100,"Square","Available",2),("indoor",240,100,"Round","Reserved",4),("indoor",420,100,"Rectangle","Available",4),
            ("indoor",80,270,"Round","Occupied",2),("indoor",240,270,"Rectangle","Occupied",4),("indoor",440,270,"Oval","Occupied",4),
            ("indoor",600,100,"Square","Disabled",2),("outdoor",100,150,"Round","Available",4),("outdoor",290,150,"Rectangle","Occupied",4),
            ("vip",260,180,"Long","Reserved",8),("roof",240,140,"Rectangle","Available",4),("private",280,200,"Oval","Occupied",6)
        };
        var now = DateTimeOffset.UtcNow;
        var tables = tablePoints.Select((point, index) =>
        {
            var size = point.Shape switch
            {
                "Rectangle" or "Oval" => (W: 120, H: 80),
                "Long" => (W: 160, H: 80),
                _ => (W: 80, H: 80)
            };
            return new DiningTable
            {
                Id = index + 1,
                TenantId = tenantId,
                BranchId = index >= 10 ? 2 : 1,
                AreaId = point.Area,
                Name = $"{(index < 7 ? "A" : index < 9 ? "B" : index == 9 ? "V" : index == 10 ? "R" : "P")}{index + 1:00}",
                Seats = point.Seats,
                Status = point.Status,
                Shape = point.Shape,
                X = point.X,
                Y = point.Y,
                Width = size.W,
                Height = size.H,
                Token = $"saigon-{index + 1:00}",
                SessionAt = point.Status == "Occupied" ? now.AddMinutes(-12 - index * 4) : null,
                SessionGuests = point.Status == "Occupied" ? Math.Min(point.Seats, index % 3 + 2) : null
            };
        }).ToArray();
        var objects = new[]
        {
            new FloorObject { Id = "welcome", TenantId = tenantId, BranchId = 1, AreaId = "indoor", Name = "Entrance", Kind = "Entrance", X = 40, Y = 400, Width = 130, Height = 42 },
            new FloorObject { Id = "bar", TenantId = tenantId, BranchId = 1, AreaId = "indoor", Name = "Bar counter", Kind = "Bar counter", X = 600, Y = 260, Width = 120, Height = 70 },
            new FloorObject { Id = "plant", TenantId = tenantId, BranchId = 1, AreaId = "indoor", Name = "Planter", Kind = "Decoration", X = 650, Y = 365, Width = 60, Height = 56 },
            new FloorObject { Id = "service", TenantId = tenantId, BranchId = 1, AreaId = "indoor", Name = "Service station", Kind = "Service counter", X = 350, Y = 25, Width = 180, Height = 42 }
        };
        var plans = new[]
        {
            new Plan { Name = "Starter", MonthlyPrice = 299000, BranchLimit = 1, TableLimit = 20 },
            new Plan { Name = "Pro", MonthlyPrice = 699000, BranchLimit = 3, TableLimit = 60 },
            new Plan { Name = "Scale", MonthlyPrice = 1499000, BranchLimit = 10, TableLimit = 200 }
        };
        var settings = new[]
        {
            new WorkspaceSetting { TenantId = tenantId, Contact = "hello@saigonkitchen.example", Hours = "11:00 – 22:00", Branding = "#6477D8", EmailNotifications = true },
            new WorkspaceSetting { TenantId = hanoiTenantId, Contact = "hello@hanoisocial.example", Hours = "10:00 – 22:00", Branding = "#6477D8", EmailNotifications = true },
            new WorkspaceSetting { TenantId = danangTenantId, Contact = "hello@cedar.example", Hours = "11:00 – 22:00", Branding = "#6477D8", EmailNotifications = true }
        };
        var subscriptions = new[]
        {
            new Subscription { TenantId = tenantId, Plan = plans[1], Status = "Active", RenewalAt = now.AddDays(30) },
            new Subscription { TenantId = hanoiTenantId, Plan = plans[0], Status = "Active", RenewalAt = now.AddDays(30) },
            new Subscription { TenantId = danangTenantId, Plan = plans[2], Status = "Active", RenewalAt = now.AddDays(30) }
        };
        var records = SeedAdminRecords();
        var serviceRequests = SeedRequests(tenantId, now);
        var seededOrders = SeedOrders(tenantId, tables, products, now);

        db.Tenants.AddRange(tenants);
        db.Branches.AddRange(branches);
        db.Users.AddRange(users);
        db.Areas.AddRange(areas);
        db.Tables.AddRange(tables);
        db.FloorObjects.AddRange(objects);
        db.Products.AddRange(products);
        db.ModifierGroups.AddRange(modifiers);
        db.Plans.AddRange(plans);
        db.WorkspaceSettings.AddRange(settings);
        db.Subscriptions.AddRange(subscriptions);
        db.AdminRecords.AddRange(records);
        db.ServiceRequests.AddRange(serviceRequests);
        db.Orders.AddRange(seededOrders);
        await db.SaveChangesAsync();
    }

    public static async Task ProvisionPlatformAdminAsync(IServiceProvider services, IConfiguration configuration)
    {
        var db = services.GetRequiredService<MiseDbContext>();
        var starter = await db.Plans.SingleOrDefaultAsync(x => x.Name == "Starter");
        if (starter is null)
        {
            starter = new Plan { Name = "Starter", MonthlyPrice = 299000, BranchLimit = 1, TableLimit = 20 };
            db.Plans.Add(starter);
        }
        if (!await db.Plans.AnyAsync(x => x.Name == "Pro"))
        {
            db.Plans.Add(new Plan { Name = "Pro", MonthlyPrice = 699000, BranchLimit = 3, TableLimit = 60 });
        }
        if (!await db.Plans.AnyAsync(x => x.Name == "Scale"))
        {
            db.Plans.Add(new Plan { Name = "Scale", MonthlyPrice = 1499000, BranchLimit = 10, TableLimit = 200 });
        }
        await db.SaveChangesAsync();

        var email = configuration["BootstrapAdmin:Email"]?.Trim().ToLowerInvariant();
        var password = configuration["BootstrapAdmin:Password"];
        if (string.IsNullOrWhiteSpace(email) && string.IsNullOrWhiteSpace(password))
        {
            return;
        }
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password) ||
            password.Length < 8 || !new EmailAddressAttribute().IsValid(email))
        {
            throw new InvalidOperationException(
                "BootstrapAdmin:Email and BootstrapAdmin:Password must both be configured; use a valid email and a password of at least 8 characters.");
        }
        if (await db.Users.AnyAsync(x => x.Role == "PlatformAdmin"))
        {
            return;
        }
        if (await db.Users.AnyAsync(x => x.Email == email))
        {
            throw new InvalidOperationException("BootstrapAdmin:Email is already assigned to a non-platform account.");
        }

        var tenant = await db.Tenants.SingleOrDefaultAsync(x => x.Name == "Mise Platform");
        if (tenant is null)
        {
            tenant = new Tenant { Id = Guid.NewGuid(), Name = "Mise Platform", Location = "Platform", Status = "System" };
            db.Tenants.Add(tenant);
        }
        else
        {
            tenant.Status = "System";
        }
        if (!await db.WorkspaceSettings.AnyAsync(x => x.TenantId == tenant.Id))
        {
            db.WorkspaceSettings.Add(new WorkspaceSetting { TenantId = tenant.Id, Contact = email });
        }
        var user = new AppUser
        {
            Id = Guid.NewGuid(),
            TenantId = tenant.Id,
            Tenant = tenant,
            Email = email,
            DisplayName = "Platform Administrator",
            PasswordHash = "",
            Role = "PlatformAdmin",
            BranchName = "All branches"
        };
        user.PasswordHash = new PasswordHasher<AppUser>().HashPassword(user, password);
        db.Users.Add(user);
        await db.SaveChangesAsync();
    }

    private static async Task SeedAdditionalTenantsAsync(MiseDbContext db)
    {
        var hanoiTenantId = Guid.Parse("d18a7ac8-017d-467b-a9e1-17dcb815ce59");
        var danangTenantId = Guid.Parse("0c7f7e50-584b-40b5-9417-54e0f17fe953");
        var starter = await db.Plans.SingleOrDefaultAsync(x => x.Name == "Starter");
        if (starter is null)
        {
            starter = new Plan { Name = "Starter", MonthlyPrice = 299000, BranchLimit = 1, TableLimit = 20 };
            db.Plans.Add(starter);
        }
        var pro = await db.Plans.SingleOrDefaultAsync(x => x.Name == "Pro");
        if (pro is null)
        {
            pro = new Plan { Name = "Pro", MonthlyPrice = 699000, BranchLimit = 3, TableLimit = 60 };
            db.Plans.Add(pro);
        }
        var scale = await db.Plans.SingleOrDefaultAsync(x => x.Name == "Scale");
        if (scale is null)
        {
            scale = new Plan { Name = "Scale", MonthlyPrice = 1499000, BranchLimit = 10, TableLimit = 200 };
            db.Plans.Add(scale);
        }
        await db.SaveChangesAsync();

        var tenants = new[]
        {
            (Id: hanoiTenantId, Name: "Hanoi Social", Location: "Hanoi", Branch: "Old Quarter", Email: "owner@hanoisocial.demo", User: "Mai Nguyen", Plan: starter),
            (Id: danangTenantId, Name: "Cedar & Salt", Location: "Da Nang", Branch: "Hai Chau", Email: "owner@cedar.demo", User: "An Le", Plan: scale)
        };
        foreach (var item in tenants)
        {
            var tenant = await db.Tenants.SingleOrDefaultAsync(x => x.Id == item.Id);
            if (tenant is null)
            {
                tenant = new Tenant { Id = item.Id, Name = item.Name, Location = item.Location };
                db.Tenants.Add(tenant);
            }
            if (!await db.Branches.AnyAsync(x => x.TenantId == item.Id))
            {
                db.Branches.Add(new Branch { TenantId = item.Id, Name = item.Branch, Address = item.Location });
            }
            if (!await db.Users.AnyAsync(x => x.Email == item.Email))
            {
                db.Users.Add(MakeUser(item.Id, item.Email, item.User, "Owner", "MiseDemo123!", "All branches"));
            }
            if (!await db.WorkspaceSettings.AnyAsync(x => x.TenantId == item.Id))
            {
                db.WorkspaceSettings.Add(new WorkspaceSetting
                {
                    TenantId = item.Id,
                    Contact = item.Email,
                    Branding = "#6477D8",
                    EmailNotifications = true
                });
            }
            if (!await db.Subscriptions.AnyAsync(x => x.TenantId == item.Id))
            {
                db.Subscriptions.Add(new Subscription
                {
                    TenantId = item.Id,
                    Plan = item.Plan,
                    Status = "Active",
                    RenewalPeriod = "Monthly",
                    RenewalAt = DateTimeOffset.UtcNow.AddDays(30)
                });
            }
        }
        if (!await db.AdminRecords.AnyAsync(x => x.TenantId == null && x.Type == "platform-settings"))
        {
            db.AdminRecords.Add(new AdminRecord
            {
                Type = "platform-settings",
                Name = "Global",
                Detail = "support@mise.demo",
                Extra = "true",
                Status = "Active"
            });
        }
        await db.SaveChangesAsync();
    }

    private static AppUser MakeUser(Guid tenantId, string email, string name, string role, string password, string branch)
    {
        var user = new AppUser
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            Email = email,
            DisplayName = name,
            Role = role,
            BranchName = branch
        };
        user.PasswordHash = new PasswordHasher<AppUser>().HashPassword(user, password);
        return user;
    }

    private static IEnumerable<DiningOrder> SeedOrders(
        Guid tenantId, IReadOnlyList<DiningTable> tables, IReadOnlyList<Product> products, DateTimeOffset now)
    {
        var statuses = new[] { "New", "Preparing", "Ready", "Served", "Served", "Preparing", "New", "Served", "Ready", "Cancelled" };
        var dailyCounts = new[] { 24, 48, 39, 32, 45, 27, 35, 26, 19, 28, 19, 25 };
        for (var age = 0; age < 30; age++)
        {
            for (var index = 0; index < dailyCounts[age % dailyCounts.Length]; index++)
            {
                var product = products[(index * index + age) % products.Count];
                var table = tables[(index * 7 + age) % tables.Count];
                var order = new DiningOrder
                {
                    TenantId = tenantId,
                    BranchId = table.BranchId,
                    TableId = table.Id,
                    TableName = table.Name,
                    CreatedAt = age == 0 ? now.AddMinutes(-(index + 1) * 3) : now.Date.AddDays(-age).AddHours(11).AddMinutes(index * 13),
                    Status = age == 0 && index < statuses.Length ? statuses[index] :
                        index % 15 == 0 ? "Cancelled" :
                        age == 0 && index % 7 == 0 ? "Preparing" :
                        age == 0 && index % 11 == 0 ? "Ready" : "Served",
                    Items =
                    [
                        new OrderItem
                        {
                            Name = product.Name,
                            ProductId = product.Id,
                            Quantity = 1 + (index + age) % 3,
                            UnitPrice = product.Price,
                            Modifier = index % 3 == 0 ? "House standard" : "",
                            Note = index == 1 ? "No cilantro" : ""
                        }
                    ]
                };
                if (index % 2 == 0)
                {
                    var side = products[(index + 2) % products.Count];
                    order.Items.Add(new OrderItem { Name = side.Name, ProductId = side.Id, Quantity = 1, UnitPrice = side.Price });
                }
                yield return order;
            }
        }
    }

    private static IEnumerable<ServiceRequestEntity> SeedRequests(Guid tenantId, DateTimeOffset now)
    {
        return
        [
            MakeRequest("SR-104", tenantId, 5, "water", "Cho mình xin thêm đá.", "NEW", null, now, -182),
            MakeRequest("SR-103", tenantId, 6, "water", "Hai ly nước lọc, cảm ơn!", "ACCEPTED", "Linh Tran", now, -293, ("ACCEPTED", -251)),
            MakeRequest("SR-102", tenantId, 9, "bill", "", "IN_PROGRESS", "Minh Nguyen", now, -430, ("ACCEPTED", -376), ("IN_PROGRESS", -326)),
            MakeRequest("SR-101", tenantId, 4, "utensils", "", "COMPLETED", "Linh Tran", now, -800, ("ACCEPTED", -742), ("IN_PROGRESS", -720), ("COMPLETED", -660))
        ];
    }

    private static ServiceRequestEntity MakeRequest(
        string id, Guid tenantId, long tableId, string type, string note, string status, string? assignee,
        DateTimeOffset now, int createdAgo, params (string Status, int Ago)[] events)
    {
        var request = new ServiceRequestEntity
        {
            Id = id,
            TenantId = tenantId,
            TableId = tableId,
            Type = type,
            Note = note,
            Status = status,
            Assignee = assignee,
            CreatedAt = now.AddSeconds(createdAgo),
            Events = [new ServiceRequestEvent { Status = "NEW", At = now.AddSeconds(createdAgo) }]
        };
        request.Events.AddRange(events.Select(e => new ServiceRequestEvent
        {
            Status = e.Status,
            At = now.AddSeconds(e.Ago)
        }));
        return request;
    }

    private static IEnumerable<AdminRecord> SeedAdminRecords()
    {
        var rows = new (string Type, string Name, string Detail, string Extra, string Status)[]
        {
            ("branches","District 1","18 Nguyễn Huệ, Ho Chi Minh City","12 staff","Active"),
            ("branches","Thảo Điền","29 Xuân Thủy, Ho Chi Minh City","8 staff","Active"),
            ("activity","Order received","The Saigon Kitchen","A few moments ago","Active"),
            ("activity","Workspace updated","Hanoi Social","Today","Active"),
            ("audit","Plan updated","Platform admin","The Saigon Kitchen","Recorded"),
            ("audit","Staff role changed","Minh Nguyen","The Saigon Kitchen","Recorded"),
            ("support","QR menu setup","Hanoi Social","Normal","Open"),
            ("support","Add new location","Cedar & Salt","Normal","Resolved"),
            ("platform-settings","Global","support@mise.demo","true","Active")
        };
        var tenantId = Guid.Parse("a121ea75-8004-48b6-bf5d-388e286c01a1");
        return rows.Select(row => new AdminRecord
        {
            TenantId = row.Type is "branches" ? tenantId : null,
            Type = row.Type,
            Name = row.Name,
            Detail = row.Detail,
            Extra = row.Extra,
            Status = row.Status
        });
    }
}
