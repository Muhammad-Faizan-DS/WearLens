import { createDecartClient } from '@decartai/sdk';

// Vercel function (POST /api/realtime-token), also served by the Vite dev server: see
// devApiRoutes() in vite.config.ts.
//
// Mints a short-lived token for the live try-on on /try-on/. The permanent keys never leave
// the server; the browser only ever gets a token that expires within a couple of minutes.
//
// Two providers run the same Lucy try-on model:
//   - fal (FAL_KEY):        Decart's Lucy 2 VTON hosted on fal.ai
//   - Decart (DECART_API_KEY): Decart's own API
// fal is used whenever FAL_KEY is set. Set TRYON_PROVIDER=decart (or =fal) to force one.

// Decart
const TRY_ON_MODELS = ['lucy-vton-latest', 'lucy-vton-3.6'];
const MAX_SESSION_SECONDS = 180;

// fal
const FAL_ENDPOINT = 'decart/lucy2-vton/realtime';
// Tried when the try-on model is full or down. Lucy 2.5 also does try-on from a reference
// image. FAL_TRYON_FALLBACK overrides it (comma-separated); set it to "none" to turn it off.
const FAL_FALLBACKS = ['decart/lucy-2-5/realtime'];
const FAL_TOKEN_SECONDS = 120;

// Tolerate a key being pasted into the env var with surrounding quotes or whitespace.
function readKey(name: string) {
  return process.env[name]?.trim().replace(/^(['"])(.*)\1$/, '$2') || undefined;
}

function pickProvider(): 'fal' | 'decart' | null {
  const forced = process.env.TRYON_PROVIDER?.trim().toLowerCase();
  if (forced === 'fal' || forced === 'decart') return forced;
  if (readKey('FAL_KEY')) return 'fal';
  if (readKey('DECART_API_KEY')) return 'decart';
  return null;
}

async function falToken(apiKey: string) {
  const endpoint = process.env.FAL_TRYON_ENDPOINT?.trim() || FAL_ENDPOINT;
  const fallbackSetting = process.env.FAL_TRYON_FALLBACK?.trim();
  const fallbacks = fallbackSetting === 'none' ? [] : fallbackSetting ? fallbackSetting.split(',').map((e) => e.trim()).filter(Boolean) : FAL_FALLBACKS;
  const endpoints = [endpoint, ...fallbacks.filter((e) => e !== endpoint)];
  // The token is scoped to apps: for "decart/lucy2-vton/realtime" that is "lucy2-vton".
  const apps = [...new Set(endpoints.map((e) => e.split('/')[1]))];
  const res = await fetch('https://rest.fal.ai/tokens/', {
    method: 'POST',
    headers: { Authorization: `Key ${apiKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ allowed_apps: apps, token_expiration: FAL_TOKEN_SECONDS }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`${res.status} - ${body.slice(0, 300)}`);
  const parsed = JSON.parse(body) as string | { detail?: string };
  const token = typeof parsed === 'string' ? parsed : parsed.detail;
  if (!token) throw new Error('fal returned no token');
  return Response.json({ provider: 'fal', token, endpoint, endpoints, expiresIn: FAL_TOKEN_SECONDS });
}

async function decartToken(apiKey: string) {
  const client = createDecartClient({ apiKey });
  const token = await client.tokens.create({
    allowedModels: TRY_ON_MODELS,
    constraints: { realtime: { maxSessionDuration: MAX_SESSION_SECONDS } },
  });
  return Response.json({ provider: 'decart', apiKey: token.apiKey, expiresAt: token.expiresAt });
}

export async function POST() {
  const provider = pickProvider();
  const apiKey = provider === 'fal' ? readKey('FAL_KEY') : provider === 'decart' ? readKey('DECART_API_KEY') : undefined;
  if (!provider || !apiKey) {
    return Response.json({ error: 'No try-on API key is set (FAL_KEY or DECART_API_KEY)' }, { status: 503 });
  }

  try {
    return provider === 'fal' ? await falToken(apiKey) : await decartToken(apiKey);
  } catch (err) {
    console.error(`Failed to create a ${provider} token`, err);
    // Pass on the provider's reason (e.g. `401 - {"error":"Invalid or expired API key"}`), which
    // never contains the key, so a broken deployment can be diagnosed from the browser.
    const reason = (err as { message?: string })?.message?.replace(/^Failed to create token:\s*/, '');
    return Response.json({ error: 'Failed to create token', provider, reason }, { status: 502 });
  }
}
