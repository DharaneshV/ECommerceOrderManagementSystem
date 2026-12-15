using System.ComponentModel.DataAnnotations;
using System.IdentityModel.Tokens.Jwt;
using ECommerce.Api.Models;
using ECommerce.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;

namespace ECommerce.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController(
    UserManager<ApplicationUser> userManager,
    SignInManager<ApplicationUser> signInManager,
    RoleManager<IdentityRole> roleManager,
    JwtTokenService jwt,
    ILogger<AuthController> logger) : ControllerBase
{
    [Authorize]
    [HttpGet("me")]
    public async Task<IActionResult> Me()
    {
        var userId = User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
        var user = string.IsNullOrWhiteSpace(userId)
            ? null
            : await userManager.FindByIdAsync(userId);

        return Ok(new
        {
            userId,
            email = user?.Email,
            fullName = user?.FullName,
            isAdmin = User.IsInRole("Admin")
        });
    }

    [HttpPost("register")]
    public async Task<ActionResult<RegisterResponse>> Register(
        RegisterRequest request)
    {
        var email = request.Email.Trim();
        var user = new ApplicationUser
        {
            UserName = email,
            Email = email,
            FullName = string.IsNullOrWhiteSpace(request.FullName)
                ? null
                : request.FullName.Trim(),
            IsActive = true
        };

        var result = await userManager.CreateAsync(user, request.Password);

        if (!result.Succeeded)
        {
            logger.LogWarning("User registration failed for {Email}", email);
            var errors = result.Errors
                .GroupBy(error => error.Code)
                .ToDictionary(
                    group => group.Key,
                    group => group.Select(error => error.Description).ToArray());

            return BadRequest(new ValidationProblemDetails(errors)
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Registration failed."
            });
        }

        if (!await roleManager.RoleExistsAsync("Customer"))
        {
            await roleManager.CreateAsync(new IdentityRole("Customer"));
        }

        await userManager.AddToRoleAsync(user, "Customer");
        logger.LogInformation("Registered customer {UserId} ({Email})", user.Id, email);

        return StatusCode(
            StatusCodes.Status201Created,
            new RegisterResponse(user.Id, email, user.FullName));
    }

    [HttpPost("login")]
    public async Task<ActionResult<LoginResponse>> Login(LoginRequest request)
    {
        var email = request.Email.Trim();
        var user = await userManager.FindByEmailAsync(email);

        if (user is not null)
        {
            if (!user.IsActive)
            {
                logger.LogWarning("Inactive account login attempt for {UserId}", user.Id);
                return Unauthorized(new { message = "This account is inactive." });
            }

            var result = await signInManager.CheckPasswordSignInAsync(
                user, request.Password, lockoutOnFailure: true);

            if (result.Succeeded)
            {
                var roles = await userManager.GetRolesAsync(user);
                var isAdmin = roles.Contains("Admin");
                logger.LogInformation("User {UserId} signed in (Admin={IsAdmin})", user.Id, isAdmin);
                return Ok(new LoginResponse(
                    jwt.CreateToken(user.Id, roles),
                    isAdmin,
                    user.FullName));
            }
        }

        logger.LogWarning("Invalid login attempt for {Email}", email);
        return Unauthorized(new { message = "Invalid email or password." });
    }
}

public sealed record RegisterRequest(
    [Required, EmailAddress, StringLength(256)] string Email,
    [Required] string Password,
    [StringLength(100)] string? FullName = null);

public sealed record RegisterResponse(string Id, string Email, string? FullName = null);

public sealed record LoginRequest(
    [Required, EmailAddress, StringLength(256)] string Email,
    [Required] string Password);

public sealed record LoginResponse(string AccessToken, bool IsAdmin, string? FullName = null);
