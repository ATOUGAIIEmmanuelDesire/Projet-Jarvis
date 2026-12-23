using System.Globalization;
using JarvisLivreur.Models;
using JarvisLivreur.Services;
using Microsoft.Maui.ApplicationModel.Communication;

namespace JarvisLivreur.Pages;

public sealed class DeliveriesPage : ContentPage
{
  private readonly SessionStore _sessions;
  private readonly JarvisApiClient _api;
  private readonly SessionUser _user;
  private readonly string _token;
  private readonly VerticalStackLayout _cards = new() { Spacing = 14 };
  private List<DeliveryBrand> _brands = [];
  private readonly Label _message = new() { TextColor = UiTheme.DangerTexte, IsVisible = false, FontSize = 14 };
  private readonly Label _count = new() { TextColor = UiTheme.TexteSecondaire, FontSize = 14 };
  private readonly Button _refreshButton = new()
  {
    Text = "Actualiser",
    BackgroundColor = Colors.White,
    TextColor = UiTheme.Noir,
    BorderColor = UiTheme.Ligne,
    BorderWidth = 1,
    CornerRadius = 13,
    HeightRequest = 48,
    HorizontalOptions = LayoutOptions.Fill,
  };

  private RefreshView? _refreshView;
  private bool _working;

  public DeliveriesPage(SessionStore sessions, JarvisApiClient api, SessionUser user, string token)
  {
    _sessions = sessions;
    _api = api;
    _user = user;
    _token = token;
    Title = "Ma tournée";
    BackgroundColor = UiTheme.Creme;

    var logout = new Button
    {
      Text = "Quitter",
      BackgroundColor = Colors.Transparent,
      TextColor = UiTheme.Jaune,
      FontAttributes = FontAttributes.Bold,
      Padding = new Thickness(8, 6),
    };
    logout.Clicked += OnLogoutClicked;
    _refreshButton.Clicked += async (_, _) => await RefreshAsync();

    var header = new Border
    {
      BackgroundColor = UiTheme.Noir,
      StrokeThickness = 0,
      StrokeShape = new Microsoft.Maui.Controls.Shapes.RoundRectangle { CornerRadius = 18 },
      Padding = new Thickness(18, 16),
      Content = new VerticalStackLayout
      {
        Spacing = 10,
        Children =
        {
          new Grid
          {
            ColumnDefinitions =
            {
              new ColumnDefinition(GridLength.Star),
              new ColumnDefinition(GridLength.Auto),
            },
            Children =
            {
              new Label
              {
                Text = "JARVIS  /  LIVREUR",
                TextColor = UiTheme.Jaune,
                FontSize = 12,
                FontAttributes = FontAttributes.Bold,
                CharacterSpacing = 1.5,
                VerticalOptions = LayoutOptions.Center,
              },
              logout,
            },
          },
          new Label
          {
            Text = $"Bonjour, {_user.DisplayName}",
            TextColor = UiTheme.Blanc,
            FontSize = 28,
            FontAttributes = FontAttributes.Bold,
            LineBreakMode = LineBreakMode.TailTruncation,
          },
          new Label
          {
            Text = "Voici les livraisons qui vous sont confiées aujourd'hui.",
            TextColor = UiTheme.NavigationTexte,
            FontSize = 15,
          },
        },
      },
    };

    var actions = new VerticalStackLayout
    {
      Spacing = 10,
      Children = { _count, _refreshButton, _message },
    };

    _cards.Children.Add(new Label
    {
      Text = "VOTRE TOURNÉE",
      TextColor = UiTheme.TexteDoux,
      FontSize = 12,
      FontAttributes = FontAttributes.Bold,
      CharacterSpacing = 1.3,
      Margin = new Thickness(0, 8, 0, 0),
    });

    var pageContent = new VerticalStackLayout
    {
      Padding = new Thickness(20, 18, 20, 28),
      Spacing = 16,
      Children = { header, actions, _cards },
    };
    _refreshView = new RefreshView
    {
      Content = new ScrollView { Content = pageContent },
      RefreshColor = UiTheme.Noir,
    };
    _refreshView.Refreshing += async (_, _) => await RefreshAsync();
    Content = _refreshView;
  }

  protected override async void OnAppearing()
  {
    base.OnAppearing();
    if (_cards.Children.Count <= 1)
    {
      await RefreshAsync();
    }
  }

