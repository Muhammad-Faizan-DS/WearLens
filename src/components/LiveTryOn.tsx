import { useEffect, useRef, useState } from 'react';
import { Camera, Download, Loader2, PersonStanding, RotateCcw, Shirt, Sparkles, Sun, X } from 'lucide-react';
import type { RealTimeClient } from '@decartai/sdk';
import { PRODUCTS, formatPrice, productImages } from '../data/products';
import { Product } from '../types/fashion';
import { playMicroClick, playShutterSound } from '../utils/audioFeedback';
import { saveLook } from '../data/looks';

// Live virtual try-on with Decart's Lucy VTON model: the shopper's camera is streamed to
// Decart over WebRTC and comes back with the garment on them. Each session authenticates
// with a short-lived token from api/realtime-token.ts, which also caps the session length.
const TRY_ON_MODEL = 'lucy-vton-latest';
const SESSION_LIMIT_SECONDS = 180; // matches MAX_SESSION_SECONDS in api/realtime-token.ts

type Phase = 'intro' | 'starting' | 'live' | 'ended' | 'error';

// First-time visitors get the three tips below before their camera starts; once they've
// started a session the intro collapses to a single line.
const ONBOARDED_KEY = 'wearlens-tryon-onboarded';
const TIPS = [
  { icon: PersonStanding, title: 'Step back', body: 'Head and shoulders in frame' },
  { icon: Sun, title: 'Face the light', body: 'A window or lamp in front of you' },
  { icon: Shirt, title: 'Tap a shirt', body: 'Switch any time, live' },
];

function hasOnboarded() {
  try {
    return localStorage.getItem(ONBOARDED_KEY) === '1';
  } catch {
    return false;
  }
}

