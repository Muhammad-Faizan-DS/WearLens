// One live try-on connection, whichever provider runs it. api/realtime-token.ts decides the
// provider (fal when FAL_KEY is set, otherwise Decart) and the browser follows its answer, so
// switching provider is a server setting, not a code change.

type TokenResponse =
  | { provider: 'fal'; token: string; endpoint: string; endpoints?: string[]; expiresIn: number }
  | { provider: 'decart'; apiKey: string; expiresAt: string };

export class TokenError extends Error {
  status: number;
  constructor(status: number, reason?: string) {
    super(reason ? `Token endpoint returned ${status}: ${reason}` : `Token endpoint returned ${status}`);
    this.status = status;
  }
}

async function fetchToken(): Promise<TokenResponse> {
  const res = await fetch('/api/realtime-token', { method: 'POST' });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new TokenError(res.status, body?.reason);
  }
  const body = await res.json();
  // Older deployments of the endpoint answer with a bare Decart key.
  return body.provider ? body : { provider: 'decart', ...body };
}

export interface TryOnSession {
  readonly provider: 'fal' | 'decart';
  /** Switch the garment: a prompt and its reference image, always together. */
  set(prompt: string, image: Blob): Promise<void>;
  disconnect(): void;
}

export interface TryOnOptions {
  stream: MediaStream;
  /** Mirror the camera like a mirror would (not for photos, which are already the right way round). */
  mirror: boolean;
  width: number;
  height: number;
  fps: number;
  prompt: string;
  image: Blob;
  onRemoteStream: (stream: MediaStream) => void;
  /** Billed seconds, when the provider reports them. */
  onTick?: (seconds: number) => void;
  /** The session ended on its own: a message for the shopper, and whether it was an error. */
  onEnded: (message: string, isError: boolean) => void;
}

export async function connectTryOn(options: TryOnOptions): Promise<TryOnSession> {
  const first = await fetchToken();
  return first.provider === 'fal' ? connectFal(first, options) : connectDecart(first.apiKey, options);
}

// --- Decart --------------------------------------------------------------------------------

export const DECART_MODEL = 'lucy-vton-latest';

function decartEndedMessage(reason: string) {
  if (reason === 'insufficient_credits') return 'The try-on account is out of credits.';
  if (reason === 'session_limit') return 'Lots of people are trying things on right now. Please try again in a minute.';
  if (reason === 'moderation_violation') return 'The session was stopped by content moderation.';
  return 'Session ended.';
}

async function connectDecart(firstKey: string, o: TryOnOptions): Promise<TryOnSession> {
  const { createDecartClient, models } = await import('@decartai/sdk');
  let unused: string | undefined = firstKey;
  const decart = createDecartClient({
    apiKeyProvider: async () => {
      if (unused) {
        const key = unused;
        unused = undefined;
        return key;
      }
      const next = await fetchToken();
      if (next.provider !== 'decart') throw new Error('The try-on provider changed. Please start again.');
      return next.apiKey;
    },
  });
  const client = await decart.realtime.connect(o.stream, {
    model: models.realtime(DECART_MODEL),
    mirror: o.mirror,
    onRemoteStream: o.onRemoteStream,
    initialState: { prompt: { text: o.prompt, enhance: false }, image: o.image },
  });
  let open = true;
  const end = (message: string, isError = false) => {
    if (!open) return;
    open = false;
    o.onEnded(message, isError);
  };
  client.on('generationTick', ({ seconds }) => open && o.onTick?.(seconds));
  client.on('sessionEnded', ({ reason }) => end(decartEndedMessage(reason)));
  client.on('error', (err) => end(err.message || 'The try-on connection failed.', true));
  client.on('connectionChange', (state) => state === 'disconnected' && end('Session ended.'));
  return {
    provider: 'decart',
    set: async (prompt, image) => {
      // set() replaces the whole state, so always send prompt and image together.
      await client.set({ prompt, image, enhance: false });
    },
    disconnect: () => {
      open = false;
      client.disconnect();
    },
  };
}

// --- fal -----------------------------------------------------------------------------------

const GARMENT_MAX_SIDE = 1024;
const BUSY_MESSAGE = 'The try-on servers are busy right now. Please try again in a minute.';

// fal takes the garment as reference_image_url (its image_url is for camera frames). A data
// URL works without the image being
// publicly reachable (e.g. on localhost). Shrunk first so the message stays small.
async function toDataUrl(image: Blob): Promise<string> {
  const bitmap = await createImageBitmap(image);
  const scale = Math.min(1, GARMENT_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.9);
}

