using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using JarvisLivreur.Models;

namespace JarvisLivreur.Services;

public sealed class JarvisApiClient
{
  private static readonly HttpClient Client = new() { Timeout = TimeSpan.FromSeconds(20) };
  private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
  private readonly Uri _baseAddress;

  public JarvisApiClient(Uri baseAddress)
  {
    _baseAddress = baseAddress;
  }

  public Task<LoginResponse> LoginAsync(string username, string password) =>
      SendAsync<LoginResponse>(
          HttpMethod.Post,
          "auth/login",
          body: new { username, password },
          idempotent: true);

  public Task<LoginResponse> CompleteMfaLoginAsync(string challengeToken, string code) =>
      SendAsync<LoginResponse>(
          HttpMethod.Post,
          "auth/login/mfa",
          body: new MfaLoginRequest { ChallengeToken = challengeToken, Code = code },
          idempotent: true);

  public Task<SessionUser> CurrentUserAsync(string token) =>
      SendAsync<SessionUser>(HttpMethod.Get, "auth/me", token);

  public Task<List<Delivery>> GetDeliveriesAsync(string token) =>
      SendAsync<List<Delivery>>(HttpMethod.Get, "deliveries", token);

  public Task<List<DeliveryBrand>> GetBrandsAsync(string token) =>
      SendAsync<List<DeliveryBrand>>(HttpMethod.Get, "catalogue/brands", token);

  public Task<Delivery> DepartAsync(string token, string deliveryId) =>
      SendAsync<Delivery>(
          HttpMethod.Post,
          $"deliveries/{Uri.EscapeDataString(deliveryId)}/depart",
          token,
          body: new { },
          idempotent: true);

  public Task<Delivery> MarkDeliveredAsync(
      string token,
      string deliveryId,
      CompleteDeliveryRequest input) =>
      SendAsync<Delivery>(
          HttpMethod.Post,
          $"deliveries/{Uri.EscapeDataString(deliveryId)}/delivered",
          token,
          input,
          idempotent: true);

  public Task<Delivery> ReportProblemAsync(string token, string deliveryId, string note) =>
      SendAsync<Delivery>(
          HttpMethod.Post,
          $"deliveries/{Uri.EscapeDataString(deliveryId)}/problem",
          token,
          new DeliveryProblemRequest { Note = note },
          idempotent: true);

  public async Task LogoutAsync(string token)
  {
    using var request = CreateRequest(HttpMethod.Post, "auth/logout", token, new { }, idempotent: true);
    using var response = await Client.SendAsync(request);
    if (!response.IsSuccessStatusCode && response.StatusCode != HttpStatusCode.Unauthorized)
    {
      throw await ReadErrorAsync(response);
    }
  }

  private async Task<T> SendAsync<T>(
      HttpMethod method,
      string path,
      string? token = null,
      object? body = null,
      bool idempotent = false)
  {
    using var request = CreateRequest(method, path, token, body, idempotent);
    using var response = await Client.SendAsync(request);

    if (!response.IsSuccessStatusCode)
    {
      throw await ReadErrorAsync(response);
    }

    var result = await response.Content.ReadFromJsonAsync<T>(Json);
    return result ?? throw new ApiException((int)response.StatusCode, "Réponse vide du serveur.");
  }

  private HttpRequestMessage CreateRequest(
      HttpMethod method,
      string path,
      string? token,
      object? body,
      bool idempotent)
  {
    var request = new HttpRequestMessage(method, new Uri(_baseAddress, path));
    request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
    if (!string.IsNullOrWhiteSpace(token))
    {
      request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
    }

    if (body is not null)
    {
      request.Content = JsonContent.Create(body, options: Json);
    }

    if (idempotent)
    {
      request.Headers.TryAddWithoutValidation("Idempotency-Key", Guid.NewGuid().ToString());
    }

    return request;
  }

  private static async Task<ApiException> ReadErrorAsync(HttpResponseMessage response)
  {
    var error = await response.Content.ReadFromJsonAsync<ApiErrorResponse>(Json);
    var message = string.IsNullOrWhiteSpace(error?.Error?.Message)
        ? $"Le serveur a répondu {((int)response.StatusCode)}."
        : error.Error.Message;
    return new ApiException((int)response.StatusCode, message);
  }
}

public sealed class ApiException(int statusCode, string message) : Exception(message)
{
  public int StatusCode { get; } = statusCode;
}
