import { useCallback, useEffect, useState } from "react";
import { ApiError, api, newIdempotencyKey } from "../api/index.js";
import { useI18n } from "../i18n/index.js";
import { Button } from "../ui/Button.js";
import { Chip } from "../ui/Chip.js";
import { Field } from "../ui/Field.js";

export function Securite() {
  const { t } = useI18n();
  const [enabled, setEnabled] = useState(false);
  const [devices, setDevices] = useState<Awaited<ReturnType<typeof api.trustedDevices>>>([]);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<Awaited<ReturnType<typeof api.beginMfaSetup>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const [status, trusted] = await Promise.all([api.mfaStatus(), api.trustedDevices()]);
    setEnabled(status.enabled);
    setDevices(trusted);
  }, []);

  useEffect(() => {
    void refresh().catch(() => setError(t("security.load.error")));
  }, [refresh, t]);

  async function submit(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : t("config.reseau"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="carte" aria-labelledby="securite-titre">
      <div className="livreur__ligne">
        <h2 id="securite-titre">{t("security.title")}</h2>
        <Chip tone={enabled ? "ok" : "neutre"}>
          {enabled ? t("security.enabled") : t("security.disabled")}
        </Chip>
      </div>
      <p className="champ__aide">{t("security.description")}</p>
      {!enabled && !setup && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit(async () => setSetup(await api.beginMfaSetup(password, newIdempotencyKey())));
          }}
        >
          <Field
            label={t("security.password")}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <Button type="submit" disabled={busy}>
            {t("security.start")}
          </Button>
        </form>
      )}
      {setup && !enabled && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit(async () => {
              await api.enableMfa(code, newIdempotencyKey());
              setSetup(null);
              setCode("");
              setPassword("");
              await refresh();
            });
          }}
        >
          <p>{t("security.scan")}</p>
          <p className="champ__aide">{t("security.secret")}</p>
          <p>
            <code className="security__secret">{setup.secret}</code>
          </p>
          <p className="champ__aide security__uri">{setup.provisioningUri}</p>
          <Field
            label={t("security.code")}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
          />
          <Button type="submit" disabled={busy || code.length !== 6}>
            {t("security.confirm")}
          </Button>
          <Button variant="contour" disabled={busy} onClick={() => setSetup(null)}>
            {t("canal.annuler")}
          </Button>
        </form>
      )}
      {enabled && (
        <>
          <h3>{t("security.devices")}</h3>
          {devices.length === 0 ? (
            <p className="champ__aide">{t("security.devices.empty")}</p>
          ) : (
            <ul className="liste">
              {devices.map((device) => (
                <li key={device.id} className="livreur__ligne">
                  <span>
                    {device.label} · {new Date(device.lastSeenAt).toLocaleDateString()}
                  </span>
                  <Button
                    variant="contour"
                    disabled={busy}
                    onClick={() =>
                      void submit(async () => {
                        await api.revokeTrustedDevice(device.id, newIdempotencyKey());
                        await refresh();
                      })
                    }
                  >
                    {t("security.revoke")}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void submit(async () => {
                await api.disableMfa(password, code, newIdempotencyKey());
                setPassword("");
                setCode("");
                await refresh();
              });
            }}
          >
            <h3>{t("security.disable.title")}</h3>
            <Field
              label={t("security.password")}
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <Field
              label={t("security.code")}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            />
            <Button variant="contour" type="submit" disabled={busy || code.length !== 6}>
              {t("security.disable.action")}
            </Button>
          </form>
        </>
      )}
      {error && (
        <p className="connexion__erreur" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
