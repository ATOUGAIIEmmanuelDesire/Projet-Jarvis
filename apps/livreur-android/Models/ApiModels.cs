namespace JarvisLivreur.Models;

public sealed class LoginResponse
{
  public bool MfaRequired { get; init; }
  public string? ChallengeToken { get; init; }
  public string? Token { get; init; }
  public SessionUser? User { get; init; }
}

public sealed class SessionUser
{
  public string Id { get; init; } = "";
  public string Username { get; init; } = "";
  public string DisplayName { get; init; } = "";
  public string ActiveRole { get; init; } = "";
  public List<string> Roles { get; init; } = [];
}

public sealed class Delivery
{
  public string Id { get; init; } = "";
  public string Number { get; init; } = "";
  public string Status { get; init; } = "";
  public string CustomerName { get; init; } = "";
  public string Phone { get; init; } = "";
  public string? NeighbourhoodName { get; init; }
  public string? Landmark { get; init; }
  public double? Latitude { get; init; }
  public double? Longitude { get; init; }
  public string PaymentMethod { get; init; } = "cash";
  public bool PaymentConfirmed { get; init; }
  public int Total { get; init; }
  public List<DeliveryLine> Lines { get; init; } = [];
  public string? ProblemNote { get; init; }
}

public sealed class DeliveryLine
{
  public string Kind { get; init; } = "";
  public string? BrandId { get; init; }
  public string? ReturnedBrandId { get; init; }
  public string Label { get; init; } = "";
  public int Quantity { get; init; }
}

public sealed class DeliveryBrand
{
  public string Id { get; init; } = "";
  public string Name { get; init; } = "";
  public bool Active { get; init; }
}

public sealed class ApiErrorResponse
{
  public ApiErrorDetail? Error { get; init; }
}

public sealed class ApiErrorDetail
{
  public string Code { get; init; } = "";
  public string Message { get; init; } = "";
}

public sealed class CompleteDeliveryRequest
{
  public string Code { get; init; } = "";
  public string PaymentMethod { get; init; } = "cash";
  public List<ReturnedEmpty> ReturnedEmpties { get; init; } = [];
}

public sealed class ReturnedEmpty
{
  public int Line { get; init; }
  public string ReturnedBrandId { get; init; } = "";
}

public sealed class DeliveryProblemRequest
{
  public string Note { get; init; } = "";
}

public sealed class MfaLoginRequest
{
  public string ChallengeToken { get; init; } = "";
  public string Code { get; init; } = "";
  public bool RememberDevice { get; init; }
  public string DeviceLabel { get; init; } = "JARVIS Android Livreur";
}