  private async Task RefreshAsync()
  {
    if (_working)
    {
      if (_refreshView is not null)
      {
        _refreshView.IsRefreshing = false;
      }

      return;
    }

    _working = true;
    _refreshButton.IsEnabled = false;
    HideMessage();
    try
    {
      var deliveries = await _api.GetDeliveriesAsync(_token);
      if (deliveries.Any(delivery => delivery.Lines.Any(line => line.Kind == "gas")))
      {
        try
        {
          _brands = await _api.GetBrandsAsync(_token);
        }
        catch (ApiException ex) when (ex.StatusCode != 401)
        {
          _brands = [];
        }
        catch (HttpRequestException)
        {
          _brands = [];
        }
        catch (TaskCanceledException)
        {
          _brands = [];
        }
      }

      _cards.Children.Clear();
      _cards.Children.Add(new Label
      {
        Text = "VOTRE TOURNÉE",
        TextColor = UiTheme.TexteDoux,
        FontSize = 12,
        FontAttributes = FontAttributes.Bold,
        CharacterSpacing = 1.3,
        Margin = new Thickness(0, 8, 0, 0),
      });

      _count.Text = deliveries.Count == 1
          ? "1 livraison aujourd'hui"
          : $"{deliveries.Count} livraisons aujourd'hui";

      if (deliveries.Count == 0)
      {
        _cards.Children.Add(BuildEmptyState());
      }
      else
      {
        foreach (var delivery in deliveries)
        {
          _cards.Children.Add(BuildDeliveryCard(delivery));
        }
      }
    }
    catch (ApiException ex) when (ex.StatusCode == 401)
    {
      await _sessions.ClearTokenAsync();
      AppNavigator.Show(new LoginPage(_sessions));
    }
    catch (Exception ex)
    {
      ShowMessage(ex is ApiException
          ? ex.Message
          : "Impossible de joindre le serveur. Vérifiez le réseau puis actualisez.");
    }
    finally
    {
      _working = false;
      _refreshButton.IsEnabled = true;
      if (_refreshView is not null)
      {
        _refreshView.IsRefreshing = false;
      }
    }
  }

  private View BuildDeliveryCard(Delivery delivery)
  {
    var card = new VerticalStackLayout { Spacing = 12 };
    var top = new Grid
    {
      ColumnDefinitions =
            {
                new ColumnDefinition(GridLength.Star),
                new ColumnDefinition(GridLength.Auto),
            },
    };
    top.Add(new Label
    {
      Text = delivery.Number,
      TextColor = UiTheme.Texte,
      FontSize = 16,
      FontAttributes = FontAttributes.Bold,
      VerticalOptions = LayoutOptions.Center,
    });
    top.Add(BuildStatusBadge(delivery.Status), 1, 0);
    card.Children.Add(top);
    card.Children.Add(new Label
    {
      Text = delivery.CustomerName,
      TextColor = UiTheme.Noir,
      FontSize = 21,
      FontAttributes = FontAttributes.Bold,
    });

    var address = string.Join(" · ", new[] { delivery.NeighbourhoodName, delivery.Landmark }
        .Where(part => !string.IsNullOrWhiteSpace(part)));
    if (!string.IsNullOrWhiteSpace(address))
    {
      card.Children.Add(new Label { Text = address, TextColor = UiTheme.TexteDoux, FontSize = 14 });
    }

    var lines = new VerticalStackLayout { Spacing = 5 };
    foreach (var line in delivery.Lines)
    {
      lines.Children.Add(new Label
      {
        Text = $"{line.Label}  ×  {line.Quantity}",
        TextColor = UiTheme.Texte,
        FontSize = 15,
      });
    }

    card.Children.Add(lines);
    card.Children.Add(new Label
    {
      Text = $"{Money(delivery.Total)}  ·  {PaymentLabel(delivery.PaymentMethod)}",
      TextColor = UiTheme.Texte,
      FontSize = 15,
      FontAttributes = FontAttributes.Bold,
    });

    if (delivery.PaymentMethod != "cash")
    {
      card.Children.Add(new Label
      {
        Text = delivery.PaymentConfirmed
              ? "Paiement mobile confirmé par la boutique"
              : "Paiement mobile non confirmé : encaissez en espèces",
        TextColor = delivery.PaymentConfirmed ? UiTheme.OkTexte : UiTheme.DangerTexte,
        FontSize = 13,
      });
    }

    if (!string.IsNullOrWhiteSpace(delivery.ProblemNote) && delivery.Status == "problem")
    {
      card.Children.Add(new Label { Text = delivery.ProblemNote, TextColor = UiTheme.DangerTexte, FontSize = 14 });
    }

    var contact = new HorizontalStackLayout { Spacing = 10 };
    var call = MakeButton("Appeler", Colors.White, UiTheme.Noir, UiTheme.Ligne);
    call.Clicked += (_, _) =>
    {
      try
      {
        PhoneDialer.Default.Open(delivery.Phone);
      }
      catch (Exception)
      {
        ShowMessage("Impossible d'ouvrir l'application téléphone.");
      }
    };
    contact.Children.Add(call);

    if (delivery.Latitude is not null && delivery.Longitude is not null)
    {
      var map = MakeButton("Ouvrir la carte", Colors.White, UiTheme.Noir, UiTheme.Ligne);
      map.Clicked += async (_, _) =>
      {
        var latitude = delivery.Latitude.Value.ToString(CultureInfo.InvariantCulture);
        var longitude = delivery.Longitude.Value.ToString(CultureInfo.InvariantCulture);
        var url = $"https://www.openstreetmap.org/?mlat={latitude}&mlon={longitude}&zoom=17";
        try
        {
          await Launcher.Default.OpenAsync(new Uri(url));
        }
        catch (Exception)
        {
          ShowMessage("Impossible d'ouvrir l'application de cartographie.");
        }
      };
      contact.Children.Add(map);
    }

    card.Children.Add(contact);

    if (delivery.Status is "validated" or "problem")
    {
      var start = MakeButton("Partir en livraison", UiTheme.Noir, UiTheme.Jaune);
      start.Clicked += async (_, _) => await RunDeliveryActionAsync(
          () => _api.DepartAsync(_token, delivery.Id));
      card.Children.Add(start);

      if (delivery.Status != "problem")
      {
        AddProblemForm(card, delivery);
      }
    }
    else if (delivery.Status == "out_for_delivery")
    {
      AddFinishForm(card, delivery);
      AddProblemForm(card, delivery);
    }

    return new Border
    {
      BackgroundColor = Colors.White,
      Stroke = UiTheme.Ligne,
      StrokeThickness = 1,
      StrokeShape = new Microsoft.Maui.Controls.Shapes.RoundRectangle { CornerRadius = 20 },
      Padding = new Thickness(17),
      Content = card,
    };
  }

