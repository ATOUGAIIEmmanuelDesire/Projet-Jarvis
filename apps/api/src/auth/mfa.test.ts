import { schema } from "@jarvis/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addUser, authGet, createTestApp, jsonPost, TEST_PASSWORD } from "../testing/db.js";
import { totpCode } from "./mfa-crypto.js";

describe("MFA du PDG", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  let secret = "";
  let pdgToken = "";

  beforeAll(async () => {
    t = await createTestApp();
    await addUser(t.deps, "pdg-mfa", ["admin"]);
    pdgToken = await t.tokenFor("pdg-mfa");
  });
  afterAll(() => t.close());

  it("active le TOTP et exige le second facteur avant de créer une session", async () => {
    const setup = await t.app.request(
      "/api/v1/auth/mfa/setup",
      jsonPost({ password: TEST_PASSWORD }, pdgToken),
    );
    expect(setup.status).toBe(200);
    const setupBody = (await setup.json()) as { secret: string; provisioningUri: string };
    secret = setupBody.secret;
    expect(setupBody.provisioningUri).toContain("otpauth://totp/");

    const enabled = await t.app.request(
      "/api/v1/auth/mfa/enable",
      jsonPost({ code: totpCode(secret, t.deps.now()) }, pdgToken),
    );
    expect(enabled.status).toBe(200);

    const login = await t.app.request(
      "/api/v1/auth/login",
      jsonPost({ username: "pdg-mfa", password: TEST_PASSWORD }),
    );
    const challenge = (await login.json()) as { mfaRequired: true; challengeToken: string };
    expect(challenge.mfaRequired).toBe(true);
    expect("token" in challenge).toBe(false);

    const verified = await t.app.request(
      "/api/v1/auth/login/mfa",
      jsonPost({
        challengeToken: challenge.challengeToken,
        code: totpCode(secret, t.deps.now()),
        rememberDevice: true,
        deviceLabel: "Test navigateur",
      }),
    );
    expect(verified.status).toBe(200);
    const session = (await verified.json()) as { token: string; trustedDeviceToken: string };
    expect(session.token).toBeTruthy();
    expect(session.trustedDeviceToken).toBeTruthy();

    const trustedLogin = await t.app.request(
      "/api/v1/auth/login",
      jsonPost({
        username: "pdg-mfa",
        password: TEST_PASSWORD,
        trustedDeviceToken: session.trustedDeviceToken,
      }),
    );
    expect(trustedLogin.status).toBe(200);
    expect(((await trustedLogin.json()) as { mfaRequired?: true }).mfaRequired).toBeUndefined();

    const devices = await t.app.request("/api/v1/auth/mfa/devices", authGet(pdgToken));
    const listed = (await devices.json()) as { id: string; label: string }[];
    expect(listed).toMatchObject([{ label: "Test navigateur" }]);
    expect(
      await t.app.request(`/api/v1/auth/mfa/devices/${listed[0]?.id}`, {
        method: "DELETE",
        headers: { authorization: `Bearer ${pdgToken}` },
      }),
    ).toMatchObject({ status: 200 });
  });

  it("verrouille le défi après cinq codes erronés", async () => {
    const login = await t.app.request(
      "/api/v1/auth/login",
      jsonPost({ username: "pdg-mfa", password: TEST_PASSWORD }),
    );
    const challenge = (await login.json()) as { challengeToken: string };
    for (let i = 0; i < 5; i++) {
      await t.app.request(
        "/api/v1/auth/login/mfa",
        jsonPost({ challengeToken: challenge.challengeToken, code: "000000" }),
      );
    }
    const retry = await t.app.request(
      "/api/v1/auth/login/mfa",
      jsonPost({ challengeToken: challenge.challengeToken, code: totpCode(secret, t.deps.now()) }),
    );
    expect(retry.status).toBe(401);
    expect(await t.deps.db.select().from(schema.mfaChallenges)).toHaveLength(0);
  });
});
