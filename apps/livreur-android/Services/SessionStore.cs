namespace JarvisLivreur.Services;

public sealed class SessionStore
{
    private const string TokenKey = "jarvis.livreur.token";

    public async Task<string?> ReadTokenAsync()
    {
        try
        {
            return await SecureStorage.Default.GetAsync(TokenKey);
        }
        catch
        {
            SecureStorage.Default.Remove(TokenKey);
            return null;
        }
    }

    public async Task SaveAsync(string token)
    {
        await SecureStorage.Default.SetAsync(TokenKey, token);
    }

    public async Task ClearTokenAsync()
    {
        SecureStorage.Default.Remove(TokenKey);
        await Task.CompletedTask;
    }
}
