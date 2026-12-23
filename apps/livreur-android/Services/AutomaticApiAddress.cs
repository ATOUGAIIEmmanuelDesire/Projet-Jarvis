using System.Reflection;

namespace JarvisLivreur.Services;

/// <summary>
/// Résout l'adresse de l'API sans action du livreur. En test USB, l'adresse locale passe par
/// `adb reverse` ; le script d'installation peut aussi compiler l'adresse Wi-Fi du Mac.
/// </summary>
public static class AutomaticApiAddress
{
    private const string MetadataKey = "Jarvis.ApiUrls";
    private static readonly TimeSpan ProbeTimeout = TimeSpan.FromMilliseconds(1800);
    private static readonly SemaphoreSlim ProbeLock = new(1, 1);
    private static Uri? _resolved;

    public static async Task<Uri> ResolveAsync()
    {
        if (_resolved is not null)
        {
            return _resolved;
        }

        await ProbeLock.WaitAsync();
        try
        {
            if (_resolved is not null)
            {
                return _resolved;
            }

            var candidates = Candidates().ToList();
            if (candidates.Count == 0)
            {
                throw new InvalidOperationException(
                    "L'adresse du serveur n'est pas configurée dans cette version de l'application.");
            }

            var probes = candidates.Select(async candidate =>
            {
                var address = ApiAddress.Normalize(candidate);
                using var client = new HttpClient { Timeout = ProbeTimeout };
                using var request = new HttpRequestMessage(HttpMethod.Get, new Uri(address, "auth/me"));
                try
                {
                    using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead);
                    return (Address: address, Reachable: true);
                }
                catch (HttpRequestException)
                {
                    return (Address: address, Reachable: false);
                }
                catch (OperationCanceledException)
                {
                    return (Address: address, Reachable: false);
                }
            }).ToList();

            var results = await Task.WhenAll(probes);
            var selected = results.FirstOrDefault(result => result.Reachable).Address;
            if (selected is null)
            {
                throw new InvalidOperationException(
                    "Serveur JARVIS introuvable. Démarrez l'API, vérifiez le câble USB ou le Wi-Fi, puis réessayez.");
            }

            _resolved = selected;
            return selected;
        }
        finally
        {
            ProbeLock.Release();
        }
    }

    public static void ForgetResolved() => _resolved = null;

    private static IEnumerable<string> Candidates()
    {
        var configured = typeof(AutomaticApiAddress)
            .Assembly
            .GetCustomAttributes<AssemblyMetadataAttribute>()
            .FirstOrDefault(attribute => attribute.Key == MetadataKey)
            ?.Value;

#if DEBUG
        configured = string.IsNullOrWhiteSpace(configured) ? "http://127.0.0.1:3000" : configured;
#endif

        return (configured ?? "")
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Where(candidate => !string.IsNullOrWhiteSpace(candidate))
            .Distinct(StringComparer.OrdinalIgnoreCase);
    }
}
