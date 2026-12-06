/*
  Sign-in through Supabase Auth. Supabase keeps the passwords and makes, emails and checks the
  sign-in codes and links; this app keeps who each person is (role, families) and its own session
  cookie, so every permission check stays the same. Each account is linked to its Supabase user by
  users.auth_id, made the first time it is needed.

  Only the server talks to Supabase: the publishable key for sign-in calls, the secret key for
  admin calls. Neither reaches the browser.
*/

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  serviceKey: string;
}

/** What the API needs from an identity service. The tests give a stand-in. */
export interface AuthService {
  /** The Supabase user for this email, made (without a password) if there is none. */
  userFor(email: string): Promise<string>;
  passwordOk(email: string, password: string): Promise<boolean>;
  setPassword(authId: string, password: string): Promise<void>;
  /** Emails a sign-in code and link (Supabase's "Magic Link" email). */
  send(email: string): Promise<void>;
  /** Makes a code and link without sending them, for sample accounts in demo mode. */
  make(email: string): Promise<{ code: string; tokenHash: string }>;
  /** The email the code was for, or null. */
  checkCode(email: string, code: string): Promise<string | null>;
  /** The email a link's token was for, or null. */
  checkLink(tokenHash: string): Promise<string | null>;
  /** The email behind a Supabase access token (a link that came back through Supabase's own page). */
  checkAccessToken(token: string): Promise<string | null>;
}

type Answer = { ok: boolean; status: number; data: Record<string, unknown> };

export function supabaseAuth(config: SupabaseConfig, fetcher: typeof fetch = fetch): AuthService {
  const base = `${config.url.replace(/\/$/, "")}/auth/v1`;
  async function call(
    path: string,
    { method = "POST", body, admin = false, bearer }: { method?: string; body?: object; admin?: boolean; bearer?: string } = {},
  ) {
    const key = admin ? config.serviceKey : config.anonKey;
    let res: Response;
    try {
      res = await fetcher(`${base}${path}`, {
        method,
        headers: { apikey: key, Authorization: `Bearer ${bearer ?? key}`, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new Error("Supabase Auth could not be reached.");
    }
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, status: res.status, data } satisfies Answer;
  }
  const fail = (what: string, a: Answer) => {
    // Never the email or token: only what Supabase said went wrong.
    const reason = String(a.data.msg ?? a.data.message ?? a.data.error_description ?? a.data.error ?? a.status);
    return new Error(`Supabase Auth ${what} failed: ${reason}`);
  };
  const emailOf = (a: Answer) => {
    const user = (a.data.user ?? a.data) as { email?: string };
    return a.ok && typeof user.email === "string" ? user.email.toLowerCase() : null;
  };
  /** Ends the Supabase session a sign-in made: this app keeps its own. */
  const close = (a: Answer) => {
    const token = a.data.access_token;
    if (typeof token === "string") void call("/logout?scope=local", { bearer: token }).catch(() => {});
  };

  async function generate(email: string) {
    const a = await call("/admin/generate_link", { admin: true, body: { type: "magiclink", email } });
    if (!a.ok) throw fail("making a sign-in code", a);
    // The raw API answers the user with the code and link beside it (supabase-js moves them under "properties").
    return a.data as {
      id?: string;
      user?: { id: string };
      email_otp?: string;
      hashed_token?: string;
      properties?: { email_otp: string; hashed_token: string };
    };
  }

  return {
    async userFor(email) {
      const made = await call("/admin/users", { admin: true, body: { email, email_confirm: true } });
      if (made.ok) return String(made.data.id);
      // Already there: the admin link call answers the user without sending anything.
      const found = await generate(email);
      const id = found.user?.id ?? found.id;
      if (!id) throw fail("finding the user", made);
      return id;
    },
    async passwordOk(email, password) {
      const a = await call("/token?grant_type=password", { body: { email, password } });
      close(a);
      return a.ok;
    },
    async setPassword(authId, password) {
      const a = await call(`/admin/users/${encodeURIComponent(authId)}`, { method: "PUT", admin: true, body: { password } });
      if (!a.ok) throw fail("setting the password", a);
    },
    async send(email) {
      const a = await call("/otp", { body: { email, create_user: false } });
      if (!a.ok) throw fail("sending the email", a);
    },
    async make(email) {
      const made = await generate(email);
      const code = made.properties?.email_otp ?? made.email_otp;
      const tokenHash = made.properties?.hashed_token ?? made.hashed_token;
      if (!code || !tokenHash) throw new Error("Supabase Auth made no sign-in code.");
      return { code, tokenHash };
    },
    async checkCode(email, code) {
      const a = await call("/verify", { body: { type: "email", email, token: code } });
      close(a);
      return emailOf(a);
    },
    async checkLink(tokenHash) {
      for (const type of ["email", "magiclink"]) {
        const a = await call("/verify", { body: { type, token_hash: tokenHash } });
        close(a);
        const email = emailOf(a);
        if (email) return email;
      }
      return null;
    },
    async checkAccessToken(token) {
      const a = await call("/user", { method: "GET", bearer: token });
      return emailOf(a);
    },
  };
}
