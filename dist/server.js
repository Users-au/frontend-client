var v = (r) => {
  throw TypeError(r);
};
var T = (r, e, t) => e.has(r) || v("Cannot " + t);
var i = (r, e, t) => (T(r, e, "read from private field"), t ? t.call(r) : e.get(r)), w = (r, e, t) => e.has(r) ? v("Cannot add the same private member more than once") : e instanceof WeakSet ? e.add(r) : e.set(r, t), m = (r, e, t, s) => (T(r, e, "write to private field"), s ? s.call(r, t) : e.set(r, t), t);
class p extends Error {
  constructor(e, t, s, n) {
    super(`Users.au user management request failed (HTTP ${e}).`), this.status = e, this.errorCode = t, this.retryAfter = s, this.invitationStatus = n, this.name = "UserManagementError";
  }
}
const U = "/api/management/v1/users", E = "/api/management/v1/roles";
function _(r) {
  return r !== null && typeof r == "object" ? r : {};
}
function P(r) {
  switch (r) {
    case "invitation_sent":
    case "invitation_blocked":
    case "invitation_throttled":
    case "invitation_failed":
      return r;
  }
}
function h(r) {
  if (!/^[0-9]+$/.test(r)) throw new TypeError("A Users.au user ID must be a decimal string.");
  return `${U}/${r}`;
}
var c, y, f, u;
class k {
  constructor(e) {
    w(this, c);
    w(this, y);
    w(this, f);
    w(this, u, /* @__PURE__ */ new Map());
    if (typeof window < "u") throw new Error("Users.au user management requires a server.");
    try {
      m(this, c, new URL(e.host));
    } catch {
      throw new Error("A valid HTTPS Users.au origin is required.");
    }
    if (i(this, c).protocol !== "https:" || i(this, c).username || i(this, c).password || i(this, c).pathname !== "/" || i(this, c).search || i(this, c).hash || !e.clientId || !e.clientSecret)
      throw new Error("An HTTPS Users.au origin and server application credentials are required.");
    m(this, y, e.clientId), m(this, f, e.clientSecret);
  }
  listUsers(e = {}) {
    const t = new URLSearchParams();
    for (const [s, n] of Object.entries(e))
      n !== void 0 && t.set(s, String(n));
    return this.request("users:read", "GET", `${U}?${t}`, 200);
  }
  async getUser(e) {
    return (await this.request("users:read", "GET", h(e), 200)).data;
  }
  updateUser(e, t) {
    return this.request("users:write", "PATCH", h(e), 204, t);
  }
  blockUser(e) {
    return this.request("users:block", "POST", `${h(e)}/block`, 204);
  }
  unblockUser(e) {
    return this.request("users:block", "POST", `${h(e)}/unblock`, 204);
  }
  /** Ends the user's Users.au sessions and revokes their tokens without blocking them. */
  signOutUser(e) {
    return this.request("users:block", "DELETE", `${h(e)}/sessions`, 204);
  }
  /** Deletes the user permanently. This cannot be undone. */
  deleteUser(e) {
    return this.request("users:delete", "DELETE", h(e), 204);
  }
  /** The roles a user of this project can have. */
  async listRoles() {
    return (await this.request("users:read", "GET", E, 200)).data;
  }
  /** Replaces the user's roles with these role keys. An empty list takes all of them away. */
  setUserRoles(e, t) {
    return this.request("users:roles", "PUT", `${h(e)}/roles`, 204, { roles: t });
  }
  /** The user's sign-ins and failed sign-in attempts, newest first. */
  listSignIns(e, t = {}) {
    const s = new URLSearchParams();
    for (const [n, a] of Object.entries(t))
      a !== void 0 && s.set(n, String(a));
    return this.request("users:read", "GET", `${h(e)}/sign-ins?${s}`, 200);
  }
  inviteUser(e) {
    return this.request("users:invite", "POST", U, 201, e);
  }
  resendInvitation(e) {
    return this.request("users:invite", "POST", `${h(e)}/invitations`, 200);
  }
  async grant(e) {
    const t = i(this, u).get(e);
    if (t) {
      const n = await t;
      if (n.validUntil > Date.now()) return n;
      if (i(this, u).get(e) !== t) return this.grant(e);
    }
    const s = this.issue(e);
    i(this, u).set(e, s);
    try {
      return await s;
    } catch (n) {
      throw i(this, u).get(e) === s && i(this, u).delete(e), n;
    }
  }
  async issue(e) {
    const t = await this.send("/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: i(this, y),
        client_secret: i(this, f),
        scope: e
      })
    }), s = _(await this.readJson(t, 200));
    if (typeof s.access_token != "string" || !/^[A-Za-z0-9._~+/=-]+$/.test(s.access_token) || typeof s.token_type != "string" || s.token_type.toLowerCase() !== "bearer" || typeof s.expires_in != "number" || !Number.isSafeInteger(s.expires_in) || s.expires_in <= 0)
      throw new p(502);
    const n = Math.min(s.expires_in, 3600);
    return { accessToken: s.access_token, validUntil: Date.now() + (n - Math.min(30, n / 2)) * 1e3 };
  }
  async request(e, t, s, n, a) {
    const g = (o) => this.send(s, {
      method: t,
      headers: { Authorization: `Bearer ${o.accessToken}`, ...a === void 0 ? {} : { "Content-Type": "application/json" } },
      body: a === void 0 ? void 0 : JSON.stringify(a)
    }), l = await this.grant(e);
    try {
      return await this.readJson(await g(l), n);
    } catch (o) {
      if (!(o instanceof p) || o.status !== 401 || o.errorCode !== "invalid_token") throw o;
      const d = i(this, u).get(e);
      return d && await d === l && i(this, u).get(e) === d && i(this, u).delete(e), this.readJson(await g(await this.grant(e)), n);
    }
  }
  async readJson(e, t) {
    if (e.status === t && t === 204) return;
    let s;
    try {
      s = await e.json();
    } catch {
    }
    if (e.status === t) {
      if (s && typeof s == "object") return s;
      throw new p(502);
    }
    const n = _(s);
    throw new p(
      e.status,
      typeof n.error == "string" && /^[a-z_]+$/.test(n.error) ? n.error : void 0,
      e.headers.get("Retry-After") ?? void 0,
      P(n.invitation_status)
    );
  }
  async send(e, t) {
    try {
      return await fetch(new URL(e, i(this, c)), {
        ...t,
        headers: { Accept: "application/json", ...t.headers },
        redirect: "error",
        credentials: "omit",
        cache: "no-store",
        signal: AbortSignal.timeout(15e3)
      });
    } catch {
      throw new p(503);
    }
  }
}
c = new WeakMap(), y = new WeakMap(), f = new WeakMap(), u = new WeakMap();
async function q(r, e, t, s, n) {
  if (typeof window < "u") throw new Error("Confidential Users.au requests require a server.");
  let a;
  try {
    a = new URL(r.host);
  } catch {
    throw new Error("A valid HTTPS Users.au origin is required.");
  }
  if (a.protocol !== "https:" || a.username || a.password || a.search || a.hash || a.pathname !== "/" || !r.clientId || !r.clientSecret) throw new Error("A valid HTTPS Users.au origin and client credentials are required.");
  const g = Array.from(new TextEncoder().encode(`${r.clientId}:${r.clientSecret}`), (b) => String.fromCharCode(b)).join("");
  let l;
  try {
    l = await fetch(new URL(e, a), {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.timeout(15e3),
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", Authorization: `Basic ${btoa(g)}` },
      body: new URLSearchParams({ ...s, client_id: r.clientId, context: JSON.stringify(n) })
    });
  } catch {
    throw new Error("Users.au is temporarily unavailable.");
  }
  let o;
  try {
    o = await l.json();
  } catch {
    throw new Error("Users.au rejected the pushed request.");
  }
  const d = o && typeof o == "object" && "request_uri" in o ? o.request_uri : null;
  if (l.status !== 201 || typeof d != "string" || !/^urn:ietf:params:oauth:request_uri:[A-Za-z0-9_-]{43,128}$/.test(d))
    throw new Error("Users.au rejected the pushed request.");
  const S = new URL(t, a);
  return S.search = new URLSearchParams({ client_id: r.clientId, request_uri: d }).toString(), S.toString();
}
function A(r, e, t) {
  return q(r, "/oauth/par", "/oauth/authorize", {
    ...e,
    scope: e.scope ?? "openid profile email",
    response_type: "code",
    code_challenge_method: "S256"
  }, t);
}
function j(r, e, t) {
  return q(r, "/oauth/context", `/${e}`, { purpose: e }, t);
}
export {
  k as UserManagementClient,
  p as UserManagementError,
  j as createApplicationContextUrl,
  A as createPushedAuthorizationUrl
};
//# sourceMappingURL=server.js.map
