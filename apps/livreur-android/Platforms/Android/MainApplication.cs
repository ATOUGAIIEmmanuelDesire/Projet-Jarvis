using Android.App;
using Android.Runtime;

namespace JarvisLivreur;

#if DEBUG
[Application(AllowBackup = false, UsesCleartextTraffic = true)]
#else
[Application(AllowBackup = false, UsesCleartextTraffic = false)]
#endif
public class MainApplication : MauiApplication
{
	public MainApplication(IntPtr handle, JniHandleOwnership ownership)
		: base(handle, ownership)
	{
	}

	protected override MauiApp CreateMauiApp() => MauiProgram.CreateMauiApp();
}