  private View BuildStatusBadge(string status)
  {
    var (label, background, foreground) = status switch
    {
      "validated" => ("À partir", UiTheme.AttentionFond, UiTheme.AttentionTexte),
      "out_for_delivery" => ("En tournée", UiTheme.InfoFond, UiTheme.InfoTexte),
      "delivered" => ("Livrée", UiTheme.OkFond, UiTheme.OkTexte),
      "problem" => ("À reprendre", UiTheme.DangerFond, UiTheme.DangerTexte),
      _ => (status, UiTheme.Creme, UiTheme.TexteDoux),
    };
    return new Border
    {
      BackgroundColor = background,
      StrokeThickness = 0,
      StrokeShape = new Microsoft.Maui.Controls.Shapes.RoundRectangle { CornerRadius = 20 },
      Padding = new Thickness(11, 6),
      Content = new Label
      {
        Text = label,
        TextColor = foreground,
        FontSize = 12,
        FontAttributes = FontAttributes.Bold,
      },
    };
  }

  private View BuildEmptyState() =>
      new Border
      {
        BackgroundColor = Colors.White,
        Stroke = UiTheme.Ligne,
        StrokeThickness = 1,
        StrokeShape = new Microsoft.Maui.Controls.Shapes.RoundRectangle { CornerRadius = 20 },
        Padding = new Thickness(22),
        Content = new VerticalStackLayout
        {
          Spacing = 8,
          Children =
              {
                    new Label { Text = "Rien à livrer pour l'instant", TextColor = UiTheme.Texte, FontSize = 18, FontAttributes = FontAttributes.Bold },
                    new Label { Text = "Votre tournée apparaîtra ici dès qu'une commande vous sera confiée.", TextColor = UiTheme.TexteDoux, FontSize = 14 },
              },
        },
      };

