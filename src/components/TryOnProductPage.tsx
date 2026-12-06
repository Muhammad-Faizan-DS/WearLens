import { useCallback, useEffect, useState } from 'react';
import { Check, ChevronDown, ShoppingBag, Sparkles } from 'lucide-react';
import { Navigation } from './Navigation';
import { LiveTryOn } from './LiveTryOn';
import { ShopFooter } from './ShopFooter';
import { addToBag as addItemToBag } from '../data/bag';
import { PRODUCTS, SIZES, formatPrice, getColor, getProduct, productColors, productImages } from '../data/products';
import { playMicroClick } from '../utils/audioFeedback';
import { FadeImage } from './FadeImage';

export function TryOnProductPage() {
  const params = new URLSearchParams(window.location.search);
  const product = getProduct(params.get('product'));
  const colors = productColors(product);
  // The chosen colour lives in the URL (?color=sky) so a link opens the same colour.
  const [color, setColor] = useState(() => getColor(product, params.get('color')));
  const images = productImages(product, color.key);
  const others = PRODUCTS.filter((p) => p.slug !== product.slug);
  const [tryOnOpen, setTryOnOpen] = useState(false);
  const closeTryOn = useCallback(() => setTryOnOpen(false), []);
  const [size, setSize] = useState('M');
  const [added, setAdded] = useState(false);

  useEffect(() => {
    if (!added) return;
    const timeout = window.setTimeout(() => setAdded(false), 2500);
    return () => window.clearTimeout(timeout);
  }, [added]);

  const openTryOn = () => {
    playMicroClick(1400, 0.04);
    setTryOnOpen(true);
  };

  const addToBag = () => {
    playMicroClick(1200, 0.04);
    addItemToBag(product.slug, size, color.key);
    setAdded(true);
  };

  const pickColor = (next: typeof color) => {
    playMicroClick(1200, 0.03);
    setColor(next);
    const url = new URL(window.location.href);
    if (next.key) url.searchParams.set('color', next.key);
    else url.searchParams.delete('color');
    window.history.replaceState(null, '', url);
  };

  // schema.org Product data, for search results and link previews.
  const origin = window.location.origin;
  const productUrl = `${origin}/try-on/?product=${product.slug}`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description,
    sku: product.slug,
    category: product.category,
    color: color.name,
    image: [origin + images.front, origin + images.back],
    brand: { '@type': 'Brand', name: 'WearLens' },
    offers: {
      '@type': 'Offer',
      url: productUrl,
      price: product.price.toFixed(2),
      priceCurrency: product.currency,
      availability: 'https://schema.org/InStock',
    },
  };

  return (
    <div className="min-h-screen bg-page text-ink selection:bg-accent/20 selection:text-ink font-subline">
      <title>{`${product.name} — Try On · WearLens`}</title>
      <meta name="description" content={product.description} />
      <meta property="og:title" content={product.name} />
      <meta property="og:url" content={productUrl} />
      <meta property="og:image" content={origin + images.front} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <Navigation onTryOn={openTryOn} />

      <main className="max-w-7xl mx-auto px-6 pt-28 pb-24">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-8 flex items-center gap-2 whitespace-nowrap text-[13px] text-ink-3 font-medium">
          <a href="/" className="hover:text-ink transition-colors">WearLens</a>
          <span className="text-line/20">/</span>
          <a href="/try-on/" className="hover:text-ink transition-colors">Try-On Shop</a>
          <span className="text-line/20">/</span>
          <span className="min-w-0 text-ink truncate">{product.name}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
          {/* Gallery: front & back shots, swipeable on mobile and stacked on desktop. */}
          <div className="lg:col-span-7 flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar -mx-6 px-6 lg:mx-0 lg:px-0 lg:flex-col lg:gap-4 lg:overflow-visible">
            {(['front', 'back'] as const).map((view) => (
              <div
                key={`${view}-${color.key}`}
                className="snap-center shrink-0 w-[82%] sm:w-[60%] lg:w-full rounded-3xl overflow-hidden bg-[#f3f3f5] shimmer hairline-border"
              >
                <FadeImage
                  src={images[view]}
                  alt={`${product.name}, ${view} view`}
                  width={1200}
                  height={1500}
                  className="block w-full h-auto"
                />
              </div>
            ))}
          </div>

          {/* Product info */}
          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-28 space-y-8">
              <div className="space-y-3">
                <div className="text-[13px] text-accent-ink font-medium">{product.category}</div>
                <h1 className="font-headline text-4xl sm:text-5xl font-bold tracking-tight text-ink leading-tight text-balance">
                  {product.name}
                </h1>
                <div className="font-headline text-2xl font-medium text-ink">{formatPrice(product)}</div>
                <p className="text-[15px] sm:text-[17px] text-ink-3 leading-relaxed">{product.description}</p>
              </div>

              {/* Colour */}
              <div className="space-y-3">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-ink-3">Colour</span>
                  <span className="text-ink font-medium">{color.name}</span>
                </div>
                <div className="flex items-center gap-3" role="radiogroup" aria-label="Colour">
                  {colors.map((c) => (
                    <button
                      key={c.key || 'main'}
                      role="radio"
                      aria-checked={c.key === color.key}
                      aria-label={c.name}
                      title={c.name}
                      onClick={() => pickColor(c)}
                      className={`w-9 h-9 rounded-full ring-offset-2 ring-offset-page transition-all cursor-pointer ${
                        c.key === color.key ? 'ring-2 ring-accent' : 'ring-1 ring-line/15 hover:ring-line/40'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>

              {/* Size */}
              <div className="space-y-3">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-ink-3">Size</span>
                  <span className="text-ink font-medium">{size}</span>
                </div>
                <div className="grid grid-cols-6 gap-2">
                  {SIZES.map((s) => (
                    <button
                      key={s}
                      onClick={() => setSize(s)}
                      aria-pressed={size === s}
                      className={`py-2.5 rounded-xl text-[13px] font-medium border transition-colors cursor-pointer ${
                        size === s
                          ? 'bg-ink-solid text-white border-ink-solid dark:border-accent'
                          : 'bg-surface text-ink border-line/10 hover:border-line/30'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              {/* Actions */}
              <div className="space-y-3">
                <button
                  onClick={openTryOn}
                  className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 bg-ink-solid hover:bg-ink-solid-hover text-white text-[15px] font-medium rounded-full transition-all shadow-sm active:scale-[0.98] cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-accent" />
                  <span>Try it on live</span>
                </button>

                <button
                  onClick={addToBag}
                  className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 bg-surface hover:bg-surface-2 text-ink text-[15px] font-medium rounded-full hairline-border-dark transition-colors shadow-sm active:scale-[0.98] cursor-pointer"
                >
                  {added ? <Check className="w-4 h-4" /> : <ShoppingBag className="w-4 h-4" />}
                  <span>{added ? 'Added to bag' : 'Add to bag'}</span>
                </button>
                <p role="status" className="sr-only">
                  {added ? `${product.name}, ${color.name}, size ${size}, added to bag` : ''}
                </p>

                <p className="text-[12px] text-ink-3 text-center leading-relaxed">
                  See it on you in real time with your camera. Live try-on powered by Decart.
                </p>
              </div>

              {/* Details */}
              <div className="border-t border-line/[0.08] divide-y divide-line/[0.08]">
                {product.details.map((detail) => (
                  <details key={detail.title} className="group py-4">
                    <summary className="flex items-center justify-between cursor-pointer list-none [&::-webkit-details-marker]:hidden text-[15px] font-medium text-ink">
                      {detail.title}
                      <ChevronDown className="w-4 h-4 text-ink-3 transition-transform group-open:rotate-180" />
                    </summary>
                    <p className="pt-3 text-[13px] text-ink-3 leading-relaxed">{detail.body}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* More to try on */}
        <section className="mt-24 space-y-8">
          <h2 className="font-headline text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
            More to try on
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
            {others.map((p) => (
              <a key={p.slug} href={`/try-on/?product=${p.slug}`} className="group block space-y-3">
                <div className="rounded-3xl overflow-hidden bg-[#f3f3f5] shimmer hairline-border">
                  <FadeImage
                    src={productImages(p).front}
                    alt={p.name}
                    loading="lazy"
                    width={1200}
                    height={1500}
                    className="block w-full h-auto group-hover:scale-[1.02] transition-transform duration-500"
                  />
                </div>
                <div className="flex items-baseline justify-between gap-3 text-[15px]">
                  <span className="font-medium text-ink">{p.name}</span>
                  <span className="text-ink-3 shrink-0">{formatPrice(p)}</span>
                </div>
              </a>
            ))}
          </div>
        </section>
      </main>

      <ShopFooter />

      {tryOnOpen && <LiveTryOn product={product} colorKey={color.key} onClose={closeTryOn} />}
    </div>
  );
}
