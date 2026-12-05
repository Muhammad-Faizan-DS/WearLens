import { useCallback, useEffect, useState } from 'react';
import { Check, Columns2, Download, Images, Loader2, Share2, Sparkles, Trash2, Trophy, X } from 'lucide-react';
import { Navigation } from './Navigation';
import { LiveTryOn } from './LiveTryOn';
import { ShopFooter } from './ShopFooter';
import { PRODUCTS, formatPrice, getColor, getProduct } from '../data/products';
import { CUSTOM_KEY, Look, clearLooks, deleteLook, useLookUrls, useLooks } from '../data/looks';
import { playMicroClick } from '../utils/audioFeedback';
import { shareLook } from '../utils/shareCard';
import { FadeImage } from './FadeImage';

// Name, price and shop link for a look. Looks in an uploaded top have no shop page.
function lookInfo(look: Look) {
  if (look.slug === CUSTOM_KEY) {
    return { name: look.name ?? 'Your upload', detail: 'Your own top', href: null, file: 'my-upload' };
  }
  const product = getProduct(look.slug);
  const color = getColor(product, look.color);
  return {
    name: product.name,
    detail: `${formatPrice(product)} · ${color.name}`,
    href: `/try-on/?product=${product.slug}${color.key ? `&color=${color.key}` : ''}`,
    file: color.key ? `${product.slug}-${color.key}` : product.slug,
  };
}

// Turns a look into a branded share card and opens the share sheet (or downloads it).
function ShareButton({ look, className = '' }: { look: Look; className?: string }) {
  const [busy, setBusy] = useState(false);
  const info = lookInfo(look);
  return (
    <button
      onClick={async () => {
        setBusy(true);
        try {
          await shareLook({ image: look.image, name: info.name, detail: info.detail, file: info.file });
        } catch (err) {
          console.error('Could not share look', err);
        } finally {
          setBusy(false);
        }
      }}
      disabled={busy}
      aria-label={`Share ${info.name} look`}
      title="Share as a card"
      className={`p-2 rounded-full transition-colors cursor-pointer disabled:cursor-wait ${className}`}
    >
      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
    </button>
  );
}

const formatWhen = (time: number) =>
  new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(time);

interface CompareViewProps {
  looks: [Look, Look];
  urls: Record<string, string>;
  onClose: () => void;
}