  private void AddFinishForm(VerticalStackLayout card, Delivery delivery)
  {
    var gasInOrder = delivery.Lines.Any(line => line.Kind == "gas");
    var allowedPayments = delivery.PaymentMethod != "cash" && delivery.PaymentConfirmed
        ? new[] { new PaymentOption(delivery.PaymentMethod, PaymentLabel(delivery.PaymentMethod)), new PaymentOption("cash", "Espèces") }
        : new[] { new PaymentOption("cash", "Espèces") };
    var code = new Entry
    {
      Placeholder = "Code client à 4 chiffres",
      Keyboard = Keyboard.Numeric,
      MaxLength = 4,
    };
    UiTheme.PrepareInput(code);
    var returnedBrandPickers = new Dictionary<int, (Picker Picker, string ExpectedBrandId)>();
    if (_brands.Count > 0)
    {
      foreach (var (line, index) in delivery.Lines.Select((line, index) => (line, index)))
      {
        if (line.Kind != "gas")
        {
          continue;
        }

        var expectedBrandId = line.ReturnedBrandId ?? line.BrandId ?? "";
        var options = _brands
            .Where(brand => brand.Active || brand.Id == expectedBrandId)
            .ToList();
        if (options.Count == 0)
        {
          continue;
        }

        var picker = new Picker
        {
          Title = $"Marque du vide - {line.Label}",
          ItemsSource = options,
          ItemDisplayBinding = new Binding(nameof(DeliveryBrand.Name)),
          SelectedIndex = Math.Max(0, options.FindIndex(brand => brand.Id == expectedBrandId)),
          TextColor = UiTheme.Texte,
          TitleColor = UiTheme.TexteDoux,
        };
        returnedBrandPickers[index] = (picker, expectedBrandId);
      }
    }

    var payment = new Picker
    {
      Title = "Mode de paiement encaissé",
      ItemsSource = allowedPayments,
      ItemDisplayBinding = new Binding(nameof(PaymentOption.Label)),
      SelectedIndex = 0,
      TextColor = UiTheme.Texte,
      TitleColor = UiTheme.TexteDoux,
    };
    var cashCollected = new Switch { IsToggled = false, OnColor = UiTheme.Jaune, ThumbColor = UiTheme.Noir };
    var emptyReturned = new Switch { IsToggled = false, IsVisible = gasInOrder, OnColor = UiTheme.Jaune, ThumbColor = UiTheme.Noir };
    var error = new Label { TextColor = UiTheme.DangerTexte, IsVisible = false, FontSize = 13 };
    var submit = MakeButton("Confirmer la remise", UiTheme.Jaune, UiTheme.Noir);

    var form = new VerticalStackLayout
    {
      Spacing = 10,
      Margin = new Thickness(0, 6, 0, 0),
      Children =
            {
                new Label { Text = "CONFIRMER LA REMISE", TextColor = UiTheme.Noir, FontSize = 12, FontAttributes = FontAttributes.Bold, CharacterSpacing = 1 },
                FramedInput(code),
                FramedInput(payment),
            },
    };
    foreach (var (picker, _) in returnedBrandPickers.Values)
    {
      form.Children.Add(FramedInput(picker));
    }

    if (delivery.PaymentMethod != "cash" && !delivery.PaymentConfirmed)
    {
      form.Children.Add(new Label
      {
        Text = "Le paiement mobile n'est pas confirmé. Demandez un règlement en espèces.",
        TextColor = UiTheme.DangerTexte,
        FontSize = 13,
      });
    }

    if (allowedPayments.Any(option => option.Method == "cash"))
    {
      form.Children.Add(BuildSwitchRow("J'ai encaissé les espèces", cashCollected));
    }

    if (gasInOrder)
    {
      form.Children.Add(BuildSwitchRow("J'ai récupéré les bouteilles vides", emptyReturned));
    }

    form.Children.Add(error);
    form.Children.Add(submit);
    card.Children.Add(form);

    bool CanSubmit()
    {
      var selected = payment.SelectedItem as PaymentOption;
      var validCode = code.Text?.Trim() is { Length: 4 } value && value.All(char.IsDigit);
      var cashIsConfirmed = selected?.Method != "cash" || cashCollected.IsToggled;
      return validCode && cashIsConfirmed && (!gasInOrder || emptyReturned.IsToggled) && !_working;
    }

    void UpdateButton(object? sender, EventArgs args) => submit.IsEnabled = CanSubmit();
    code.TextChanged += UpdateButton;
    payment.SelectedIndexChanged += UpdateButton;
    cashCollected.Toggled += UpdateButton;
    emptyReturned.Toggled += UpdateButton;
    submit.IsEnabled = CanSubmit();

    submit.Clicked += async (_, _) =>
    {
      var selected = payment.SelectedItem as PaymentOption;
      if (selected is null || !CanSubmit())
      {
        return;
      }

      error.IsVisible = false;
      try
      {
        await RunDeliveryActionAsync(() => _api.MarkDeliveredAsync(
                _token,
                delivery.Id,
                new CompleteDeliveryRequest
                {
                  Code = code.Text?.Trim() ?? "",
                  PaymentMethod = selected.Method,
                  ReturnedEmpties = returnedBrandPickers
                        .Select(pair =>
                        {
                          var (picker, expectedBrandId) = pair.Value;
                          return picker.SelectedItem is DeliveryBrand brand && brand.Id != expectedBrandId
                                  ? new ReturnedEmpty { Line = pair.Key, ReturnedBrandId = brand.Id }
                                  : null;
                        })
                        .OfType<ReturnedEmpty>()
                        .ToList(),
                }));
      }
      catch (Exception ex)
      {
        error.Text = ex.Message;
        error.IsVisible = true;
      }
    };
  }