// Dotted head-and-shoulders outline shown while the camera connects, so people line
// themselves up before the try-on starts. Mirrors the framing the model works best with.
function FramingGuide() {
  return (
    <div className="absolute inset-0 flex items-end justify-center pointer-events-none" aria-hidden="true">
      <svg viewBox="0 0 200 160" className="w-[94%] sm:w-[70%] max-w-md h-auto mb-[-2px]" fill="none">
        <ellipse cx="100" cy="48" rx="24" ry="30" stroke="white" strokeOpacity="0.85" strokeWidth="1.6" strokeDasharray="5 5" />
        <path
          d="M10 160 C 14 120, 40 104, 72 98 C 82 96, 88 90, 88 82 M112 82 C 112 90, 118 96, 128 98 C 160 104, 186 120, 190 160"
          stroke="white"
          strokeOpacity="0.85"
          strokeWidth="1.6"
          strokeDasharray="5 5"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

class TokenError extends Error {
  status: number;
  constructor(status: number) {
    super(`Token endpoint returned ${status}`);
    this.status = status;
  }
}

async function fetchClientToken() {
  const res = await fetch('/api/realtime-token', { method: 'POST' });
  if (!res.ok) throw new TokenError(res.status);
  const { apiKey } = await res.json();
  return apiKey as string;
}

// The front product shot is the garment reference. Sent as a Blob rather than a URL so it
// also works when the page isn't publicly reachable (e.g. localhost).
const garmentCache = new Map<string, Promise<Blob>>();
function garmentImage(product: Product) {
  let blob = garmentCache.get(product.slug);
  if (!blob) {
    blob = fetch(productImages(product).front).then((res) => res.blob());
    garmentCache.set(product.slug, blob);
  }
  return blob;
}

function describeError(err: unknown) {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError') return 'Camera access was blocked. Allow the camera for this site in your browser, then try again.';
    if (err.name === 'NotFoundError' || err.name === 'OverconstrainedError') return 'No camera was found on this device.';
    if (err.name === 'NotReadableError') return 'Your camera is being used by another app. Close it and try again.';
  }
  if (err instanceof TokenError && err.status === 503) return "Live try-on isn't set up yet: the Decart API key is missing.";
  if (err instanceof TokenError) return "Couldn't start a try-on session. Please try again.";
  const message = (err as { message?: string })?.message;
  return message || 'Something went wrong starting the try-on.';
}

function endedMessage(reason: string) {
  if (reason === 'insufficient_credits') return 'The try-on account is out of credits.';
  if (reason === 'session_limit') return 'Lots of people are trying things on right now. Please try again in a minute.';
  if (reason === 'moderation_violation') return 'The session was stopped by content moderation.';
  return 'Session ended.';
}

function formatSeconds(total: number) {
  const s = Math.max(0, Math.floor(total));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

interface LiveTryOnProps {
  product: Product;
  onClose: () => void;
}

export function LiveTryOn({ product, onClose }: LiveTryOnProps) {
  const [phase, setPhase] = useState<Phase>('intro');
  const [firstVisit] = useState(() => !hasOnboarded());
  const [message, setMessage] = useState('');
  const [garment, setGarment] = useState(product);
  const [hasOutput, setHasOutput] = useState(false);
  const [seconds, setSeconds] = useState(0);
  // Last snapshot taken during the session (an object URL), and a brief white flash.
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);
  const [snapshotCount, setSnapshotCount] = useState(0);
  const outputRef = useRef<HTMLVideoElement>(null);
  const previewRef = useRef<HTMLVideoElement>(null);
  const session = useRef<{ client: RealTimeClient | null; stream: MediaStream | null; closed: boolean }>({
    client: null,
    stream: null,
    closed: false,
  });

  const stop = () => {
    const { client, stream } = session.current;
    session.current.client = null;
    session.current.stream = null;
    client?.disconnect();
    stream?.getTracks().forEach((track) => track.stop());
    if (outputRef.current) outputRef.current.srcObject = null;
    if (previewRef.current) previewRef.current.srcObject = null;
  };

  const finish = (text: string, isError = false) => {
    stop();
    setPhase(isError ? 'error' : 'ended');
    setMessage(text);
  };

  // Stop the camera and the paid session whenever the dialog closes.
  useEffect(() => {
    const state = session.current;
    state.closed = false;
    return () => {
      state.closed = true;
      stop();
    };
  }, []);

  // Free the previous snapshot's memory when a new one replaces it or the dialog closes.
  useEffect(() => {
    if (!snapshot) return;
    return () => URL.revokeObjectURL(snapshot);
  }, [snapshot]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const start = async () => {
    playMicroClick(1400, 0.04);
    try {
      localStorage.setItem(ONBOARDED_KEY, '1');
    } catch {
      // Storage unavailable: the tips just show again next time.
    }
    setPhase('starting');
    setMessage('');
    setHasOutput(false);
    setSeconds(0);

    try {
      const { createDecartClient, models } = await import('@decartai/sdk');
      const model = models.realtime(TRY_ON_MODEL);
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', frameRate: model.fps, width: model.width, height: model.height },
      });
      if (session.current.closed) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      session.current.stream = stream;
      if (previewRef.current) previewRef.current.srcObject = stream;

      const decart = createDecartClient({ apiKeyProvider: fetchClientToken });
      const client = await decart.realtime.connect(stream, {
        model,
        // Desktop webcams don't report which way they face, so always mirror like a mirror would.
        mirror: true,
        onRemoteStream: (remote) => {
          if (outputRef.current) outputRef.current.srcObject = remote;
          setHasOutput(true);
        },
        initialState: {
          prompt: { text: garment.tryOnPrompt, enhance: false },
          image: await garmentImage(garment),
        },
      });
      if (session.current.closed) {
        client.disconnect();
        return;
      }
      session.current.client = client;

      // Ignore events from a session we've already torn down.
      const isCurrent = () => session.current.client === client;
      // Decart's billing ticks arrive too rarely to drive the clock; the effect below counts
      // seconds locally and these keep it from falling behind the billed time.
      client.on('generationTick', ({ seconds }) => isCurrent() && setSeconds((prev) => Math.max(prev, seconds)));
      client.on('sessionEnded', ({ reason }) => isCurrent() && finish(endedMessage(reason)));
      client.on('error', (err) => isCurrent() && finish(err.message || 'The try-on connection failed.', true));
      client.on('connectionChange', (state) => isCurrent() && state === 'disconnected' && finish('Session ended.'));
      setPhase('live');
    } catch (err) {
      console.error('Live try-on failed to start', err);
      if (!session.current.closed) finish(describeError(err), true);
    }
  };

  const switchGarment = async (next: Product) => {
    if (next.slug === garment.slug) return;
    playMicroClick(1200, 0.03);
    setGarment(next);
    const client = session.current.client;
    if (!client) return;
    try {
      // set() replaces the whole state, so always send prompt and image together.
      await client.set({ prompt: next.tryOnPrompt, image: await garmentImage(next), enhance: false });
    } catch (err) {
      console.error('Failed to switch garment', err);
    }
  };

  // Grab the current try-on frame as a JPEG the shopper can save or share.
  const takeSnapshot = () => {
    const video = outputRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        playShutterSound();
        setSnapshot(URL.createObjectURL(blob));
        setSnapshotCount((n) => n + 1);
        // Also kept in My Looks, so it survives closing the try-on.
        saveLook(garment.slug, blob).catch((err) => console.error('Could not save look', err));
        setFlash(true);
        window.setTimeout(() => setFlash(false), 180);
      },
      'image/jpeg',
      0.92
    );
  };

  const live = phase === 'live';

  // Session clock: runs once the try-on video is actually coming back.
  useEffect(() => {
    if (!live || !hasOutput) return;
    const id = window.setInterval(() => setSeconds((prev) => prev + 1), 1000);
    return () => window.clearInterval(id);
  }, [live, hasOutput]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live try-on"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0b0b0d]/60 backdrop-blur-md sm:p-8"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full h-full sm:h-auto max-w-5xl sm:max-h-full overflow-y-auto bg-[#fbfbfd] sm:rounded-3xl shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-3 sm:py-4 border-b border-black/5">
          <div>
            <div className="font-headline text-[17px] font-semibold text-[#1d1d1f]">Live try-on</div>
            <div className="hidden sm:block text-[13px] text-[#86868b]">See it on you, in real time</div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close try-on"
            className="p-2 rounded-full hover:bg-black/5 text-[#86868b] hover:text-[#1d1d1f] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_260px] gap-4 sm:gap-5 p-4 sm:p-6">
          {/* Stage */}
          <div className="relative w-full aspect-[3/4] max-h-[56svh] sm:max-h-none sm:aspect-video rounded-2xl overflow-hidden bg-[#111113]">
            <video ref={outputRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover" />
            {/* Raw camera: fills the stage until the try-on stream arrives, then shrinks to a corner */}
            <video
              ref={previewRef}
              autoPlay
              playsInline
              muted
              className={`absolute object-cover -scale-x-100 transition-all duration-500 ${
                hasOutput
                  ? 'bottom-3 right-3 w-24 sm:w-32 aspect-video rounded-xl ring-1 ring-white/30'
                  : 'inset-0 w-full h-full opacity-50'
              } ${phase === 'starting' || live ? '' : 'hidden'}`}
            />

            {flash && <div className="absolute inset-0 bg-white/80 pointer-events-none" />}

            {live && hasOutput && (
              <button
                onClick={takeSnapshot}
                aria-label="Take a snapshot"
                className="absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-2 pl-2 pr-4 py-2 rounded-full bg-white/90 hover:bg-white backdrop-blur text-[#1d1d1f] text-[13px] font-medium shadow-lg transition-colors active:scale-95 cursor-pointer"
              >
                <span className="w-7 h-7 rounded-full bg-accent flex items-center justify-center">
                  <Camera className="w-3.5 h-3.5 text-white" />
                </span>
                Snapshot
              </button>
            )}

            {snapshot && (
              <div className="absolute top-3 right-3 w-24 sm:w-32 rounded-xl overflow-hidden ring-2 ring-white shadow-xl bg-black">
                <img src={snapshot} alt="Your try-on snapshot" className="block w-full h-auto" />
                <div className="flex">
                  <a
                    href={snapshot}
                    download={`wearlens-${garment.slug}.jpg`}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 bg-white text-[#1d1d1f] text-[11px] font-medium hover:bg-accent-soft"
                  >
                    <Download className="w-3 h-3" />
                    Save
                  </a>
                  <button
                    onClick={() => setSnapshot(null)}
                    aria-label="Dismiss snapshot"
                    className="px-2 bg-white border-l border-black/10 text-[#86868b] hover:text-[#1d1d1f] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            )}

            {live && (
              <div className="absolute top-3 left-3 flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/50 backdrop-blur text-white text-[12px] font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-[#ff3b30] animate-pulse" />
                <span>Live</span>
                <span className="text-white/60 font-mono">
                  {formatSeconds(seconds)} / {formatSeconds(SESSION_LIMIT_SECONDS)}
                </span>
              </div>
            )}

            {(phase === 'starting' || (live && !hasOutput)) && <FramingGuide />}

            {(phase === 'starting' || (live && !hasOutput)) && (
              <div className="absolute inset-x-0 top-0 flex flex-col items-center gap-1 pt-12 sm:pt-14 text-white text-center px-6">
                <div className="px-3 py-1.5 rounded-full bg-black/40 backdrop-blur text-[13px] font-medium">Line up with the outline</div>
              </div>
            )}

            {(phase === 'starting' || (live && !hasOutput)) && (
              <div className="absolute inset-x-0 bottom-4 flex justify-center px-4">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-black/60 backdrop-blur text-white text-[13px] font-medium">
                  <Loader2 className="w-4 h-4 animate-spin text-accent" />
                  <span>
                    Dressing you<span className="hidden sm:inline"> in the {garment.name}</span>…
                  </span>
                </div>
              </div>
            )}

            {phase === 'intro' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-5 sm:px-8 text-white">
                <div className="font-headline text-2xl sm:text-3xl font-semibold mb-2">See it on you, live</div>
                {firstVisit ? (
                  <>
                    <p className="text-[13px] sm:text-[14px] text-white/60 mb-5 sm:mb-7">Three quick tips for the best fit</p>
                    <ol className="grid grid-cols-3 gap-2 sm:gap-4 w-full max-w-lg mb-6 sm:mb-8">
                      {TIPS.map(({ icon: Icon, title, body }, i) => (
                        <li key={title} className="flex flex-col items-center gap-2 rounded-2xl bg-white/[0.06] px-2 py-3 sm:p-4">
                          <div className="relative w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/10 flex items-center justify-center">
                            <Icon className="w-5 h-5" />
                            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-accent text-[10px] font-semibold leading-4">
                              {i + 1}
                            </span>
                          </div>
                          <div className="text-[13px] sm:text-[14px] font-medium leading-tight">{title}</div>
                          <div className="hidden sm:block text-[12px] text-white/55 leading-snug">{body}</div>
                        </li>
                      ))}
                    </ol>
                  </>
                ) : (
                  <p className="text-[13px] sm:text-[14px] text-white/60 max-w-sm leading-relaxed mb-6">
                    Step back so your head and shoulders are in frame, facing the light.
                  </p>
                )}
                <button
                  onClick={start}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-white hover:bg-[#f5f5f7] text-[#1d1d1f] text-[15px] font-medium rounded-full transition-colors active:scale-95 cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-accent" />
                  <span>Start camera</span>
                </button>
                <p className="mt-4 text-[11px] text-white/40">Your browser will ask to use your camera.</p>
              </div>
            )}

            {(phase === 'ended' || phase === 'error') && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 text-white">
                <p className="text-[15px] max-w-sm leading-relaxed mb-5">{message}</p>
                <button
                  onClick={start}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-white hover:bg-[#f5f5f7] text-[#1d1d1f] text-[15px] font-medium rounded-full transition-colors active:scale-95 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Start again</span>
                </button>
              </div>
            )}
          </div>

          {/* Garment picker: on phones the shirt strip comes first, right under the video */}
          <div className="flex flex-col gap-3 sm:gap-4">
            <div className="order-2 lg:order-1 flex items-baseline justify-between gap-3 lg:block">
              <div className="hidden lg:block text-[12px] text-[#86868b] font-medium mb-1">Trying on</div>
              <div className="font-headline text-[17px] font-semibold text-[#1d1d1f] leading-snug">{garment.name}</div>
              <div className="text-[13px] text-[#86868b]">{formatPrice(garment)}</div>
            </div>

            <div className="order-1 lg:order-2 grid grid-cols-4 lg:grid-cols-2 gap-2">
              {PRODUCTS.map((p) => (
                <button
                  key={p.slug}
                  onClick={() => switchGarment(p)}
                  aria-pressed={p.slug === garment.slug}
                  aria-label={`Try on ${p.name}`}
                  className={`rounded-xl overflow-hidden bg-[#f3f3f5] border-2 transition-colors cursor-pointer ${
                    p.slug === garment.slug ? 'border-accent' : 'border-transparent hover:border-black/20'
                  }`}
                >
                  <img src={productImages(p).front} alt="" width={1200} height={1500} className="block w-full h-auto" />
                </button>
              ))}
            </div>

            {live && (
              <button
                onClick={() => finish('Session ended.')}
                className="order-3 w-full px-5 py-3 bg-white hover:bg-[#f5f5f7] text-[#1d1d1f] text-[14px] font-medium rounded-full hairline-border-dark transition-colors cursor-pointer"
              >
                End session
              </button>
            )}

            {snapshotCount > 0 && (
              <a
                href="/try-on/?view=looks"
                className="order-3 w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-accent-soft hover:bg-accent/15 text-accent-ink text-[14px] font-medium rounded-full transition-colors"
              >
                {snapshotCount} saved to My Looks
                {snapshotCount > 1 && ' · Compare them'}
              </a>
            )}

            <p className="order-4 text-[11px] text-[#86868b] leading-relaxed mt-auto">
              Your camera video is streamed to Decart to render the try-on. Sessions stop after {SESSION_LIMIT_SECONDS / 60} minutes.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
