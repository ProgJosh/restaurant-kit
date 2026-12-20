// Checks the token Cloudflare Access adds to every staff request (Cf-Access-Jwt-Assertion).
type Key = JsonWebKey & { kid?: string };
type Settings = { teamDomain: string; aud: string }; // teamDomain: yourteam.cloudflareaccess.com

const bytes = (part: string) => Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const decode = (part: string) => JSON.parse(new TextDecoder().decode(bytes(part)));

export async function teamKeys(teamDomain: string): Promise<Key[]> {
  const response = await fetch(`https://${teamDomain}/cdn-cgi/access/certs`);
  if (!response.ok) throw new Error(`Access keys: ${response.status}`);
  return ((await response.json()) as { keys: Key[] }).keys;
}

// Returns who signed in, or null if the token cannot be trusted. `now` is in unix seconds.
export async function verifyAccess(token: string | null, { teamDomain, aud }: Settings, getKeys: (teamDomain: string) => Promise<Key[]>, now: number) {
  if (!token || !teamDomain || !aud) return null; // not set up yet means nobody gets in
  try {
    const [head, body, signature, extra] = token.split('.');
    if (!head || !body || !signature || extra !== undefined) return null;

    const { alg, kid } = decode(head);
    if (alg !== 'RS256') return null;
    const jwk = (await getKeys(teamDomain)).find((k) => k.kid === kid);
    if (!jwk) return null;

    const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
    const key = await crypto.subtle.importKey('jwk', jwk, algorithm, false, ['verify']);
    if (!(await crypto.subtle.verify(algorithm, key, bytes(signature), new TextEncoder().encode(`${head}.${body}`)))) return null;

    const claims = decode(body);
    if (claims.iss !== `https://${teamDomain}`) return null;
    if (![claims.aud].flat().includes(aud)) return null;
    if (typeof claims.exp !== 'number' || claims.exp <= now) return null;
    if (typeof claims.nbf === 'number' && claims.nbf > now + 60) return null;
    return { email: String(claims.email ?? '') };
  } catch {
    return null;
  }
}
