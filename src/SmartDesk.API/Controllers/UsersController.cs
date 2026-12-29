using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartDesk.Domain.Entities;
using SmartDesk.Domain.Enums;
using SmartDesk.Infrastructure.Persistence;

namespace SmartDesk.API.Controllers;

public sealed record UserSummaryDto(Guid Id, string Name, string Email, UserRole Role, string? Department, bool IsActive, DateTimeOffset CreatedAt);
public sealed record CreateUserRequest(string Name, string Email, string Password, UserRole Role, string? Department = null);

[ApiController]
[Authorize]
[Route("api/users")]
public sealed class UsersController(SmartDeskDbContext dbContext) : ControllerBase
{
    [HttpGet]
    [Authorize(Roles = $"{nameof(UserRole.Agent)},{nameof(UserRole.Admin)}")]
    public async Task<IReadOnlyList<UserSummaryDto>> GetAll(CancellationToken cancellationToken)
    {
        var users = await dbContext.Users.AsNoTracking()
            .Select(u => new UserSummaryDto(u.Id, u.Name, u.Email, u.Role, u.Department, u.IsActive, u.CreatedAt))
            .ToListAsync(cancellationToken);
        return users.OrderBy(u => u.Name).ToList();
    }

    [HttpPost]
    [Authorize(Roles = nameof(UserRole.Admin))]
    public async Task<ActionResult<UserSummaryDto>> Create(CreateUserRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Name) || string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password) || request.Password.Length < 12)
            return BadRequest(new { message = "Name, valid email, and a password of at least 12 characters are required." });

        var email = request.Email.Trim().ToLowerInvariant();
        if (await dbContext.Users.AnyAsync(u => u.Email == email, cancellationToken))
            return Conflict(new { message = "A user with this email already exists." });

        var hash = BCrypt.Net.BCrypt.HashPassword(request.Password);
        var user = Domain.Entities.User.Create(request.Name, email, hash, request.Role, request.Department);
        dbContext.Users.Add(user);
        await dbContext.SaveChangesAsync(cancellationToken);

        var dto = new UserSummaryDto(user.Id, user.Name, user.Email, user.Role, user.Department, user.IsActive, user.CreatedAt);
        return Created(string.Empty, dto);
    }
}
