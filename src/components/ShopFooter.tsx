import { ArrowLeft } from 'lucide-react';

export function ShopFooter() {
  return (
    <footer className="border-t border-black/5 bg-white">
      <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col md:flex-row items-center justify-between gap-4 text-[13px] text-[#86868b] font-medium">
        <a
          href="/"
          className="font-headline text-[17px] font-bold tracking-tight text-[#1d1d1f] hover:opacity-70 transition-opacity flex items-center gap-2"
        >
          <span className="w-2 h-2 rounded-full bg-accent" />
          WearLens
        </a>
        <a href="/" className="inline-flex items-center gap-1.5 hover:text-[#1d1d1f] transition-colors">
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to the atelier</span>
        </a>
        <div>&copy; 2026 WearLens</div>
      </div>
    </footer>
  );
}
