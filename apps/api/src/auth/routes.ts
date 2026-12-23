import {
  accountRoles,
  loginInput,
  mfaCodeInput,
  mfaDisableInput,
  mfaLoginInput,
  mfaSetupInput,
  updateUserInput,
} from "@jarvis/shared";
import { Hono } from "hono";
import { z } from "zod";
import { type AppEnv, parse, parseJson } from "../http.js";
import { bearerToken, requireAuth, requirePermission } from "./middleware.js";
import {
  beginMfaSetup,
  completeMfaLogin,
  createUser,
  disableMfa,
  enableMfa,
  listTrustedDevices,
  login,
  logout,
  mfaStatus,
  revokeTrustedDevice,
} from "./service.js";
import { listUsers, updateUser } from "./users.js";

const createUserInput = z.object({
  username: z.string().trim().min(2).max(64),
  displayName: z.string().trim().min(1).max(120),
  password: z.string().min(8).max(200),
  roles: accountRoles,
  permissions: updateUserInput.shape.permissions,
});

export const authRoutes = new Hono<AppEnv>()
  .post("/login", async (c) => {
    const input = await parseJson(c, loginInput);
    return c.json(await login(c.get("deps"), input.username, input.password, input.trustedDeviceToken));
  })
  .post("/login/mfa", async (c) =>
    c.json(await completeMfaLogin(c.get("deps"), await parseJson(c, mfaLoginInput))),
  )
  .get("/mfa/status", requireAuth, requirePermission("user.manage"), async (c) =>
    c.json(await mfaStatus(c.get("deps"), c.get("user").id)),
  )
  .post("/mfa/setup", requireAuth, requirePermission("user.manage"), async (c) =>
    c.json(
      await beginMfaSetup(c.get("deps"), c.get("user").id, (await parseJson(c, mfaSetupInput)).password),
    ),
  )
  .post("/mfa/enable", requireAuth, requirePermission("user.manage"), async (c) =>
    c.json(await enableMfa(c.get("deps"), c.get("user").id, (await parseJson(c, mfaCodeInput)).code)),
  )
  .post("/mfa/disable", requireAuth, requirePermission("user.manage"), async (c) => {
    const input = await parseJson(c, mfaDisableInput);
    return c.json(await disableMfa(c.get("deps"), c.get("user").id, input.password, input.code));
  })
  .get("/mfa/devices", requireAuth, requirePermission("user.manage"), async (c) =>
    c.json(await listTrustedDevices(c.get("deps"), c.get("user").id)),
  )
  .delete("/mfa/devices/:id", requireAuth, requirePermission("user.manage"), async (c) =>
    c.json(await revokeTrustedDevice(c.get("deps"), c.get("user").id, parse(z.uuid(), c.req.param("id")))),
  )
  .post("/logout", requireAuth, async (c) => {
    const token = bearerToken(c.req.header("Authorization"));
    if (token) await logout(c.get("deps"), token);
    return c.body(null, 204);
  })
  .get("/me", requireAuth, (c) => c.json(c.get("user")))
  .get("/users", requireAuth, requirePermission("user.manage"), async (c) =>
    c.json(await listUsers(c.get("deps"))),
  )
  .patch("/users/:id", requireAuth, requirePermission("user.manage"), async (c) => {
    const input = await parseJson(c, updateUserInput);
    const userId = parse(z.uuid(), c.req.param("id"));
    return c.json(await updateUser(c.get("deps"), c.get("user").id, userId, input));
  })
  .post("/users", requireAuth, requirePermission("user.manage"), async (c) => {
    const input = await parseJson(c, createUserInput);
    return c.json(await createUser(c.get("deps"), input), 201);
  });
