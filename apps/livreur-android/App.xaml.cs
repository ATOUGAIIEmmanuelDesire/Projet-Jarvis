using JarvisLivreur.Pages;
using JarvisLivreur.Services;

namespace JarvisLivreur;

public partial class App : Application
{
    private readonly SessionStore _sessions;

    public App(SessionStore sessions)
    {
        _sessions = sessions;
        UserAppTheme = AppTheme.Light;
    }

    protected override Window CreateWindow(IActivationState? activationState)
    {
        return new Window(new LoginPage(_sessions));
    }
}
