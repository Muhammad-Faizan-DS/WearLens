import { useEffect } from 'react';
import { ShoppingBag, Trash2, X } from 'lucide-react';
import { PRODUCTS, formatPrice, productImages, getColor } from '../data/products';
import { bagCount, removeFromBag, useBag } from '../data/bag';
import { FadeImage } from './FadeImage';

interface BagDrawerProps {
  onClose: () => void;
}

export function BagDrawer({ onClose }: BagDrawerProps) {
  const bag = useBag();
  const lines = bag
    .map((item) => ({ item, product: PRODUCTS.find((p) => p.slug === item.slug) }))
    .filter((line): line is { item: typeof line.item; product: NonNullable<typeof line.product> } => !!line.product);
  const count = bagCount(bag);
  const subtotal = lines.reduce((sum, { item, product }) => sum + product.price * item.quantity, 0);
  const currency = lines[0]?.product.currency ?? 'USD';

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
      aria-label="Your bag"
      className="fixed inset-0 z-[70] flex justify-end bg-[#0b0b0d]/40 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-md h-full bg-page-2 shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-6 py-5 border-b border-line/5">
          <div>
            <div className="font-headline text-[19px] font-semibold text-ink">Your bag</div>
            <div className="text-[13px] text-ink-3">
              {count === 0 ? 'Nothing in here yet' : `${count} ${count === 1 ? 'item' : 'items'}`}
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close bag"
            className="p-2 rounded-full hover:bg-line/5 text-ink-3 hover:text-ink transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {lines.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-8 gap-4">
            <div className="w-14 h-14 rounded-full bg-accent-soft flex items-center justify-center">
              <ShoppingBag className="w-6 h-6 text-accent-ink" />
            </div>
            <p className="text-[15px] text-ink-3 max-w-xs leading-relaxed">
              Try a piece on live, then add the one you like to your bag.
            </p>
            <a
              href="/try-on/"
              className="px-6 py-3 bg-ink-solid hover:bg-ink-solid-hover text-white text-[14px] font-medium rounded-full transition-colors"
            >
              Browse the shop
            </a>
          </div>
        ) : (
          <>
            <ul className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-line/[0.06]">
              {lines.map(({ item, product }) => {
                const color = getColor(product, item.color);
                const href = `/try-on/?product=${product.slug}${color.key ? `&color=${color.key}` : ''}`;
                return (
                <li key={`${item.slug}-${item.size}-${color.key}`} className="flex gap-4 py-4">
                  <a
                    href={href}
                    className="w-20 shrink-0 rounded-xl overflow-hidden bg-[#f3f3f5] shimmer hairline-border"
                  >
                    <FadeImage src={productImages(product, color.key).front} alt={`${product.name} in ${color.name}`} width={1200} height={1500} className="block w-full h-auto" />
                  </a>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <a
                        href={href}
                        className="font-medium text-[15px] text-ink leading-snug hover:underline"
                      >
                        {product.name}
                      </a>
                      <span className="text-[14px] text-ink shrink-0">
                        {formatPrice({ ...product, price: product.price * item.quantity })}
                      </span>
                    </div>
                    <div className="text-[13px] text-ink-3 mt-1">
                      {color.name} · Size {item.size} · Qty {item.quantity}
                    </div>
                    <button
                      onClick={() => removeFromBag(item.slug, item.size, color.key)}
                      className="mt-2 inline-flex items-center gap-1.5 text-[12px] text-ink-3 hover:text-ink transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                </li>
                );
              })}
            </ul>

            <div className="border-t border-line/5 px-6 py-5 space-y-3 bg-surface">
              <div className="flex items-center justify-between text-[15px]">
                <span className="text-ink-3">Subtotal</span>
                <span className="font-headline font-semibold text-ink">
                  {new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(subtotal)}
                </span>
              </div>
              <button
                disabled
                className="w-full py-3.5 rounded-full bg-ink-solid text-white text-[15px] font-medium opacity-40 cursor-not-allowed"
              >
                Checkout
              </button>
              <p className="text-[12px] text-ink-3 text-center">This is a demo store, so checkout is switched off.</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
