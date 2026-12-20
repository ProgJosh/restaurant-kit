import { beforeAll, describe, expect, it } from 'vitest';
import { verifyAccess } from './access';

const settings = { teamDomain: 'team.cloudflareaccess.com', aud: 'app-1' };
const good = { iss: 'https://team.cloudflareaccess.com', aud: ['app-1'], exp: 2000, email: 'lead@example.com' };
const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) };

const encoder = new TextEncoder();
const base64url = (data: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(data))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const part = (value: object) => base64url(encoder.encode(JSON.stringify(value)));

let pair: CryptoKeyPair;
let stranger: CryptoKeyPair;
let publicKey: JsonWebKey & { kid: string };

beforeAll(async () => {
  pair = await crypto.subtle.generateKey(algorithm, true, ['sign', 'verify']);
  stranger = await crypto.subtle.generateKey(algorithm, true, ['sign', 'verify']);
  publicKey = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' };
});

async function token(claims: object, key = pair.privateKey, header: object = { alg: 'RS256', kid: 'k1' }) {
  const signed = `${part(header)}.${part(claims)}`;
  return `${signed}.${base64url(await crypto.subtle.sign(algorithm.name, key, encoder.encode(signed)))}`;
}

const check = (t: string | null, over = settings) => verifyAccess(t, over, async () => [publicKey], 1000);

describe('Cloudflare Access token', () => {
  it('lets a signed, current token for this app through', async () => {
    expect(await check(await token(good))).toEqual({ email: 'lead@example.com' });
  });

  it('turns away everything else', async () => {
    expect(await check(null)).toBeNull();
    expect(await check('not-a-token')).toBeNull();
    expect(await check(await token(good, stranger.privateKey))).toBeNull();
    expect(await check(await token({ ...good, aud: ['other-app'] }))).toBeNull();
    expect(await check(await token({ ...good, iss: 'https://evil.cloudflareaccess.com' }))).toBeNull();
    expect(await check(await token({ ...good, exp: 999 }))).toBeNull();
    expect(await check(await token(good, pair.privateKey, { alg: 'none', kid: 'k1' }))).toBeNull();
    const [head, , signature] = (await token(good)).split('.');
    expect(await check(`${head}.${part({ ...good, email: 'x@example.com' })}.${signature}`)).toBeNull();
  });

  it('lets nobody in before Access is set up', async () => {
    expect(await check(await token(good), { teamDomain: '', aud: '' })).toBeNull();
  });
});
