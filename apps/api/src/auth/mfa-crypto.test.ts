import { describe, expect, it } from "vitest";
import { decryptTotpSecret, encryptTotpSecret, totpCode, verifyTotp } from "./mfa-crypto.js";

const TEST_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("TOTP et chiffrement MFA", () => {
  it("calcule un code compatible avec RFC 6238 et tolère un décalage d'une période", () => {
    const at = new Date("1970-01-01T00:00:59.000Z");
    expect(totpCode(RFC_SECRET, at)).toBe("287082");
    expect(verifyTotp(RFC_SECRET, "287082", new Date(at.getTime() + 30_000))).toBe(true);
    expect(verifyTotp(RFC_SECRET, "000000", at)).toBe(false);
  });

  it("chiffre le secret au repos et refuse une clé différente", () => {
    const encrypted = encryptTotpSecret(RFC_SECRET, TEST_KEY);
    expect(encrypted).not.toContain(RFC_SECRET);
    expect(decryptTotpSecret(encrypted, TEST_KEY)).toBe(RFC_SECRET);
    expect(() => decryptTotpSecret(encrypted, "f".repeat(64))).toThrow();
  });
});