// Decart's SDK mirrors the camera itself; with fal we flip the frames on a canvas so the
// try-on comes back mirrored, like a mirror.
function mirroredStream(source: MediaStream, width: number, height: number, fps: number) {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = source;
  void video.play().catch(() => undefined);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(width, 0);
  ctx.scale(-1, 1);
  const draw = () => {
    if (video.readyState < 2) return;
    // Cover the canvas, like object-fit: cover.
    const scale = Math.max(width / video.videoWidth, height / video.videoHeight);
    const w = video.videoWidth * scale;
    const h = video.videoHeight * scale;
    ctx.drawImage(video, (width - w) / 2, (height - h) / 2, w, h);
  };
  const timer = window.setInterval(draw, 1000 / fps);
  return {
    stream: canvas.captureStream(fps),
    stop: () => {
      window.clearInterval(timer);
      video.srcObject = null;
    },
  };
}

async function connectFal(first: Extract<TokenResponse, { provider: 'fal' }>, o: TryOnOptions): Promise<TryOnSession> {
  const [{ fal }, { lucyRealtime }] = await Promise.all([import('@fal-ai/client'), import('@fal-ai/client/realtime')]);
  const mirror = o.mirror ? mirroredStream(o.stream, o.width, o.height, o.fps) : null;

  let unused: string | undefined = first.token;
  const tokenProvider = async () => {
    if (unused) {
      const token = unused;
      unused = undefined;
      return token;
    }
    const next = await fetchToken();
    if (next.provider !== 'fal') throw new Error('The try-on provider changed. Please start again.');
    return next.token;
  };

  let open = true;
  const end = (message: string, isError = false) => {
    if (!open) return;
    open = false;
    mirror?.stop();
    o.onEnded(message, isError);
  };

  const reference = await toDataUrl(o.image);
  // The try-on model first, then any fallbacks the server lists (Lucy 2.5, which also does
  // try-on from a reference image). A fallback is only tried when a model is full or down.
  const endpoints = first.endpoints?.length ? first.endpoints : [first.endpoint];
  let handle: ReturnType<typeof openEndpoint> | null = null;
  let endpoint = endpoints[0];

  function inputFor(id: string, prompt: string, reference_image_url: string) {
    // Lucy 2.5 rewrites prompts unless told not to; ours are already written for try-on.
    return id.includes('lucy-2-5') ? { prompt, reference_image_url, enable_prompt_expansion: false } : { prompt, reference_image_url };
  }

  function openEndpoint(id: string) {
    let live = false;
    const h = fal.realtime.open(lucyRealtime({ endpoints: [id] }), {
      endpointId: id,
      input: inputFor(id, o.prompt, reference),
      localStream: mirror?.stream ?? o.stream,
      tokenProvider,
      tokenExpirationSeconds: first.expiresIn,
      onMedia: o.onRemoteStream,
      onError: (err) => {
        // Failures while opening reach the caller through `ready` instead.
        if (!live) return;
        console.error('fal try-on failed', err);
        end((err as { message?: string })?.message || 'The try-on connection failed.', true);
      },
      onState: (state) => live && state === 'closed' && end('Session ended.'),
    });
    void h.ready.then(() => { live = true; }, () => undefined);
    return h;
  }

  let sawBusy = false;
  for (let i = 0; i < endpoints.length; i++) {
    endpoint = endpoints[i];
    const attempt = openEndpoint(endpoint);
    try {
      await attempt.ready;
      handle = attempt;
      break;
    } catch (err) {
      const message = (err as { message?: string })?.message ?? '';
      const busy = /concurrent session limit|capacity|unavailable|overloaded|no (available )?worker|busy|timeout|did not return/i.test(message);
      console.warn(`fal try-on: ${endpoint} failed to open`, message);
      void attempt.close();
      sawBusy ||= busy;
      if (!busy || i === endpoints.length - 1 || !open) {
        open = false;
        mirror?.stop();
        // fal's Lucy library hides the reason behind a generic error; if an earlier model was
        // busy, this one almost certainly was too.
        throw sawBusy ? new Error(BUSY_MESSAGE) : err;
      }
    }
  }
  const session = handle!;

  return {
    provider: 'fal',
    set: async (prompt, image) => {
      session.send(inputFor(endpoint, prompt, await toDataUrl(image)));
    },
    disconnect: () => {
      open = false;
      mirror?.stop();
      void session.close();
    },
  };
}