  private void AddProblemForm(VerticalStackLayout card, Delivery delivery)
  {
    var note = new Editor
    {
      Placeholder = "Expliquez brièvement le problème (au moins 3 caractères)",
      AutoSize = EditorAutoSizeOption.TextChanges,
      MaxLength = 300,
      MinimumHeightRequest = 72,
    };
    UiTheme.PrepareInput(note);
    var error = new Label { TextColor = UiTheme.DangerTexte, IsVisible = false, FontSize = 13 };
    var submit = MakeButton("Signaler un problème", Colors.White, UiTheme.DangerTexte, Color.FromArgb("#E8C5C0"));
    submit.Clicked += async (_, _) =>
    {
      var message = note.Text?.Trim() ?? "";
      if (message.Length < 3 || _working)
      {
        error.Text = "Ajoutez une note d'au moins 3 caractères.";
        error.IsVisible = true;
        return;
      }

      error.IsVisible = false;
      try
      {
        await RunDeliveryActionAsync(() => _api.ReportProblemAsync(_token, delivery.Id, message));
      }
      catch (Exception ex)
      {
        error.Text = ex.Message;
        error.IsVisible = true;
      }
    };
    card.Children.Add(new VerticalStackLayout
    {
      Spacing = 8,
      Margin = new Thickness(0, 0, 0, 2),
      Children = { FramedInput(note), error, submit },
    });
  }

  private async Task RunDeliveryActionAsync(Func<Task<Delivery>> action)
  {
    if (_working)
    {
      return;
    }

    _working = true;
    _refreshButton.IsEnabled = false;
    HideMessage();
    try
    {
      await action();
      _working = false;
      await RefreshAsync();
    }
    catch (ApiException ex) when (ex.StatusCode == 401)
    {
      await _sessions.ClearTokenAsync();
      AppNavigator.Show(new LoginPage(_sessions));
    }
    catch (Exception ex)
    {
      ShowMessage(ex is ApiException
          ? ex.Message
          : "Action non envoyée. Rétablissez le réseau puis actualisez avant de réessayer.");
    }
    finally
    {
      _working = false;
      _refreshButton.IsEnabled = true;
    }
  }

  private static View FramedInput(View input) =>
      new Border
      {
        BackgroundColor = Colors.White,
        Stroke = UiTheme.LigneChamp,
        StrokeThickness = 1,
        StrokeShape = new Microsoft.Maui.Controls.Shapes.RoundRectangle { CornerRadius = 12 },
        Padding = new Thickness(12, 1),
        Content = input,
      };

  private static View BuildSwitchRow(string label, Switch toggle) =>
      new Grid
      {
        ColumnDefinitions =
          {
                new ColumnDefinition(GridLength.Star),
                new ColumnDefinition(GridLength.Auto),
          },
        Children =
          {
                new Label { Text = label, TextColor = UiTheme.Texte, FontSize = 14, VerticalOptions = LayoutOptions.Center },
                toggle,
          },
      };

  private static Button MakeButton(string text, Color background, Color foreground, Color? border = null) =>
      new()
      {
        Text = text,
        BackgroundColor = background,
        TextColor = foreground,
        BorderColor = border ?? background,
        BorderWidth = border is null ? 0 : 1,
        CornerRadius = 13,
        HeightRequest = 48,
        FontAttributes = FontAttributes.Bold,
        HorizontalOptions = LayoutOptions.Fill,
      };

  private async void OnLogoutClicked(object? sender, EventArgs e)
  {
    try
    {
      await _api.LogoutAsync(_token);
    }
    catch (Exception)
    {
      // La session locale est supprimée même si le réseau est indisponible.
    }

    await _sessions.ClearTokenAsync();
    AppNavigator.Show(new LoginPage(_sessions));
  }

  private void ShowMessage(string text)
  {
    _message.Text = text;
    _message.IsVisible = true;
  }

  private void HideMessage()
  {
    _message.Text = "";
    _message.IsVisible = false;
  }

  private static string PaymentLabel(string method) => method switch
  {
    "cash" => "Espèces",
    "orange_money" => "Orange Money",
    "momo" => "MoMo",
    _ => method,
  };

  private static string Money(int amount) =>
      $"{amount.ToString("N0", CultureInfo.GetCultureInfo("fr-FR"))} FCFA";

  private sealed record PaymentOption(string Method, string Label);
}
