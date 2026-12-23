using JarvisLivreur.Models;
using JarvisLivreur.Services;

namespace JarvisLivreur.Pages;

public sealed class LoginPage : ContentPage
{
    private readonly SessionStore _sessions;
    private readonly Entry _username = new() { Placeholder = "Identifiant", ReturnType = ReturnType.Next };
    private readonly Entry _password = new()
    {
        Placeholder = "Mot de passe",
        IsPassword = true,
        ReturnType = ReturnType.Go,
    };
    private readonly Entry _mfaCode = new()
    {
        Placeholder = "Code de sécurité à 6 chiffres",
        Keyboard = Keyboard.Numeric,
        MaxLength = 6,
        IsVisible = false,
    };
    private readonly Label _message = new()
    {
        TextColor = UiTheme.DangerTexte,
        IsVisible = false,
        FontSize = 14,
    };
    private readonly View _mfaField;
    private readonly Button _submit = new()
    {
        Text = "Se connecter",
        BackgroundColor = UiTheme.Jaune,
        TextColor = UiTheme.Noir,
        BorderColor = UiTheme.Jaune,
        CornerRadius = 14,
        HeightRequest = 54,
        FontAttributes = FontAttributes.Bold,
    };

    private string? _challengeToken;
    private bool _restoreStarted;

    public LoginPage(SessionStore sessions)
    {
        _sessions = sessions;
        Title = "Connexion livreur";
        BackgroundColor = UiTheme.Creme;

        UiTheme.PrepareInput(_username);
        UiTheme.PrepareInput(_password);
        UiTheme.PrepareInput(_mfaCode);
        _username.IsSpellCheckEnabled = false;
        _username.IsTextPredictionEnabled = false;
        _password.IsSpellCheckEnabled = false;
        _password.IsTextPredictionEnabled = false;
        _mfaCode.IsTextPredictionEnabled = false;
        _mfaField = BuildField("Code de sécurité", _mfaCode);
        _mfaField.IsVisible = false;

        _submit.Clicked += OnSubmitClicked;

        var content = new VerticalStackLayout
        {
            Padding = new Thickness(24, 32, 24, 28),
            Spacing = 18,
            Children =
            {
                new Border
                {
                    BackgroundColor = UiTheme.Noir,
                    StrokeThickness = 0,
                    StrokeShape = new Microsoft.Maui.Controls.Shapes.RoundRectangle { CornerRadius = 20 },
                    Padding = new Thickness(18, 12),
                    HorizontalOptions = LayoutOptions.Start,
                    Content = new Label
                    {
                        Text = "JARVIS  /  COCOSAB",
                        TextColor = UiTheme.Jaune,
                        FontSize = 13,
                        FontAttributes = FontAttributes.Bold,
                        CharacterSpacing = 1.6,
                    },
                },
                new Label
                {
                    Text = "Votre tournée,\nclaire et simple.",
                    TextColor = UiTheme.Texte,
                    FontSize = 34,
                    FontAttributes = FontAttributes.Bold,
                    LineHeight = 0.95,
                },
                new Label
                {
                    Text = "Connectez-vous pour voir les livraisons qui vous sont confiées.",
                    TextColor = UiTheme.TexteDoux,
                    FontSize = 16,
                    LineBreakMode = LineBreakMode.WordWrap,
                },
                BuildField("Identifiant", _username),
                BuildField("Mot de passe", _password),
                _mfaField,
                _message,
                _submit,
                new Label
                {
                    Text = "Accès réservé au profil Livreur. Les comptes de gestion ne sont pas acceptés.",
                    TextColor = UiTheme.TexteDoux,
                    FontSize = 13,
                    HorizontalTextAlignment = TextAlignment.Center,
                },
            },
        };

        Content = new ScrollView { Content = content };
    }

    protected override async void OnAppearing()
    {
        base.OnAppearing();
        if (_restoreStarted)
        {
            return;
        }

        _restoreStarted = true;
        await RestoreSessionAsync();
    }

    private async Task RestoreSessionAsync()
    {
        var token = await _sessions.ReadTokenAsync();
        if (string.IsNullOrWhiteSpace(token))
        {
            return;
        }

        try
        {
            var address = await AutomaticApiAddress.ResolveAsync();
            var api = new JarvisApiClient(address);
            var user = await api.CurrentUserAsync(token);
            if (!IsDriver(user))
            {
                await _sessions.ClearTokenAsync();
                ShowMessage("Ce compte n'a pas le profil Livreur.");
                return;
            }

            AppNavigator.Show(new DeliveriesPage(_sessions, api, user, token));
        }
        catch (ApiException ex) when (ex.StatusCode == 401)
        {
            await _sessions.ClearTokenAsync();
            ShowMessage("Votre session a expiré. Connectez-vous à nouveau.");
        }
        catch (Exception)
        {
            AutomaticApiAddress.ForgetResolved();
            ShowMessage("Session sauvegardée, mais le serveur est momentanément injoignable. Réessayez dans un instant.");
        }
    }

