import { useEffect, useRef, useState } from 'react';
import { Camera, Download, ImageIcon, ImagePlus, Loader2, Maximize2, Minimize2, Share2, PersonStanding, RotateCcw, Shirt, Sparkles, Sun, X } from 'lucide-react';
import type { RealTimeClient } from '@decartai/sdk';
import { PRODUCTS, formatPrice, getColor, productColors, productImages } from '../data/products';
import { Product } from '../types/fashion';
import { playMicroClick, playShutterSound } from '../utils/audioFeedback';
import { CUSTOM_KEY, saveLook } from '../data/looks';
import { shareLook } from '../utils/shareCard';
import { FadeImage } from './FadeImage';

// Live virtual try-on with Decart's Lucy VTON model: the shopper's camera is streamed to
// Decart over WebRTC and comes back with the garment on them. Each session authenticates
// with a short-lived token from api/realtime-token.ts, which also caps the session length.
const TRY_ON_MODEL = 'lucy-vton-latest';
const SESSION_LIMIT_SECONDS = 180; // matches MAX_SESSION_SECONDS in api/realtime-token.ts

type Phase = 'intro' | 'starting' | 'live' | 'ended' | 'error';
// Where the try-on video comes from: the webcam, or a still photo of the shopper (for
// laptops without a camera, a blocked camera, or a projector demo).
type Source = 'camera' | 'photo';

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
function garmentImage(product: Product, colorKey: string) {
  const src = productImages(product, colorKey).front;
  let blob = garmentCache.get(src);
  if (!blob) {
    blob = fetch(src).then((res) => res.blob());
    garmentCache.set(src, blob);
  }
  return blob;
}

// Anything the shopper can try on: a shop product, or a photo they uploaded of their own.
interface Garment {
  key: string;
  name: string;
  detail: string; // price, or a note for uploads
  thumb: string;
  prompt: string;
  image: () => Promise<Blob>;
  productSlug?: string; // set for shop products
  colorKey?: string; // the product colour ('' is its main colour)
}

const UPLOAD_MAX_SIDE = 1024;
const UPLOAD_MAX_BYTES = 20 * 1024 * 1024;

function productGarment(product: Product, colorKey = ''): Garment {
  const color = getColor(product, colorKey);
  return {
    key: `${product.slug}:${color.key}`,
    name: product.name,
    detail: `${formatPrice(product)} · ${color.name}`,
    thumb: productImages(product, color.key).front,
    prompt: color.tryOnPrompt,
    image: () => garmentImage(product, color.key),
    productSlug: product.slug,
    colorKey: color.key,
  };
}

// The model follows the reference image; a short description ("red hoodie") sharpens it.
function uploadPrompt(description: string) {
  const text = description.trim();
  return text
    ? `Substitute the current top with ${text}, exactly as shown in the reference image, keeping its colour, pattern and details`
    : 'Substitute the current top with the top shown in the reference image, keeping its colour, pattern and details';
}

// Shrinks an uploaded photo to at most 1024px on its longest side, as a JPEG.
async function prepareUpload(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('That file isn\'t an image. Try a JPG or PNG photo.');
  if (file.size > UPLOAD_MAX_BYTES) throw new Error('That photo is too large. Try one under 20 MB.');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Couldn't read that photo. Try a JPG or PNG.");
  }
  const scale = Math.min(1, UPLOAD_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff'; // transparent PNGs get a white background
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't read that photo."))), 'image/jpeg', 0.9)
  );
}

// Turns a still photo into a video stream the try-on can use: the photo is drawn to a canvas,
// cropped to the model's frame size, and redrawn every frame so the stream keeps flowing.
async function photoStream(photo: Blob, width: number, height: number, fps: number) {
  const bitmap = await createImageBitmap(photo);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const scale = Math.max(width / bitmap.width, height / bitmap.height);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  // Tall photos are cropped from near the top so the head and shoulders stay in frame.
  const draw = () => ctx.drawImage(bitmap, (width - w) / 2, (height - h) * 0.2, w, h);
  draw();
  const timer = window.setInterval(draw, 1000 / fps);
  const stream = canvas.captureStream(fps);
  const stopDrawing = () => {
    window.clearInterval(timer);
    bitmap.close();
  };
  return { stream, stopDrawing };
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
  colorKey?: string; // colour to start in; the main colour if not given
  onClose: () => void;
}

