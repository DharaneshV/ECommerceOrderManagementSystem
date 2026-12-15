using System.Net;
using System.Net.Http.Json;
using ECommerce.Api.Controllers;
using ECommerce.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace ECommerce.Api.Tests;

[Collection(DatabaseIntegrationCollection.Name)]
public sealed class AuthAndAuthorizationTests(IntegrationApiFactory factory)
{
    [Fact]
    public async Task Register_HashesPasswordAndRejectsDuplicateEmail()
    {
        using var client = factory.CreateApiClient();
        var email = $"customer-{Guid.NewGuid():N}@example.com";
        const string password = "StrongPassword123!";

        var firstResponse = await client.PostAsJsonAsync(
            "/api/auth/register",
            new RegisterRequest(email, password, "Ada Lovelace"));

        Assert.Equal(HttpStatusCode.Created, firstResponse.StatusCode);
        var created = await firstResponse.Content.ReadFromJsonAsync<RegisterResponse>();
        Assert.NotNull(created);
        Assert.Equal("Ada Lovelace", created.FullName);

        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var savedUser = await db.Users.SingleAsync(u => u.Email == email);
            Assert.NotNull(savedUser.PasswordHash);
            Assert.NotEqual(password, savedUser.PasswordHash);
            Assert.Equal("Ada Lovelace", savedUser.FullName);
        }

        var duplicateResponse = await client.PostAsJsonAsync(
            "/api/auth/register",
            new RegisterRequest(email, password));

        Assert.Equal(HttpStatusCode.BadRequest, duplicateResponse.StatusCode);
    }

    [Fact]
    public async Task Login_ReturnsJwtForValidCredentialsAndRejectsInvalidOrInactive()
    {
        using var client = factory.CreateApiClient();
        var activeEmail = $"active-{Guid.NewGuid():N}@example.com";
        await factory.CreateAuthenticatedUserAsync(activeEmail, "ValidPass123!");

        var loginOk = await client.PostAsJsonAsync(
            "/api/auth/login",
            new LoginRequest(activeEmail, "ValidPass123!"));
        Assert.Equal(HttpStatusCode.OK, loginOk.StatusCode);
        var payload = await loginOk.Content.ReadFromJsonAsync<LoginResponse>();
        Assert.NotNull(payload);
        Assert.False(string.IsNullOrWhiteSpace(payload.AccessToken));
        Assert.False(payload.IsAdmin);

        var wrongPass = await client.PostAsJsonAsync(
            "/api/auth/login",
            new LoginRequest(activeEmail, "WrongPass123!"));
        Assert.Equal(HttpStatusCode.Unauthorized, wrongPass.StatusCode);

        var inactiveEmail = $"inactive-{Guid.NewGuid():N}@example.com";
        await factory.CreateAuthenticatedUserAsync(inactiveEmail, "ValidPass123!", isActive: false);

        var inactiveLogin = await client.PostAsJsonAsync(
            "/api/auth/login",
            new LoginRequest(inactiveEmail, "ValidPass123!"));
        Assert.Equal(HttpStatusCode.Unauthorized, inactiveLogin.StatusCode);
    }

    [Fact]
    public async Task AdminEndpoints_EnforceRoleBasedAuthorization()
    {
        var (_, customerToken) = await factory.CreateAuthenticatedUserAsync(
            $"cust-authz-{Guid.NewGuid():N}@example.com", "ValidPass123!");
        var (_, adminToken) = await factory.CreateAuthenticatedUserAsync(
            $"admin-authz-{Guid.NewGuid():N}@example.com", "ValidPass123!", isAdmin: true);

        using var anonymousClient = factory.CreateApiClient();
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await anonymousClient.GetAsync("/api/admin/dashboard")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await anonymousClient.PostAsJsonAsync("/api/categories", new CreateCategoryRequest("UnauthCat"))).StatusCode);

        using var customerClient = factory.CreateApiClient();
        IntegrationApiFactory.Authorize(customerClient, customerToken);

        Assert.Equal(HttpStatusCode.Forbidden,
            (await customerClient.GetAsync("/api/admin/dashboard")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,
            (await customerClient.GetAsync("/api/admin/inventory")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,
            (await customerClient.GetAsync("/api/admin/orders")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,
            (await customerClient.PostAsJsonAsync("/api/categories", new CreateCategoryRequest("BlockedCat"))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,
            (await customerClient.PostAsJsonAsync("/api/products", new CreateProductRequest("BlockedProd", 10m, 1))).StatusCode);

        using var adminClient = factory.CreateApiClient();
        IntegrationApiFactory.Authorize(adminClient, adminToken);
        Assert.Equal(HttpStatusCode.OK,
            (await adminClient.GetAsync("/api/admin/dashboard")).StatusCode);
    }
}