    private async void OnSubmitClicked(object? sender, EventArgs e)
    {
        if (_submit.IsEnabled is false)
        {
            return;
        }

        HideMessage();
        _submit.IsEnabled = false;
        _submit.Text = "Connexion…";
        try
        {
            var address = await AutomaticApiAddress.ResolveAsync();
            var api = new JarvisApiClient(address);
            var response = _challengeToken is null
                ? await api.LoginAsync(_username.Text?.Trim() ?? "", _password.Text ?? "")
                : await api.CompleteMfaLoginAsync(_challengeToken, _mfaCode.Text?.Trim() ?? "");

            if (response.MfaRequired)
            {
                if (string.IsNullOrWhiteSpace(response.ChallengeToken))
                {
                    throw new InvalidOperationException("Le serveur n'a pas fourni le défi MFA.");
                }

                _challengeToken = response.ChallengeToken;
                _mfaField.IsVisible = true;
                _mfaCode.IsVisible = true;
                _submit.Text = "Valider le code";
                ShowMessage("Saisissez le code de sécurité de votre compte.", UiTheme.InfoTexte);
                return;
            }

            if (string.IsNullOrWhiteSpace(response.Token) || response.User is null)
            {
                throw new InvalidOperationException("La réponse du serveur ne contient pas de session valide.");
            }

            if (!IsDriver(response.User))
            {
                await api.LogoutAsync(response.Token);
                ShowMessage("Cette application est réservée aux comptes ayant uniquement le profil Livreur.");
                _challengeToken = null;
                _mfaField.IsVisible = false;
                _mfaCode.IsVisible = false;
                _submit.Text = "Se connecter";
                return;
            }

            await _sessions.SaveAsync(response.Token);
            AppNavigator.Show(new DeliveriesPage(_sessions, api, response.User, response.Token));
        }
        catch (ApiException ex)
        {
            ShowMessage(ex.Message);
        }
        catch (HttpRequestException)
        {
            AutomaticApiAddress.ForgetResolved();
            ShowMessage("Serveur injoignable. L'application cherche automatiquement le serveur : vérifiez que l'API est démarrée puis réessayez.");
        }
        catch (TaskCanceledException)
        {
            AutomaticApiAddress.ForgetResolved();
            ShowMessage("Le serveur ne répond pas. Réessayez lorsque le réseau sera disponible.");
        }
        catch (Exception ex)
        {
            ShowMessage(ex.Message);
        }
        finally
        {
            _submit.IsEnabled = true;
            if (_challengeToken is null)
            {
                _submit.Text = "Se connecter";
            }
            else if (_submit.Text != "Valider le code")
            {
                _submit.Text = "Valider le code";
            }
        }
    }

    private static bool IsDriver(SessionUser user) =>
        user.ActiveRole == "livreur" && user.Roles.Count == 1 && user.Roles[0] == "livreur";

    private static View BuildField(string label, Entry entry, string? helper = null)
    {
        var stack = new VerticalStackLayout { Spacing = 7 };
        stack.Children.Add(new Label
        {
            Text = label,
            TextColor = UiTheme.TexteSecondaire,
            FontSize = 14,
            FontAttributes = FontAttributes.Bold,
        });
        stack.Children.Add(new Border
        {
            BackgroundColor = Colors.White,
            Stroke = UiTheme.LigneChamp,
            StrokeThickness = 1,
            StrokeShape = new Microsoft.Maui.Controls.Shapes.RoundRectangle { CornerRadius = 13 },
            Padding = new Thickness(12, 2),
            Content = entry,
        });
        if (helper is not null)
        {
            stack.Children.Add(new Label { Text = helper, TextColor = UiTheme.TexteDoux, FontSize = 12 });
        }

        return stack;
    }

    private void ShowMessage(string text, Color? color = null)
    {
        _message.Text = text;
        _message.TextColor = color ?? UiTheme.DangerTexte;
        _message.IsVisible = true;
    }

    private void HideMessage()
    {
        _message.Text = "";
        _message.IsVisible = false;
    }
}
