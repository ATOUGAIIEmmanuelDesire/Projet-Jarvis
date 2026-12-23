import { describe, expect, it } from "vitest";
import { can } from "./permissions.js";

describe("droits personnalisés", () => {
  it("conserve les droits du profil par défaut", () => {
    expect(can("gerant", "cash.write")).toBe(true);
    expect(can("livreur", "cash.write")).toBe(false);
  });

  it("permet au PDG de bloquer ou d'accorder un droit compte par compte", () => {
    expect(can("gerant", "cash.write", { "cash.write": false })).toBe(false);
    expect(can("gerant", "inventory.validate", { "inventory.validate": true })).toBe(true);
    expect(can("livreur", "order.read", { "order.read": true })).toBe(false);
    expect(can("gerant", "user.manage", { "user.manage": true })).toBe(false);
    expect(can("admin", "user.manage", { "user.manage": false })).toBe(true);
  });
});
