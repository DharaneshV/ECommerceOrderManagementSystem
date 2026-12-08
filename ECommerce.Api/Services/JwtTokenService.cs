using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.IdentityModel.Tokens;

namespace ECommerce.Api.Services;

public sealed class JwtTokenService
{
    public const string Issuer = "ECommerce.Api";
    public const string Audience = "ECommerce.Web";

    public SymmetricSecurityKey SigningKey { get; }

    public JwtTokenService(string base64SigningKey)
    {
        var keyBytes = Convert.FromBase64String(base64SigningKey);

        if (keyBytes.Length < 32)
        {
            throw new InvalidOperationException(
                "Jwt:SigningKey must contain at least 32 bytes.");
        }

        SigningKey = new SymmetricSecurityKey(keyBytes);
    }

    public string CreateToken(string userId, IEnumerable<string> roles)
    {
        var claims = new List<Claim>
    {
        new(JwtRegisteredClaimNames.Sub, userId)
    };

        claims.AddRange(roles.Select(role => new Claim(ClaimTypes.Role, role)));

        var now = DateTime.UtcNow;
        var token = new JwtSecurityToken(
            issuer: Issuer,
            audience: Audience,
            claims: claims,
            notBefore: now,
            expires: now.AddMinutes(15),
            signingCredentials: new SigningCredentials(
                SigningKey, SecurityAlgorithms.HmacSha256));

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}