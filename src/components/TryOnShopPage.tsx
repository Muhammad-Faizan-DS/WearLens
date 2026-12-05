import { useCallback, useState } from 'react';
import { Camera, Sparkles } from 'lucide-react';
import { Navigation } from './Navigation';
import { LiveTryOn } from './LiveTryOn';
import { ShopFooter } from './ShopFooter';
import { PRODUCTS, formatPrice, productImages } from '../data/products';
import { Product } from '../types/fashion';
import { playMicroClick } from '../utils/audioFeedback';
import { FadeImage } from './FadeImage';

export function TryOnShopPage() {
  // The product the live try-on opens with; null while it's closed.
  const [tryOnProduct, setTryOnProduct] = useState<Product | null>(null);
  const closeTryOn = useCallback(() => setTryOnProduct(null), []);

  const openTryOn = (product: Product) => {
    playMicroClick(1400, 0.04);
    setTryOnProduct(product);
  };

  return (
    <div className="min-h-screen bg-page text-ink selection:bg-accent/20 selection:text-ink font-subline">
      <title>Try-On Shop · WearLens</title>
      <meta name="description" content="Pick a piece and see it on you, live, with your camera. No app needed." />

      <Navigation onTryOn={() => openTryOn(PRODUCTS[0])} />

      <main className="max-w-7xl mx-auto px-6 pt-28 sm:pt-32 pb-24">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-12">
          <div className="space-y-3 max-w-xl">
            <div className="text-[13px] font-medium text-accent-ink">The Try-On Shop</div>
            <h1 className="font-headline text-4xl sm:text-6xl font-bold tracking-tight text-ink leading-[1.05]">
              Every piece here, <br className="hidden sm:block" />
              you can try on live.
            </h1>
            <p className="text-[15px] sm:text-[17px] text-ink-2 leading-relaxed">
              Pick a shirt, turn on your camera and see it on you in real time, right in your browser.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 self-start md:self-auto px-4 py-2 rounded-full bg-surface hairline-border-dark text-[13px] text-ink font-medium">
            <Camera className="w-4 h-4 text-accent" />
            {PRODUCTS.length} pieces · Live try-on on all
          </div>
        </div>

        {/* Grid */}
        <ul className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-10 sm:gap-x-6">
          {PRODUCTS.map((p) => (
            <li key={p.slug} className="group flex flex-col">
              <a
                href={`/try-on/?product=${p.slug}`}
                className="relative block rounded-3xl overflow-hidden bg-[#eeeff2] shimmer hairline-border"
              >
                {/* Front shot; the back shot fades in on hover */}
                <FadeImage
                  src={productImages(p).front}
                  alt={p.name}
                  width={1200}
                  height={1500}
                  className="block w-full h-auto transition-transform duration-500 group-hover:scale-[1.03]"
                />
                <img
                  src={productImages(p).back}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  width={1200}
                  height={1500}
                  className="absolute inset-0 w-full h-full object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100"
                />
                <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/90 backdrop-blur text-[11px] font-medium text-[#1d1d1f]">
                  <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                  Live try-on
                </span>
              </a>

              <div className="mt-4 flex-1 flex flex-col gap-1">
                <div className="text-[12px] text-ink-3 font-medium">{p.category}</div>
                <div className="flex items-baseline justify-between gap-3">
                  <a href={`/try-on/?product=${p.slug}`} className="font-medium text-[15px] text-ink hover:underline">
                    {p.name}
                  </a>
                  <span className="text-[14px] text-ink-2 shrink-0">{formatPrice(p)}</span>
                </div>
                <p className="text-[13px] text-ink-3 leading-relaxed hidden sm:block">{p.tagline}</p>
              </div>

              <button
                onClick={() => openTryOn(p)}
                className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-ink-solid hover:bg-ink-solid-hover text-white text-[13px] font-medium rounded-full transition-colors active:scale-[0.98] cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-accent" />
                Try it on
              </button>
            </li>
          ))}
        </ul>
      </main>

      <ShopFooter />

      {tryOnProduct && <LiveTryOn product={tryOnProduct} onClose={closeTryOn} />}
    </div>
  );
}