// Two looks side by side, with a "which looks better?" pick.
function CompareView({ looks, urls, onClose }: CompareViewProps) {
  const [winner, setWinner] = useState<string | null>(null);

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Compare looks"
      className="fixed inset-0 z-[60] bg-[#0b0b0d]/95 backdrop-blur-md overflow-y-auto"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-8 min-h-full flex flex-col">
        <div className="flex items-center justify-between mb-5 sm:mb-8 text-white">
          <div>
            <div className="font-headline text-2xl sm:text-3xl font-bold">Which looks better?</div>
            <div className="text-[13px] text-white/55">Tap the one you'd wear</div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close compare"
            className="p-2 rounded-full hover:bg-white/10 text-white/70 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-6">
          {looks.map((look) => {
            const product = lookInfo(look);
            const picked = winner === look.id;
            const lost = winner !== null && !picked;
            return (
              <div key={look.id} className={`flex flex-col gap-3 transition-opacity ${lost ? 'opacity-40' : ''}`}>
                <button
                  onClick={() => {
                    playMicroClick(1400, 0.04);
                    setWinner(look.id);
                  }}
                  aria-pressed={picked}
                  aria-label={`Pick ${product.name}`}
                  className={`relative rounded-2xl sm:rounded-3xl overflow-hidden bg-black ring-4 transition-all cursor-pointer ${
                    picked ? 'ring-accent' : 'ring-transparent hover:ring-white/30'
                  }`}
                >
                  <FadeImage src={urls[look.id]} alt={`You in the ${product.name}`} className="block w-full h-auto" />
                  {picked && (
                    <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-accent text-white text-[12px] font-semibold">
                      <Trophy className="w-3.5 h-3.5" />
                      Your pick
                    </span>
                  )}
                </button>
                <div className="text-white">
                  <div className="font-medium text-[14px] sm:text-[16px] leading-snug">{product.name}</div>
                  <div className="text-[13px] text-white/55">{product.detail}</div>
                </div>
                {picked && (
                  <div className="flex items-center gap-2">
                    {product.href && (
                      <a
                    href={product.href}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white text-[#1d1d1f] text-[13px] font-medium hover:bg-[#f5f5f7] transition-colors"
                  >
                    Shop this shirt
                  </a>
                    )}
                    <ShareButton look={look} className="bg-white/10 hover:bg-white/20 text-white" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function MyLooksPage() {
  const looks = useLooks();
  const urls = useLookUrls(looks);
  const [selected, setSelected] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const [tryOnOpen, setTryOnOpen] = useState(false);
  const closeTryOn = useCallback(() => setTryOnOpen(false), []);
  const closeCompare = useCallback(() => setComparing(false), []);

  // Drop selections for looks that were deleted.
  useEffect(() => {
    if (looks) setSelected((ids) => ids.filter((id) => looks.some((look) => look.id === id)));
  }, [looks]);

  const toggle = (id: string) =>
    setSelected((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id].slice(-2)));

  const compareLooks = looks && selected.length === 2
    ? (selected.map((id) => looks.find((look) => look.id === id)) as [Look, Look])
    : null;

  return (
    <div className="min-h-screen bg-page text-ink selection:bg-accent/20 font-subline">
      <title>My Looks · WearLens</title>

      <Navigation onTryOn={() => setTryOnOpen(true)} />

      <main className="max-w-7xl mx-auto px-6 pt-28 sm:pt-32 pb-32">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-10">
          <div className="space-y-3 max-w-xl">
            <div className="text-[13px] font-medium text-accent-ink">My Looks</div>
            <h1 className="font-headline text-4xl sm:text-6xl font-bold tracking-tight text-ink leading-[1.05]">
              Every snapshot, <br className="hidden sm:block" />
              in one place.
            </h1>
            <p className="text-[15px] sm:text-[17px] text-ink-2 leading-relaxed">
              Pick two to compare them side by side. Your looks stay in this browser and are never uploaded.
            </p>
          </div>
          {looks && looks.length > 0 && (
            <button
              onClick={() => {
                if (window.confirm('Delete all your saved looks?')) clearLooks();
              }}
              className="self-start md:self-auto inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface hairline-border-dark text-[13px] text-ink-2 hover:text-ink font-medium cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Clear all
            </button>
          )}
        </div>

        {looks === null ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6" aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="aspect-[4/3] rounded-3xl bg-line/[0.04] animate-pulse" />
            ))}
          </div>
        ) : looks.length === 0 ? (
          <div className="rounded-3xl bg-surface hairline-border py-20 px-6 flex flex-col items-center text-center gap-4">
            <div className="w-14 h-14 rounded-full bg-accent-soft flex items-center justify-center">
              <Images className="w-6 h-6 text-accent-ink" />
            </div>
            <div className="font-headline text-2xl font-bold text-ink">No looks yet</div>
            <p className="text-[15px] text-ink-2 max-w-sm leading-relaxed">
              Start a live try-on and tap <span className="font-medium text-ink">Snapshot</span>. Every photo you take is saved here.
            </p>
            <a
              href="/try-on/"
              className="mt-2 inline-flex items-center gap-2 px-6 py-3 bg-ink-solid hover:bg-ink-solid-hover text-white text-[14px] font-medium rounded-full transition-colors"
            >
              <Sparkles className="w-4 h-4 text-accent" />
              Go to the shop
            </a>
          </div>
        ) : (
          <ul className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-8 sm:gap-x-6">
            {looks.map((look) => {
              const product = lookInfo(look);
              const isSelected = selected.includes(look.id);
              return (
                <li key={look.id} className="flex flex-col gap-2.5">
                  <button
                    onClick={() => toggle(look.id)}
                    aria-pressed={isSelected}
                    aria-label={`Select ${product.name} look to compare`}
                    className={`relative rounded-3xl overflow-hidden bg-black ring-4 transition-all cursor-pointer ${
                      isSelected ? 'ring-accent' : 'ring-transparent hover:ring-line/10'
                    }`}
                  >
                    {urls[look.id] && (
                      <FadeImage src={urls[look.id]} alt={`You in the ${product.name}`} className="block w-full h-auto" />
                    )}
                    <span
                      className={`absolute top-3 right-3 w-7 h-7 rounded-full flex items-center justify-center border-2 transition-colors ${
                        isSelected ? 'bg-accent border-accent text-white' : 'bg-black/30 border-white/80 text-transparent'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                    </span>
                  </button>
                  <div>
                    {product.href ? (
                      <a
                        href={product.href}
                        className="block font-medium text-[14px] sm:text-[15px] text-ink hover:underline leading-snug"
                      >
                        {product.name}
                      </a>
                    ) : (
                      <div className="font-medium text-[14px] sm:text-[15px] text-ink leading-snug">{product.name}</div>
                    )}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between sm:gap-2 mt-0.5">
                      <div className="text-[12px] text-ink-3 whitespace-nowrap">{formatWhen(look.createdAt)}</div>
                      <div className="flex -ml-2 sm:ml-0 sm:-mr-2 shrink-0">
                        <ShareButton look={look} className="hover:bg-line/5 text-ink-2 hover:text-ink" />
                        <a
                          href={urls[look.id]}
                          download={`wearlens-${product.file}.jpg`}
                          aria-label={`Download ${product.name} look`}
                          className="p-2 rounded-full hover:bg-line/5 text-ink-2 hover:text-ink transition-colors"
                        >
                          <Download className="w-4 h-4" />
                        </a>
                        <button
                          onClick={() => deleteLook(look.id)}
                          aria-label={`Delete ${product.name} look`}
                          className="p-2 rounded-full hover:bg-line/5 text-ink-2 hover:text-ink transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>

      {/* Compare bar: appears once looks are selected */}
      {looks && looks.length > 1 && (
        <div className="fixed bottom-5 inset-x-0 z-40 flex justify-center px-4 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-3 pl-5 pr-2 py-2 rounded-full bg-ink-solid text-white shadow-2xl">
            <span className="text-[13px] text-white/70 whitespace-nowrap">{selected.length} of 2 selected</span>
            <button
              onClick={() => setComparing(true)}
              disabled={!compareLooks}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-accent text-white text-[13px] font-semibold disabled:bg-white/15 disabled:text-white/40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <Columns2 className="w-4 h-4" />
              Compare
            </button>
          </div>
        </div>
      )}

      <ShopFooter />

      {comparing && compareLooks && <CompareView looks={compareLooks} urls={urls} onClose={closeCompare} />}
      {tryOnOpen && <LiveTryOn product={PRODUCTS[0]} onClose={closeTryOn} />}
    </div>
  );
}
