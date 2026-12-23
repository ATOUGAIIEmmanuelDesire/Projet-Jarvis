namespace JarvisLivreur.Services;

/// <summary>Jetons visuels repris de la PWA (tokens.css) pour garder une seule identité CocoSAB.</summary>
public static class UiTheme
{
    public static readonly Color Noir = Color.FromArgb("#111111");
    public static readonly Color Jaune = Color.FromArgb("#FFC20E");
    public static readonly Color OrClair = Color.FromArgb("#FFF1A8");
    public static readonly Color Braise = Color.FromArgb("#F07F00");
    public static readonly Color Creme = Color.FromArgb("#F6F4EC");
    public static readonly Color Blanc = Color.FromArgb("#FFFFFF");
    public static readonly Color Ligne = Color.FromArgb("#E3E0D5");
    public static readonly Color LigneChamp = Color.FromArgb("#8A8778");
    public static readonly Color Texte = Color.FromArgb("#111111");
    public static readonly Color TexteSecondaire = Color.FromArgb("#3A3A36");
    public static readonly Color TexteDoux = Color.FromArgb("#5F5E57");
    public static readonly Color NavigationTexte = Color.FromArgb("#E7E4D8");
    public static readonly Color PuceFond = Color.FromArgb("#EDEBE1");
    public static readonly Color AlerteFond = Color.FromArgb("#FFF1BF");
    public static readonly Color AlerteTexte = Color.FromArgb("#7A5800");
    public static readonly Color OkFond = Color.FromArgb("#DDF3E6");
    public static readonly Color OkTexte = Color.FromArgb("#17703F");
    public static readonly Color InfoFond = Color.FromArgb("#E1ECF9");
    public static readonly Color InfoTexte = Color.FromArgb("#1D4E89");
    public static readonly Color AttentionFond = Color.FromArgb("#FFE9D2");
    public static readonly Color AttentionTexte = Color.FromArgb("#9A4A00");
    public static readonly Color DangerFond = Color.FromArgb("#FBE0DE");
    public static readonly Color DangerTexte = Color.FromArgb("#A8201A");

    public static void PrepareInput(InputView input)
    {
        input.TextColor = Texte;
        input.PlaceholderColor = TexteDoux;
        input.BackgroundColor = Colors.Transparent;
    }
}
