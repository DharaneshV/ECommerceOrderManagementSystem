using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.Data;
using Microsoft.AspNetCore.Mvc;
using System.ComponentModel.DataAnnotations;
using System.IdentityModel.Tokens.Jwt;
using ECommerce.Api.Services;
using Microsoft.AspNetCore.Authorization;
namespace ECommerce.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController(
    UserManager<IdentityUser> userManager,
    SignInManager<IdentityUser> signInManager,
    JwtTokenService jwt) : ControllerBase
{
    [Authorize]
    [HttpGet("me")]
    public IActionResult Me()
    {
        return Ok(new
        {
            userId = User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value,
            isAdmin = User.IsInRole("Admin")
        });
    }
    [HttpPost("register")]
    public async Task<ActionResult<RegisterResponse>> Register(
        RegisterRequest request)
    {
        var email = request.Email.Trim();
        var user = new IdentityUser
        {
            UserName = email,
            Email = email
        };

        var result = await userManager.CreateAsync(user, request.Password);

        if (!result.Succeeded)
        {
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

        return StatusCode(
            StatusCodes.Status201Created,
            new RegisterResponse(user.Id, email));
    }
    [HttpPost("login")]
    public async Task<ActionResult<LoginResponse>> Login(LoginRequest request)
    {
        var user = await userManager.FindByEmailAsync(request.Email.Trim());

        if (user is not null)
        {
            var result = await signInManager.CheckPasswordSignInAsync(
                user, request.Password, lockoutOnFailure: true);

            if (result.Succeeded)
            {
                var roles = await userManager.GetRolesAsync(user);
                return Ok(new LoginResponse(
                    jwt.CreateToken(user.Id, roles),
                    roles.Contains("Admin")));
            }
        }

        return Unauthorized(new { message = "Invalid email or password." });
    }
    
}

public sealed record RegisterRequest(
    [Required, EmailAddress, StringLength(256)] string Email,
    [Required] string Password);

public sealed record RegisterResponse(string Id, string Email);
public sealed record LoginRequest(
    [Required, EmailAddress, StringLength(256)] string Email,
    [Required] string Password);

public sealed record LoginResponse(string AccessToken, bool IsAdmin);