export function LiveTryOn({ product, colorKey = '', onClose }: LiveTryOnProps) {
  const [phase, setPhase] = useState<Phase>('intro');
  const [firstVisit] = useState(() => !hasOnboarded());
  const [message, setMessage] = useState('');
  const [garment, setGarment] = useState<Garment>(() => productGarment(product, colorKey));
  // One tile per shop product; the one being worn shows its current colour.
  const productGarments = PRODUCTS.map((p) => (p.slug === garment.productSlug ? garment : productGarment(p)));
  const wornProduct = PRODUCTS.find((p) => p.slug === garment.productSlug);
  // The shopper's own uploaded top, once they've picked one.
  const [upload, setUpload] = useState<{ blob: Blob; url: string } | null>(null);
  const [uploadDescription, setUploadDescription] = useState('');
  const [garmentError, setGarmentError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [hasOutput, setHasOutput] = useState(false);
  const [seconds, setSeconds] = useState(0);
  // Last snapshot taken during the session (an object URL), and a brief white flash.
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);
  const [snapshotCount, setSnapshotCount] = useState(0);
  const snapshotBlob = useRef<Blob | null>(null);
  const [sharing, setSharing] = useState(false);
  const outputRef = useRef<HTMLVideoElement>(null);
  const previewRef = useRef<HTMLVideoElement>(null);
  const [source, setSource] = useState<Source>('camera');
  // Presentation mode (P): full screen, a big video and the shirts in a row underneath, for
  // demoing on a projector.
  const [presenting, setPresenting] = useState(false);
  const presentingRef = useRef(false);
  presentingRef.current = presenting;
  const dialogRef = useRef<HTMLDivElement>(null);
  const photo = useRef<Blob | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const session = useRef<{
    client: RealTimeClient | null;
    stream: MediaStream | null;
    stopDrawing: (() => void) | null;
    closed: boolean;
  }>({
    client: null,
    stream: null,
    stopDrawing: null,
    closed: false,
  });

  const stop = () => {
    const { client, stream, stopDrawing } = session.current;
    session.current.client = null;
    session.current.stream = null;
    session.current.stopDrawing = null;
    stopDrawing?.();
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

  // Presentation mode also asks the browser for full screen; leaving full screen (the
  // browser's own Esc) leaves presentation mode too.
  useEffect(() => {
    if (!presenting) return;
    const el = dialogRef.current;
    if (el && !document.fullscreenElement) el.requestFullscreen?.().catch(() => undefined);
    const onChange = () => !document.fullscreenElement && setPresenting(false);
    // Only start listening once full screen has actually been entered.
    const timer = window.setTimeout(() => document.addEventListener('fullscreenchange', onChange), 300);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('fullscreenchange', onChange);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    };
  }, [presenting]);

  // Free the previous snapshot's memory when a new one replaces it or the dialog closes.
  useEffect(() => {
    if (!snapshot) return;
    return () => URL.revokeObjectURL(snapshot);
  }, [snapshot]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, [contenteditable]');
      if (e.key === 'Escape') {
        // Esc leaves presentation mode first, then closes the try-on.
        if (presentingRef.current) setPresenting(false);
        else onClose();
      } else if ((e.key === 'p' || e.key === 'P') && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        setPresenting((on) => !on);
      }
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const start = async (from: Source = source) => {
    playMicroClick(1400, 0.04);
    setSource(from);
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
      let stream: MediaStream;
      if (from === 'photo' && photo.current) {
        const fromPhoto = await photoStream(photo.current, model.width, model.height, typeof model.fps === 'number' ? model.fps : (model.fps.ideal ?? model.fps.max ?? 25));
        stream = fromPhoto.stream;
        session.current.stopDrawing = fromPhoto.stopDrawing;
      } else {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: 'user', frameRate: model.fps, width: model.width, height: model.height },
        });
      }
      session.current.stream = stream;
      if (session.current.closed) {
        stop();
        return;
      }
      if (previewRef.current) previewRef.current.srcObject = stream;

      const decart = createDecartClient({ apiKeyProvider: fetchClientToken });
      const client = await decart.realtime.connect(stream, {
        model,
        // Desktop webcams don't report which way they face, so always mirror like a mirror would.
        // A photo is already the right way round.
        mirror: from === 'camera',
        onRemoteStream: (remote) => {
          if (outputRef.current) outputRef.current.srcObject = remote;
          setHasOutput(true);
        },
        initialState: {
          prompt: { text: garment.prompt, enhance: false },
          image: await garment.image(),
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

  const applyGarment = async (next: Garment) => {
    setGarment(next);
    setGarmentError('');
    const client = session.current.client;
    if (!client) return;
    try {
      // set() replaces the whole state, so always send prompt and image together.
      await client.set({ prompt: next.prompt, image: await next.image(), enhance: false });
    } catch (err) {
      console.error('Failed to switch garment', err);
      setGarmentError("Couldn't switch to that one. Try again.");
    }
  };

  const switchGarment = (next: Garment) => {
    if (next.key === garment.key) return;
    playMicroClick(1200, 0.03);
    applyGarment(next);
  };

  const customGarment = (blob: Blob, url: string, description: string): Garment => ({
    key: CUSTOM_KEY,
    name: description.trim() ? `Your ${description.trim()}` : 'Your upload',
    detail: 'From your photo',
    thumb: url,
    prompt: uploadPrompt(description),
    image: () => Promise.resolve(blob),
  });

  const onUpload = async (file: File | undefined) => {
    if (!file) return;
    setGarmentError('');
    try {
      const blob = await prepareUpload(file);
      if (upload) URL.revokeObjectURL(upload.url);
      const url = URL.createObjectURL(blob);
      setUpload({ blob, url });
      playMicroClick(1200, 0.03);
      applyGarment(customGarment(blob, url, uploadDescription));
    } catch (err) {
      setGarmentError((err as Error).message);
    }
  };

  // Photo mode: the shopper picks a photo of themselves and the try-on runs on that.
  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      photo.current = await prepareUpload(file);
      start('photo');
    } catch (err) {
      setPhase('error');
      setMessage((err as Error).message);
    }
  };
  const pickPhoto = () => photoInputRef.current?.click();

  // Re-send the upload with the new description (only when it's the one being worn).
  const applyDescription = () => {
    if (!upload || garment.key !== CUSTOM_KEY) return;
    const next = customGarment(upload.blob, upload.url, uploadDescription);
    if (next.prompt !== garment.prompt) applyGarment(next);
  };

  // Free the uploaded photo when the try-on closes.
  const uploadUrl = upload?.url;
  useEffect(() => () => {
    if (uploadUrl) URL.revokeObjectURL(uploadUrl);
  }, [uploadUrl]);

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
        snapshotBlob.current = blob;
        setSnapshot(URL.createObjectURL(blob));
        setSnapshotCount((n) => n + 1);
        // Also kept in My Looks, so it survives closing the try-on.
        saveLook(garment.productSlug ?? CUSTOM_KEY, blob, garment.name, garment.colorKey).catch((err) => console.error('Could not save look', err));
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
      ref={dialogRef}
      className={`fixed inset-0 z-[60] flex items-center justify-center ${
        presenting ? 'bg-[#0b0b0d]' : 'bg-[#0b0b0d]/60 backdrop-blur-md sm:p-8'
      }`}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className={
          presenting
            ? 'w-full h-full flex flex-col overflow-hidden bg-[#0b0b0d] text-white'
            : 'w-full h-full sm:h-auto max-w-5xl sm:max-h-full overflow-y-auto bg-page-2 sm:rounded-3xl shadow-2xl'
        }
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-5 sm:px-6 py-3 sm:py-4 border-b ${
            presenting ? 'border-white/10' : 'border-line/5'
          }`}
        >
          <div>
            <div className={`font-headline text-[17px] font-semibold ${presenting ? 'flex items-center gap-2 text-white' : 'text-ink'}`}>
              {presenting && <span className="w-2 h-2 rounded-full bg-accent" />}
              {presenting ? 'WearLens · Live try-on' : 'Live try-on'}
            </div>
            <div className={`hidden sm:block text-[13px] ${presenting ? 'text-white/50' : 'text-ink-3'}`}>
              {presenting ? 'Press P or Esc to leave presentation mode' : 'See it on you, in real time'}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPresenting((on) => !on)}
              aria-pressed={presenting}
              title={presenting ? 'Leave presentation mode (P)' : 'Presentation mode (P)'}
              className={`hidden lg:inline-flex items-center gap-2 px-3 py-2 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                presenting ? 'text-white/70 hover:text-white hover:bg-white/10' : 'text-ink-2 hover:text-ink hover:bg-line/5'
              }`}
            >
              {presenting ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              {presenting ? 'Exit' : 'Present'}
              <kbd className={`px-1.5 rounded text-[11px] font-mono ${presenting ? 'bg-white/10' : 'bg-line/5'}`}>P</kbd>
            </button>
            <button
              onClick={onClose}
              aria-label="Close try-on"
              className={`p-2 rounded-full transition-colors cursor-pointer ${
                presenting ? 'hover:bg-white/10 text-white/60 hover:text-white' : 'hover:bg-line/5 text-ink-3 hover:text-ink'
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div
          className={
            presenting
              ? 'flex-1 min-h-0 flex flex-col gap-5 p-5 sm:p-6'
              : 'grid grid-cols-1 lg:grid-cols-[1fr_260px] gap-4 sm:gap-5 p-4 sm:p-6'
          }
        >
          {/* Stage */}
          <div
            className={`relative w-full overflow-hidden bg-[#111113] ${
              presenting ? 'flex-1 min-h-0 rounded-3xl' : 'aspect-[3/4] max-h-[56svh] sm:max-h-none sm:aspect-video rounded-2xl'
            }`}
          >
            <video ref={outputRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover" />
            {/* Raw camera: fills the stage until the try-on stream arrives, then shrinks to a corner */}
            <video
              ref={previewRef}
              autoPlay
              playsInline
              muted
              className={`absolute object-cover transition-all duration-500 ${source === 'camera' ? '-scale-x-100' : ''} ${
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
                    download={`wearlens-${garment.productSlug ?? 'my-upload'}.jpg`}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 bg-white text-[#1d1d1f] text-[11px] font-medium hover:bg-accent-soft"
                  >
                    <Download className="w-3 h-3" />
                    Save
                  </a>
                  <button
                    onClick={async () => {
                      if (!snapshotBlob.current) return;
                      setSharing(true);
                      try {
                        await shareLook({
                          image: snapshotBlob.current,
                          name: garment.name,
                          detail: garment.detail,
                          file: garment.productSlug ?? 'my-upload',
                        });
                      } catch (err) {
                        console.error('Could not share snapshot', err);
                      } finally {
                        setSharing(false);
                      }
                    }}
                    disabled={sharing}
                    aria-label="Share snapshot as a card"
                    className="px-2 bg-white border-l border-black/10 text-[#86868b] hover:text-[#1d1d1f] cursor-pointer disabled:cursor-wait"
                  >
                    {sharing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Share2 className="w-3 h-3" />}
                  </button>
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

            {source === 'camera' && (phase === 'starting' || (live && !hasOutput)) && <FramingGuide />}

            {source === 'camera' && (phase === 'starting' || (live && !hasOutput)) && (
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

            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              aria-label="Photo of yourself"
              className="hidden"
              onChange={(e) => {
                onPhoto(e.target.files?.[0]);
                e.target.value = '';
              }}
            />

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
                  onClick={() => start('camera')}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-white hover:bg-[#f5f5f7] text-[#1d1d1f] text-[15px] font-medium rounded-full transition-colors active:scale-95 cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-accent" />
                  <span>Start camera</span>
                </button>
                <button
                  onClick={pickPhoto}
                  className="mt-3 inline-flex items-center gap-1.5 text-[13px] text-white/70 hover:text-white underline-offset-4 hover:underline cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  No camera? Use a photo of yourself
                </button>
                <p className="mt-3 text-[11px] text-white/40">Your browser will ask to use your camera.</p>
              </div>
            )}

            {(phase === 'ended' || phase === 'error') && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 text-white">
                <p className="text-[15px] max-w-sm leading-relaxed mb-5">{message}</p>
                <button
                  onClick={() => start(source === 'photo' && photo.current ? 'photo' : 'camera')}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-white hover:bg-[#f5f5f7] text-[#1d1d1f] text-[15px] font-medium rounded-full transition-colors active:scale-95 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Start again</span>
                </button>
                <button
                  onClick={source === 'photo' ? () => start('camera') : pickPhoto}
                  className="mt-3 inline-flex items-center gap-1.5 text-[13px] text-white/70 hover:text-white underline-offset-4 hover:underline cursor-pointer"
                >
                  {source === 'photo' ? <Camera className="w-3.5 h-3.5" /> : <ImageIcon className="w-3.5 h-3.5" />}
                  {source === 'photo' ? 'Use the camera instead' : 'Use a photo of yourself instead'}
                </button>
              </div>
            )}
          </div>

          {/* Garment picker: on phones the shirt strip comes first, right under the video */}
          <div className={presenting ? 'shrink-0 flex items-center justify-between gap-8' : 'flex flex-col gap-3 sm:gap-4'}>
            <div className={presenting ? 'min-w-0' : 'order-2 lg:order-1 flex items-baseline justify-between gap-3 lg:block'}>
              <div className={`text-[12px] font-medium mb-1 ${presenting ? 'text-white/50' : 'hidden lg:block text-ink-3'}`}>Trying on</div>
              <div
                className={`font-headline font-semibold leading-snug ${
                  presenting ? 'text-3xl xl:text-4xl text-white' : 'text-[17px] text-ink'
                }`}
              >
                {garment.name}
              </div>
              <div className={`shrink-0 ${presenting ? 'text-[18px] text-white/60 mt-1' : 'text-[13px] text-ink-3'}`}>{garment.detail}</div>
            </div>

            {/* Colours of the shirt being worn: switching sends the recoloured shot, live */}
            {wornProduct && (
              <div
                role="radiogroup"
                aria-label="Colour"
                className={`flex items-center ${presenting ? 'gap-3' : 'order-2 lg:order-1 gap-2.5'}`}
              >
                {productColors(wornProduct).map((c) => (
                  <button
                    key={c.key || 'main'}
                    role="radio"
                    aria-checked={c.key === garment.colorKey}
                    aria-label={`Try it in ${c.name}`}
                    title={c.name}
                    onClick={() => switchGarment(productGarment(wornProduct, c.key))}
                    className={`rounded-full transition-all cursor-pointer ${presenting ? 'w-10 h-10 ring-offset-[#0b0b0d]' : 'w-7 h-7 ring-offset-page-2'} ring-offset-2 ${
                      c.key === garment.colorKey
                        ? 'ring-2 ring-accent'
                        : presenting
                          ? 'ring-1 ring-white/25 hover:ring-white/60'
                          : 'ring-1 ring-line/15 hover:ring-line/40'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            )}

            <div
              className={
                presenting
                  ? 'shrink-0 grid grid-cols-4 gap-3 w-[min(440px,45vw)]'
                  : 'order-1 lg:order-2 grid grid-cols-5 lg:grid-cols-2 gap-2'
              }
            >
              {productGarments.map((g) => (
                <button
                  key={g.key}
                  onClick={() => switchGarment(g)}
                  aria-pressed={g.productSlug === garment.productSlug}
                  aria-label={`Try on ${g.name}`}
                  className={`rounded-xl overflow-hidden bg-[#f3f3f5] shimmer border-2 transition-colors cursor-pointer ${
                    g.productSlug === garment.productSlug ? 'border-accent' : presenting ? 'border-transparent hover:border-white/40' : 'border-transparent hover:border-line/20'
                  }`}
                >
                  <FadeImage src={g.thumb} alt="" width={1200} height={1500} className="block w-full h-auto" />
                </button>
              ))}

              {/* Upload your own: a photo of any top becomes the try-on reference */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                aria-label="Upload a photo of a top"
                onChange={(e) => {
                  onUpload(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              {presenting ? null : upload ? (
                <div
                  className={`relative lg:col-span-2 rounded-xl overflow-hidden bg-[#f3f3f5] border-2 transition-colors ${
                    garment.key === CUSTOM_KEY ? 'border-accent' : 'border-transparent'
                  }`}
                >
                  <button
                    onClick={() => switchGarment(customGarment(upload.blob, upload.url, uploadDescription))}
                    aria-pressed={garment.key === CUSTOM_KEY}
                    aria-label="Try on your uploaded top"
                    className="block w-full h-full lg:h-auto cursor-pointer"
                  >
                    <img src={upload.url} alt="" className="block w-full h-full lg:h-28 object-cover" />
                  </button>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute bottom-1 inset-x-1 lg:inset-x-auto lg:right-2 lg:bottom-2 px-2 py-1 rounded-full bg-white/90 text-[#1d1d1f] text-[10px] lg:text-[11px] font-medium hover:bg-white cursor-pointer"
                  >
                    Change
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Try on your own top: upload a photo"
                  className="lg:col-span-2 rounded-xl border-2 border-dashed border-line/15 hover:border-accent hover:bg-accent-soft/60 text-ink-2 hover:text-accent-ink flex flex-col lg:flex-row items-center justify-center gap-1 lg:gap-2 p-1 lg:py-3 transition-colors cursor-pointer"
                >
                  <ImagePlus className="w-5 h-5 shrink-0" />
                  <span className="text-[10px] lg:text-[13px] font-medium leading-tight text-center">
                    <span className="lg:hidden">Your own</span>
                    <span className="hidden lg:inline">Upload your own top</span>
                  </span>
                </button>
              )}
            </div>

            {!presenting && garment.key === CUSTOM_KEY && (
              <form
                className="order-2 lg:order-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  applyDescription();
                }}
              >
                <input
                  value={uploadDescription}
                  onChange={(e) => setUploadDescription(e.target.value)}
                  onBlur={applyDescription}
                  maxLength={80}
                  placeholder="What is it? e.g. red hoodie"
                  aria-label="Describe your top (optional)"
                  className="flex-1 min-w-0 px-4 py-2.5 rounded-full bg-surface hairline-border-dark text-[13px] text-ink placeholder:text-ink-4 focus:outline-none focus:ring-2 focus:ring-accent/40"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-full bg-ink-solid hover:bg-ink-solid-hover text-white text-[13px] font-medium cursor-pointer"
                >
                  Apply
                </button>
              </form>
            )}

            {!presenting && garmentError && (
              <p role="alert" className="order-2 lg:order-3 text-[12px] text-[#c0392b]">
                {garmentError}
              </p>
            )}

            {!presenting && live && (
              <button
                onClick={() => finish('Session ended.')}
                className="order-3 w-full px-5 py-3 bg-surface hover:bg-surface-2 text-ink text-[14px] font-medium rounded-full hairline-border-dark transition-colors cursor-pointer"
              >
                End session
              </button>
            )}

            {!presenting && snapshotCount > 0 && (
              <a
                href="/try-on/?view=looks"
                className="order-3 w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-accent-soft hover:bg-accent/15 text-accent-ink text-[14px] font-medium rounded-full transition-colors"
              >
                {snapshotCount} saved to My Looks
                {snapshotCount > 1 && ' · Compare them'}
              </a>
            )}

            <p className={presenting ? 'hidden' : 'order-4 text-[11px] text-ink-3 leading-relaxed mt-auto'}>
              Your {source === 'photo' ? 'photo' : 'camera video'} is streamed to Decart to render the try-on. Sessions stop after {SESSION_LIMIT_SECONDS / 60} minutes.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
