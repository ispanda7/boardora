import { query } from "../db";

export type Theme = "light" | "dark" | "system";

export type UserPrefs = {
  email_invites: boolean;
  email_mentions: boolean;
  locale: "en" | "th";
  theme: Theme;
};

const DEFAULTS: UserPrefs = {
  email_invites: true,
  email_mentions: true,
  locale: "en",
  theme: "light",
};

export function normalizeTheme(v: unknown): Theme {
  return v === "dark" || v === "system" ? v : "light";
}

export async function getUserPrefs(userId: string): Promise<UserPrefs> {
  const { rows } = await query<{
    email_invites: boolean;
    email_mentions: boolean;
    locale: string;
    theme: string;
  }>(`SELECT email_invites, email_mentions, locale, theme FROM user_prefs WHERE user_id = $1`, [userId]);
  const r = rows[0];
  if (!r) return { ...DEFAULTS };
  return {
    email_invites: r.email_invites,
    email_mentions: r.email_mentions,
    locale: r.locale === "th" ? "th" : "en",
    theme: normalizeTheme(r.theme),
  };
}

export async function upsertUserPrefs(
  userId: string,
  patch: Partial<UserPrefs>,
): Promise<UserPrefs> {
  const cur = await getUserPrefs(userId);
  const next: UserPrefs = {
    email_invites: patch.email_invites ?? cur.email_invites,
    email_mentions: patch.email_mentions ?? cur.email_mentions,
    locale: patch.locale ?? cur.locale,
    theme: patch.theme !== undefined ? normalizeTheme(patch.theme) : cur.theme,
  };
  await query(
    `INSERT INTO user_prefs (user_id, email_invites, email_mentions, locale, theme, updated_at)
     VALUES ($1, $2, $3, $4, $5, now())
     ON CONFLICT (user_id) DO UPDATE SET
       email_invites = EXCLUDED.email_invites,
       email_mentions = EXCLUDED.email_mentions,
       locale = EXCLUDED.locale,
       theme = EXCLUDED.theme,
       updated_at = now()`,
    [userId, next.email_invites, next.email_mentions, next.locale, next.theme],
  );
  return next;
}
