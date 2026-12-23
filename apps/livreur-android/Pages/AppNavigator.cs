namespace JarvisLivreur.Pages;

public static class AppNavigator
{
    public static void Show(Page page)
    {
        MainThread.BeginInvokeOnMainThread(() =>
        {
            var window = Application.Current?.Windows.FirstOrDefault();
            if (window is not null)
            {
                window.Page = page;
            }
        });
    }
}
