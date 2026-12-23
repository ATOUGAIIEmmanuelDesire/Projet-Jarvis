import { type FormEvent, useState } from "react";
import { Link, Navigate } from "react-router";
import { ApiError } from "../api/index.js";
import { useI18n } from "../i18n/index.js";
import { LanguageSwitch } from "../i18n/LanguageSwitch.js";
import { Button } from "../ui/Button.js";
import { Field } from "../ui/Field.js";
import { EtatVide } from "../visuels/Illustration.js";
import { LogoJarvis } from "../visuels/LogoJarvis.js";
import { CLE_EXPIREE, useSession } from "./SessionProvider.js";

export function LoginPage() {
  const { t } = useI18n();
  const { session, login, completeMfaLogin } = useSession();
  const [identifiant, setIdentifiant] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [codeMfa, setCodeMfa] = useState("");
  const [rememberDevice, setRememberDevice] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [expiree] = useState(() => sessionStorage.getItem(CLE_EXPIREE) === "1");

  if (session) return <Navigate to="/" replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setEnvoi(true);
    setErreur(null);
    try {
      if (challengeToken) {
        await completeMfaLogin(challengeToken, codeMfa, rememberDevice);
      } else {
        const challenge = await login({ identifiant, motDePasse });
        if (challenge) setChallengeToken(challenge);
      }
      sessionStorage.removeItem(CLE_EXPIREE);
    } catch (e) {
      setErreur(
        e instanceof ApiError && e.status === 401
          ? challengeToken
            ? t("login.mfa.refuse")
            : t("login.refuse")
          : t("login.reseau"),
      );
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <main className="connexion">
      <form className="carte connexion__carte" onSubmit={submit}>
        <div className="connexion__marque">
          <LogoJarvis size={96} animee titre={t("visuel.jarvis")} />
          <h1 className="marque-jarvis__nom connexion__nom">{t("app.nom")}</h1>
          <p>{t("app.slogan")}</p>
        </div>
        {expiree && (
          <EtatVide
            genre="session"
            titre={t("session.expiree.titre")}
            texte={t("session.expiree.texte")}
            role="status"
          />
        )}
        {challengeToken ? (
          <>
            <p>{t("login.mfa.aide")}</p>
            <Field
              label={t("login.mfa.code")}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={codeMfa}
              onChange={(e) => setCodeMfa(e.target.value.replace(/\D/g, "").slice(0, 6))}
            />
            <label className="connexion__appareil">
              <input
                type="checkbox"
                checked={rememberDevice}
                onChange={(e) => setRememberDevice(e.target.checked)}
              />
              {t("login.mfa.appareil")}
            </label>
            <button
              type="button"
              className="connexion__retour"
              onClick={() => {
                setChallengeToken(null);
                setCodeMfa("");
                setErreur(null);
              }}
            >
              {t("login.mfa.recommencer")}
            </button>
          </>
        ) : (
          <>
            <Field
              label={t("login.identifiant")}
              autoComplete="username"
              required
              value={identifiant}
              onChange={(e) => setIdentifiant(e.target.value)}
            />
            <Field
              label={t("login.mdp")}
              type="password"
              autoComplete="current-password"
              required
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
            />
          </>
        )}
        {erreur && (
          <p role="alert" className="connexion__erreur">
            {erreur}
          </p>
        )}
        <Button type="submit" block disabled={envoi}>
          {challengeToken ? t("login.mfa.valider") : t("login.valider")}
        </Button>
        <LanguageSwitch />
        <Link to="/boutique">{t("boutique.titre")}</Link>
      </form>
    </main>
  );
}
