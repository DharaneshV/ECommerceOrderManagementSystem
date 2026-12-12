using System.Net;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace ECommerce.Api.Tests;

public sealed class ApiPipelineTests : IClassFixture<ApiTestFactory>
{
    private readonly ApiTestFactory factory;

    public ApiPipelineTests(ApiTestFactory factory)
    {
        this.factory = factory;
    }

    private HttpClient CreateClient() => factory.CreateClient(new()
    {
        BaseAddress = new Uri("https://localhost"),
        AllowAutoRedirect = false
    });

    [Fact]
    public async Task UnhandledException_ReturnsProblemDetailsWithoutInternalMessage()
    {
        using var client = CreateClient();
        using var response = await client.GetAsync("/api/test-probe/throw");

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("application/problem+json",
            response.Content.Headers.ContentType?.MediaType);

        var body = await response.Content.ReadAsStringAsync();
        using var json = JsonDocument.Parse(body);
        Assert.Equal(500, json.RootElement.GetProperty("status").GetInt32());
        Assert.False(string.IsNullOrWhiteSpace(
            json.RootElement.GetProperty("requestId").GetString()));
        Assert.DoesNotContain("test-only internal exception", body);
    }

    [Fact]
    public async Task AdminDashboard_WithoutToken_ReturnsBearerChallenge()
    {
        using var client = CreateClient();
        using var response = await client.GetAsync("/api/admin/dashboard");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Contains(response.Headers.WwwAuthenticate,
            challenge => challenge.Scheme == "Bearer");
    }

    [Fact]
    public async Task ProductSearch_WithInvalidPageSize_ReturnsValidationError()
    {
        using var client = CreateClient();
        using var response = await client.GetAsync("/api/products/search?pageSize=0");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var errors = json.RootElement.GetProperty("errors");
        Assert.Contains(errors.EnumerateObject(),
            error => error.Name.Equals("pageSize", StringComparison.OrdinalIgnoreCase));
    }

    [Theory]
    [InlineData("http://localhost:4200", true)]
    [InlineData("https://unlisted.example", false)]
    public async Task CorsPreflight_OnlyAllowsConfiguredOrigin(
        string origin, bool allowed)
    {
        using var client = CreateClient();
        using var request = new HttpRequestMessage(
            HttpMethod.Options, "/api/admin/inventory/1");
        request.Headers.Add("Origin", origin);
        request.Headers.Add("Access-Control-Request-Method", "PUT");
        request.Headers.Add("Access-Control-Request-Headers", "authorization,content-type");

        using var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        var hasOrigin = response.Headers.TryGetValues(
            "Access-Control-Allow-Origin", out var values);
        Assert.Equal(allowed, hasOrigin);

        if (allowed)
        {
            Assert.Equal(origin, Assert.Single(values!));
        }
    }
}

public sealed class ApiTestFactory : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.ConfigureAppConfiguration((_, configuration) =>
        {
            configuration.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Jwt:SigningKey"] = Convert.ToBase64String(
                    RandomNumberGenerator.GetBytes(32)),
                ["ConnectionStrings:DefaultConnection"] =
                    "Server=localhost;Database=UnusedPipelineTests;Integrated Security=True",
                ["Cors:AllowedOrigins:0"] = "http://localhost:4200"
            });
        });

        builder.ConfigureTestServices(services =>
        {
            services.AddControllers()
                .AddApplicationPart(typeof(TestProbeController).Assembly);
        });
    }
}

[ApiController]
[Route("api/test-probe")]
public sealed class TestProbeController : ControllerBase
{
    [HttpGet("throw")]
    public IActionResult Throw()
    {
        throw new InvalidOperationException("test-only internal exception");
    }
}
