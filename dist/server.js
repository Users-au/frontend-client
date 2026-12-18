var S = (t) => {
  throw TypeError(t);
};
var v = (t, e, r) => e.has(t) || S("Cannot " + r);
var s = (t, e, r) => (v(t, e, "read from private field"), r ? r.call(t) : e.get(t)), l = (t, e, r) => e.has(t) ? S("Cannot add the same private member more than once") : e instanceof WeakSet ? e.add(t) : e.set(t, r), g = (t, e, r, n) => (v(t, e, "write to private field"), n ? n.call(t, r) : e.set(t, r), r);
class w extends Error {
  constructor(e, r, n, i) {
    super(`Users.au user management request failed (HTTP ${e}).`), this.status = e, this.errorCode = r, this.retryAfter = n, this.invitationStatus = i, this.name = "UserManagementError";
  }
}
const U = "/api/management/v1/users";
function T(t) {
  return t !== null && typeof t == "object" ? t : {};
}
function A(t) {
  switch (t) {
    case "invitation_sent":
    case "invitation_blocked":
    case "invitation_throttled":
    case "invitation_failed":
      return t;
  }
}
function p(t) {
  if (!/^[0-9]+$/.test(t)) throw new TypeError("A Users.au user ID must be a decimal string.");
  return `${U}/${t}`;
}
var c, y, f, h;
class k {
  constructor(e) {
    l(this, c);
    l(this, y);
    l(this, f);
    l(this, h, /* @__PURE__ */ new Map());
    if (typeof window < "u") throw new Error("Users.au user management requires a server.");
    try {
      g(this, c, new URL(e.host));
    } catch {
      throw new Error("A valid HTTPS Users.au origin is required.");
    }
    if (s(this, c).protocol !== "https:" || s(this, c).username || s(this, c).password || s(this, c).pathname !== "/" || s(this, c).search || s(this, c).hash || !e.clientId || !e.clientSecret)
      throw new Error("An HTTPS Users.au origin and server application credentials are required.");
    g(this, y, e.clientId), g(this, f, e.clientSecret);
  }
  listUsers(e = {}) {
    const r = new URLSearchParams();
    for (const [n, i] of Object.entries(e))
      i !== void 0 && r.set(n, String(i));
    return this.request("users:read", "GET", `${U}?${r}`, 200);
  }
  async getUser(e) {
    return (await this.request("users:read", "GET", p(e), 200)).data;
  }
  updateUser(e, r) {
    return this.request("users:write", "PATCH", p(e), 204, r);
  }
  blockUser(e) {
    return this.request("users:block", "POST", `${p(e)}/block`, 204);
  }
  unblockUser(e) {
    return this.request("users:block", "POST", `${p(e)}/unblock`, 204);
  }
  inviteUser(e) {
    return this.request("users:invite", "POST", U, 201, e);
  }
  resendInvitation(e) {
    return this.request("users:invite", "POST", `${p(e)}/invitations`, 200);
  }
  async grant(e) {
    const r = s(this, h).get(e);
    if (r) {
      const i = await r;
      if (i.validUntil > Date.now()) return i;
      if (s(this, h).get(e) !== r) return this.grant(e);
    }
    const n = this.issue(e);
    s(this, h).set(e, n);
    try {
      return await n;
    } catch (i) {
      throw s(this, h).get(e) === n && s(this, h).delete(e), i;
    }
  }
  async issue(e) {
    const r = await this.send("/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: s(this, y),
        client_secret: s(this, f),
        scope: e
      })
    }), n = T(await this.readJson(r, 200));
    if (typeof n.access_token != "string" || !/^[A-Za-z0-9._~+/=-]+$/.test(n.access_token) || typeof n.token_type != "string" || n.token_type.toLowerCase() !== "bearer" || typeof n.expires_in != "number" || !Number.isSafeInteger(n.expires_in) || n.expires_in <= 0)
      throw new w(502);
    const i = Math.min(n.expires_in, 3600);
    return { accessToken: n.access_token, validUntil: Date.now() + (i - Math.min(30, i / 2)) * 1e3 };
  }
  async request(e, r, n, i, a) {
    const m = (o) => this.send(n, {
      method: r,
      headers: { Authorization: `Bearer ${o.accessToken}`, ...a === void 0 ? {} : { "Content-Type": "application/json" } },
      body: a === void 0 ? void 0 : JSON.stringify(a)
    }), d = await this.grant(e);
    try {
      return await this.readJson(await m(d), i);
    } catch (o) {
      if (!(o instanceof w) || o.status !== 401 || o.errorCode !== "invalid_token") throw o;
      const u = s(this, h).get(e);
      return u && await u === d && s(this, h).get(e) === u && s(this, h).delete(e), this.readJson(await m(await this.grant(e)), i);
    }
  }
  async readJson(e, r) {
    if (e.status === r && r === 204) return;
    let n;
    try {
      n = await e.json();
    } catch {
    }
    if (e.status === r) {
      if (n && typeof n == "object") return n;
      throw new w(502);
    }
    const i = T(n);
    throw new w(
      e.status,
      typeof i.error == "string" && /^[a-z_]+$/.test(i.error) ? i.error : void 0,
      e.headers.get("Retry-After") ?? void 0,
      A(i.invitation_status)
    );
  }
  async send(e, r) {
    try {
      return await fetch(new URL(e, s(this, c)), {
        ...r,
        headers: { Accept: "application/json", ...r.headers },
        redirect: "error",
        credentials: "omit",
        cache: "no-store",
        signal: AbortSignal.timeout(15e3)
      });
    } catch {
      throw new w(503);
    }
  }
}
c = new WeakMap(), y = new WeakMap(), f = new WeakMap(), h = new WeakMap();
async function b(t, e, r, n, i) {
  if (typeof window < "u") throw new Error("Confidential Users.au requests require a server.");
  let a;
  try {
    a = new URL(t.host);
  } catch {
    throw new Error("A valid HTTPS Users.au origin is required.");
  }
  if (a.protocol !== "https:" || a.username || a.password || a.search || a.hash || a.pathname !== "/" || !t.clientId || !t.clientSecret) throw new Error("A valid HTTPS Users.au origin and client credentials are required.");
  const m = Array.from(new TextEncoder().encode(`${t.clientId}:${t.clientSecret}`), (q) => String.fromCharCode(q)).join("");
  let d;
  try {
    d = await fetch(new URL(e, a), {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.timeout(15e3),
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", Authorization: `Basic ${btoa(m)}` },
      body: new URLSearchParams({ ...n, client_id: t.clientId, context: JSON.stringify(i) })
    });
  } catch {
    throw new Error("Users.au is temporarily unavailable.");
  }
  let o;
  try {
    o = await d.json();
  } catch {
    throw new Error("Users.au rejected the pushed request.");
  }
  const u = o && typeof o == "object" && "request_uri" in o ? o.request_uri : null;
  if (d.status !== 201 || typeof u != "string" || !/^urn:ietf:params:oauth:request_uri:[A-Za-z0-9_-]{43,128}$/.test(u))
    throw new Error("Users.au rejected the pushed request.");
  const _ = new URL(r, a);
  return _.search = new URLSearchParams({ client_id: t.clientId, request_uri: u }).toString(), _.toString();
}
function $(t, e, r) {
  return b(t, "/oauth/par", "/oauth/authorize", {
    ...e,
    scope: e.scope ?? "openid profile email",
    response_type: "code",
    code_challenge_method: "S256"
  }, r);
}
function E(t, e, r) {
  return b(t, "/oauth/context", `/${e}`, { purpose: e }, r);
}
export {
  k as UserManagementClient,
  w as UserManagementError,
  E as createApplicationContextUrl,
  $ as createPushedAuthorizationUrl
};
//# sourceMappingURL=server.js.map
