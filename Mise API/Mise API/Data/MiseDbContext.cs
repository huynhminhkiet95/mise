using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Mise_API.Models;

namespace Mise_API.Data;

public sealed class MiseDbContext(DbContextOptions<MiseDbContext> options) : DbContext(options)
{
    public DbSet<Tenant> Tenants => Set<Tenant>();
    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<Branch> Branches => Set<Branch>();
    public DbSet<Area> Areas => Set<Area>();
    public DbSet<DiningTable> Tables => Set<DiningTable>();
    public DbSet<FloorObject> FloorObjects => Set<FloorObject>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<ModifierGroup> ModifierGroups => Set<ModifierGroup>();
    public DbSet<DiningOrder> Orders => Set<DiningOrder>();
    public DbSet<OrderItem> OrderItems => Set<OrderItem>();
    public DbSet<ServiceRequestEntity> ServiceRequests => Set<ServiceRequestEntity>();
    public DbSet<ServiceRequestEvent> ServiceRequestEvents => Set<ServiceRequestEvent>();
    public DbSet<WorkspaceSetting> WorkspaceSettings => Set<WorkspaceSetting>();
    public DbSet<Plan> Plans => Set<Plan>();
    public DbSet<Subscription> Subscriptions => Set<Subscription>();
    public DbSet<AdminRecord> AdminRecords => Set<AdminRecord>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Tenant>().HasKey(x => x.Id);
        modelBuilder.Entity<Tenant>().Property(x => x.Name).HasMaxLength(120).IsRequired();

        modelBuilder.Entity<AppUser>().HasIndex(x => x.Email).IsUnique();
        modelBuilder.Entity<AppUser>().Property(x => x.Email).HasMaxLength(200);
        modelBuilder.Entity<AppUser>().Property(x => x.PasswordHash).HasMaxLength(500);
        modelBuilder.Entity<AppUser>().Property(x => x.Role).HasMaxLength(40);
        modelBuilder.Entity<AppUser>()
            .HasOne(x => x.Tenant)
            .WithMany(x => x.Users)
            .HasForeignKey(x => x.TenantId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<Branch>().HasIndex(x => new { x.TenantId, x.Name }).IsUnique();
        modelBuilder.Entity<Area>().HasIndex(x => new { x.BranchId, x.Name }).IsUnique();
        modelBuilder.Entity<DiningTable>().HasIndex(x => x.Token).IsUnique();
        modelBuilder.Entity<DiningTable>().HasIndex(x => new { x.AreaId, x.Name }).IsUnique();
        modelBuilder.Entity<DiningTable>().Property(x => x.Id).ValueGeneratedNever();

        modelBuilder.Entity<Product>().Property(x => x.Price).HasPrecision(18, 2);
        modelBuilder.Entity<Product>().HasIndex(x => new { x.TenantId, x.Name });
        modelBuilder.Entity<ModifierGroup>().Property(x => x.Options).HasConversion(
            value => System.Text.Json.JsonSerializer.Serialize(value, (System.Text.Json.JsonSerializerOptions?)null),
            value => System.Text.Json.JsonSerializer.Deserialize<List<string>>(value, (System.Text.Json.JsonSerializerOptions?)null) ?? new List<string>())
            .Metadata.SetValueComparer(new ValueComparer<List<string>>(
                (left, right) => left!.SequenceEqual(right!),
                value => value!.Aggregate(0, (hash, item) => HashCode.Combine(hash, item.GetHashCode())),
                value => value!.ToList()));

        modelBuilder.Entity<DiningOrder>().HasMany(x => x.Items)
            .WithOne(x => x.Order)
            .HasForeignKey(x => x.DiningOrderId)
            .OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<DiningOrder>().HasIndex(x => new { x.TenantId, x.CreatedAt });
        modelBuilder.Entity<OrderItem>().Property(x => x.UnitPrice).HasPrecision(18, 2);

        modelBuilder.Entity<ServiceRequestEntity>().HasMany(x => x.Events)
            .WithOne(x => x.Request)
            .HasForeignKey(x => x.ServiceRequestId)
            .OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<ServiceRequestEntity>().HasIndex(x => new { x.TenantId, x.CreatedAt, x.Status });

        modelBuilder.Entity<WorkspaceSetting>().HasKey(x => x.TenantId);
        modelBuilder.Entity<Plan>().HasIndex(x => x.Name).IsUnique();
        modelBuilder.Entity<Plan>().Property(x => x.MonthlyPrice).HasPrecision(18, 2);
        modelBuilder.Entity<Subscription>().HasKey(x => x.TenantId);
        modelBuilder.Entity<Subscription>().HasOne(x => x.Plan).WithMany().HasForeignKey(x => x.PlanId);
        modelBuilder.Entity<AdminRecord>().HasIndex(x => new { x.Type, x.Name });
    }
}
