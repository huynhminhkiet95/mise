using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Mise_API.Models;
using Mise_API.Repositories;

namespace Mise_API.Services;

public sealed class AuthService(
    IMiseRepository repository,
    IConfiguration configuration,
    ILogger<AuthService> logger)
{
    private readonly PasswordHasher<AppUser> _passwordHasher = new();

    public Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken cancellationToken)
    {
        var user = repository.Query<AppUser>().Include(x => x.Tenant)
            .SingleOrDefault(x => x.Email == request.Email.Trim().ToLowerInvariant());
        if (user is null || !user.IsActive || (user.Tenant.Status != "Active" && user.Role != "PlatformAdmin") ||
            _passwordHasher.VerifyHashedPassword(user, user.PasswordHash, request.Password) == PasswordVerificationResult.Failed)
        {
            logger.LogWarning("Rejected login for {Email}", request.Email);
            throw new ApiException(StatusCodes.Status401Unauthorized, "Email or password is incorrect.");
        }

        return Task.FromResult(CreateToken(user));
    }

    public async Task<AuthResponse> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        if (repository.Query<AppUser>().Any(x => x.Email == email))
        {
            throw new ApiException(StatusCodes.Status409Conflict, "An account with this email already exists.");
        }
        var starterPlan = repository.Query<Plan>().SingleOrDefault(x => x.Name == "Starter" && x.Status == "Active")
            ?? throw new ApiException(StatusCodes.Status503ServiceUnavailable, "The Starter plan is not configured.");

        var tenant = new Tenant { Id = Guid.NewGuid(), Name = request.RestaurantName.Trim(), Location = "" };
        var user = new AppUser
        {
            Id = Guid.NewGuid(),
            TenantId = tenant.Id,
            Email = email,
            DisplayName = request.RestaurantName.Trim(),
            Role = "Owner",
            BranchName = "All branches"
        };
        user.PasswordHash = _passwordHasher.HashPassword(user, request.Password);
        repository.Add(tenant);
        repository.Add(user);
        var branch = new Branch { TenantId = tenant.Id, Name = "Main branch", Address = "" };
        repository.Add(branch);
        repository.Add(new Subscription
        {
            TenantId = tenant.Id,
            Plan = starterPlan,
            Status = "Active",
            RenewalPeriod = "Monthly",
            RenewalAt = DateTimeOffset.UtcNow.AddDays(30)
        });
        repository.Add(new WorkspaceSetting { TenantId = tenant.Id, Contact = email });
        await repository.SaveChangesAsync(cancellationToken);

        return CreateToken(user);
    }

    private AuthResponse CreateToken(AppUser user)
    {
        var expiresAt = DateTimeOffset.UtcNow.AddHours(8);
        var claims = new[]
        {
            new Claim(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(ClaimTypes.Name, user.DisplayName),
            new Claim(ClaimTypes.Email, user.Email),
            new Claim(ClaimTypes.Role, user.Role),
            new Claim("tenant_id", user.TenantId.ToString())
        };
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(configuration["Jwt:Key"]!));
        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(
            configuration["Jwt:Issuer"],
            configuration["Jwt:Audience"],
            claims,
            expires: expiresAt.UtcDateTime,
            signingCredentials: credentials);
        var value = new JwtSecurityTokenHandler().WriteToken(token);
        return new AuthResponse(value, expiresAt, new UserDto(user.Id, user.Email, user.DisplayName, user.Role, user.TenantId));
    }
}

public sealed class ApiException(int statusCode, string message) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
}
