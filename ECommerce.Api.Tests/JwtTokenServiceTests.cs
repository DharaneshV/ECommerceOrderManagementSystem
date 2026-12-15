using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using ECommerce.Api.Services;
using Microsoft.IdentityModel.Tokens;
using Xunit;

namespace ECommerce.Api.Tests;

public class JwtTokenServiceTests
{
    private readonly JwtTokenService issuer = CreateTokenService();

    [Fact]
    public void CreateToken_PreservesUserIdAndAdminRole()
    {
        var token = issuer.CreateToken("test-user", new[] { "Admin" });
        var handler = new JwtSecurityTokenHandler { MapInboundClaims = false };

        var principal = handler.ValidateToken(
            token, ValidationParameters(issuer.SigningKey), out _);

        Assert.Equal("test-user",
            principal.FindFirst(JwtRegisteredClaimNames.Sub)?.Value);
        Assert.True(principal.IsInRole("Admin"));
    }

    [Fact]
    public void ValidateToken_RejectsTokenSignedWithDifferentKey()
    {
        var otherIssuer = CreateTokenService();
        var token = otherIssuer.CreateToken("test-user", Array.Empty<string>());
        var handler = new JwtSecurityTokenHandler { MapInboundClaims = false };

        Assert.ThrowsAny<SecurityTokenException>(() =>
            handler.ValidateToken(
                token, ValidationParameters(issuer.SigningKey), out _));
    }

    [Fact]
    public void ValidateToken_RejectsExpiredToken()
    {
        var handler = new JwtSecurityTokenHandler { MapInboundClaims = false };
        var past = DateTime.UtcNow.AddMinutes(-30);
        var expiredToken = new JwtSecurityToken(
            issuer: JwtTokenService.Issuer,
            audience: JwtTokenService.Audience,
            claims: new[] { new Claim(JwtRegisteredClaimNames.Sub, "test-user") },
            notBefore: past.AddMinutes(-15),
            expires: past,
            signingCredentials: new SigningCredentials(
                issuer.SigningKey, SecurityAlgorithms.HmacSha256));

        var raw = handler.WriteToken(expiredToken);

        Assert.Throws<SecurityTokenExpiredException>(() =>
            handler.ValidateToken(raw, ValidationParameters(issuer.SigningKey), out _));
    }

    private static JwtTokenService CreateTokenService() =>
        new(Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)));

    private static TokenValidationParameters ValidationParameters(
        SecurityKey signingKey) => new()
    {
        IssuerSigningKey = signingKey,
        ValidateIssuerSigningKey = true,
        ValidAlgorithms = new[] { SecurityAlgorithms.HmacSha256 },
        ValidateIssuer = true,
        ValidIssuer = JwtTokenService.Issuer,
        ValidateAudience = true,
        ValidAudience = JwtTokenService.Audience,
        ValidateLifetime = true,
        RoleClaimType = ClaimTypes.Role,
        ClockSkew = TimeSpan.Zero
    };
}
