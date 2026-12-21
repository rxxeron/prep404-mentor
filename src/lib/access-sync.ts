/**
 * Repairs a stale staff sign-in without needing a working staff role.
 *
 * `/api/v2/staff/me` reads the database directly and says whether this sign-in is accepted (`sessionInSync`).
 * When it is not, ask the server to rewrite our own claim from the database (`/api/v2/staff/me/resync`)
 * and refresh the token so it carries the new claim.
 */
export type SyncOutcome = { token: string; repaired: boolean; error?: string };

export async function ensureStaffAccessInSync(
  baseUrl: string,
  token: string,
  refresh: () => Promise<string | null>,
  doFetch: typeof fetch = fetch,
): Promise<SyncOutcome> {
  const auth = { Accept: 'application/json', Authorization: `Bearer ${token}` };
  let me: { isStaff?: boolean; sessionInSync?: boolean } | null = null;
  try {
    const r = await doFetch(`${baseUrl}/api/v2/staff/me`, { headers: auth });
    me = r.ok ? await r.json() : null;
  } catch { me = null; }
  if (!me?.isStaff || me.sessionInSync !== false) return { token, repaired: false };
  try {
    const r = await doFetch(`${baseUrl}/api/v2/staff/me/resync`, { method: 'POST', headers: auth });
    if (!r.ok) return { token, repaired: false, error: 'Your mentor access could not be refreshed. Sign out and sign in again, or ask a super admin.' };
    const fresh = await refresh();
    if (!fresh) return { token, repaired: false, error: 'Your mentor access was updated. Sign out and sign in again to use it.' };
    const check = await doFetch(`${baseUrl}/api/v2/staff/me`, { headers: { Accept: 'application/json', Authorization: `Bearer ${fresh}` } });
    const after = check.ok ? await check.json() : null;
    if (after?.sessionInSync === false) return { token: fresh, repaired: false, error: 'Your mentor access was updated. Sign out and sign in again to use it.' };
    return { token: fresh, repaired: true };
  } catch {
    return { token, repaired: false, error: 'Your mentor access could not be refreshed. Sign out and sign in again, or ask a super admin.' };
  }
}
