namespace JarvisLivreur.Services;

public static class ApiAddress
{
    public static Uri Normalize(string value)
    {
        if (!Uri.TryCreate(value.Trim(), UriKind.Absolute, out var uri))
        {
            throw new InvalidOperationException("Saisissez une adresse de serveur valide.");
        }

        if (uri.Scheme is not ("http" or "https") || !string.IsNullOrEmpty(uri.UserInfo))
        {
            throw new InvalidOperationException("L'adresse du serveur doit commencer par http:// ou https://.");
        }

#if !DEBUG
        if (uri.Scheme != Uri.UriSchemeHttps)
        {
            throw new InvalidOperationException("La version de production exige une connexion HTTPS.");
        }
#endif

        var path = uri.AbsolutePath.TrimEnd('/');
        var root = uri.GetLeftPart(UriPartial.Authority) + path;
        if (!path.EndsWith("/api/v1", StringComparison.OrdinalIgnoreCase))
        {
            root += "/api/v1";
        }

        return new Uri($"{root.TrimEnd('/')}/", UriKind.Absolute);
    }
}
