import { ArrowLeft } from 'lucide-react';

export function ShopFooter() {
  return (
    <footer className="border-t border-line/5 bg-surface">
      <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col md:flex-row items-center justify-between gap-4 text-[13px] text-ink-3 font-medium">
        <a
          href="/"
          className="font-headline text-[17px] font-bold tracking-tight text-ink hover:opacity-70 transition-opacity flex items-center gap-2"
        >
          <span className="w-2 h-2 rounded-full bg-accent" />
          WearLens
        </a>
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
          <a href="/" className="inline-flex items-center gap-1.5 hover:text-ink transition-colors">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to the atelier</span>
          </a>
          <a href="/behind-the-scenes/" className="hover:text-ink transition-colors">
            Behind the scenes
          </a>
        </div>
        <div>&copy; 2026 WearLens</div>
      </div>
    </footer>
  );
}
