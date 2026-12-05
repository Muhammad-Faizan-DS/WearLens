import { useCallback, useEffect, useState } from 'react';
import { Menu, Moon, X, Sparkles, ShoppingBag, Sun } from 'lucide-react';
import { BagDrawer } from './BagDrawer';
import { bagCount, useBag } from '../data/bag';
import { setTheme, useTheme } from '../data/theme';

interface NavigationProps {
  onTryOn: () => void;
}

// Absolute paths so the links also work from the try-on shop page.
const NAV_ITEMS = [
  { href: '/#atelier', label: 'Atelier' },
  { href: '/#how-it-works', label: 'How it works' },
  { href: '/#philosophy', label: 'Philosophy' },
  { href: '/#result', label: 'Result' },
  { href: '/try-on/', label: 'Shop' },
  { href: '/try-on/?view=looks', label: 'My Looks' },
];

export function Navigation({ onTryOn }: NavigationProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bagOpen, setBagOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const count = bagCount(useBag());
  const theme = useTheme();
  const closeBag = useCallback(() => setBagOpen(false), []);

  // Once the page scrolls, the bar gets a frosted background so content doesn't run
  // underneath the logo.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleNavClick = () => {
    setMobileMenuOpen(false);
  };

  const handleTryOnClick = () => {
    onTryOn();
    setMobileMenuOpen(false);
  };

  const openBag = () => {
    setMobileMenuOpen(false);
    setBagOpen(true);
  };

  return (
    <>
      <header
        style={{ viewTransitionName: 'site-header' }}
        className={`fixed top-0 left-0 right-0 z-50 transition-[background-color,box-shadow,backdrop-filter] duration-300 ${
          scrolled || mobileMenuOpen
            ? 'bg-page/80 backdrop-blur-xl shadow-[0_1px_0_var(--color-hairline)]'
            : 'bg-transparent'
        }`}
      >
        <div className="max-w-7xl mx-auto px-6 h-16 sm:h-20 flex items-center justify-between">
          {/* Brand wordmark */}
          <a
            href="/"
            className="font-headline text-xl font-bold text-ink hover:text-ink transition-colors whitespace-nowrap flex items-center gap-2"
          >
            <span className="w-2 h-2 rounded-full bg-accent" />
            <span>WearLens</span>
          </a>

          {/* Center floating segmented pill bar */}
          <nav className="hidden lg:flex items-center gap-1 p-1 glass-pill rounded-full shadow-sm font-subline text-[13px] text-ink-2 font-medium">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={handleNavClick}
                className="px-4 py-1.5 rounded-full hover:bg-line/5 hover:text-ink transition-all"
              >
                {item.label}
              </a>
            ))}
          </nav>

          {/* Right actions */}
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className="p-2.5 rounded-full glass-pill text-ink hover:bg-surface transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={openBag}
              aria-label={`Open bag, ${count} ${count === 1 ? 'item' : 'items'}`}
              className="relative p-2.5 rounded-full glass-pill text-ink hover:bg-surface transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              {count > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-accent text-white text-[10px] font-semibold leading-[18px] text-center">
                  {count}
                </span>
              )}
            </button>

            <button
              onClick={handleTryOnClick}
              className="hidden sm:inline-flex items-center gap-2 px-5 py-2 text-[13px] font-subline font-medium text-white bg-ink-solid hover:bg-ink-solid-hover active:scale-95 rounded-full transition-all duration-200 whitespace-nowrap shadow-sm cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-accent" />
              <span>Try It On</span>
            </button>

            {/* Mobile menu trigger */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2.5 rounded-full glass-pill text-ink cursor-pointer"
              aria-label="Toggle menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile drawer menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-surface/95 backdrop-blur-2xl border-b border-line/5 px-6 py-6 space-y-4 shadow-xl">
            <div className="flex flex-col space-y-3 font-subline text-sm font-medium text-ink">
              {NAV_ITEMS.map((item) => (
                <a key={item.href} href={item.href} onClick={handleNavClick} className="py-2 border-b border-line/[0.05]">
                  {item.label}
                </a>
              ))}
            </div>

            <div className="pt-2">
              <button
                onClick={handleTryOnClick}
                className="w-full py-3 bg-ink-solid hover:bg-ink-solid-hover text-white text-[13px] font-subline font-medium rounded-full shadow-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-accent" />
                <span>Try It On Now</span>
              </button>
            </div>
          </div>
        )}
      </header>

      {bagOpen && <BagDrawer onClose={closeBag} />}
    </>
  );
}
