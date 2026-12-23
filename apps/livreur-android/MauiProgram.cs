using JarvisLivreur.Services;
using Microsoft.Extensions.Logging;

namespace JarvisLivreur;

public static class MauiProgram
{
    public static MauiApp CreateMauiApp()
    {
        var builder = MauiApp.CreateBuilder();
        builder.UseMauiApp<App>();
        builder.Services.AddSingleton<SessionStore>();

#if DEBUG
        builder.Logging.AddDebug();
#endif

        return builder.Build();
    }
}
