import { useState } from 'react';
import { ArrowRight, Camera, Shirt, Sparkles } from 'lucide-react';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { PRODUCTS, productImages } from '../data/products';
import { FadeImage } from './FadeImage';

// A screen recording of the live try-on goes here. Until the file exists the section shows a
// mock-up of the try-on screen built from the product shots instead.
const DEMO_VIDEO = '/demo/try-on-demo.mp4';
const DEMO_POSTER = '/demo/try-on-demo.jpg';

const STEPS = [
  { icon: Shirt, title: 'Pick a piece', body: 'Choose any shirt in the shop. Every one supports live try-on.' },
  { icon: Camera, title: 'Turn on your camera', body: 'Stand back so your upper body is in frame. Nothing to install.' },
  { icon: Sparkles, title: 'See it on you, live', body: 'The garment appears on you in real time. Switch shirts mid-session and snap a photo.' },
];

const BADGES = ['Real-time video', 'Runs in your browser', 'No app needed'];

function TryOnMockup() {
  const featured = PRODUCTS[1];
  return (
    <div className="absolute inset-0 flex flex-col p-3 sm:p-4 gap-3">
      <div className="relative flex-1 min-h-0 rounded-2xl overflow-hidden bg-[#f3f3f5] shimmer flex items-center justify-center">
        <FadeImage
          src={productImages(featured).front}
          alt={`${featured.name} in the live try-on`}
          className="h-full w-auto object-contain"
        />
        <div className="absolute top-3 left-3 flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/50 backdrop-blur text-white text-[11px] font-medium">
          <span className="w-1.5 h-1.5 rounded-full bg-[#ff3b30] animate-pulse" />
          Live
          <span className="text-white/60 font-mono">0:24 / 3:00</span>
        </div>
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-2 pl-1.5 pr-3.5 py-1.5 rounded-full bg-white/90 text-[#1d1d1f] text-[12px] font-medium">
          <span className="w-6 h-6 rounded-full bg-accent flex items-center justify-center">
            <Camera className="w-3 h-3 text-white" />
          </span>
          Snapshot
        </div>
      </div>
      <div className="h-[19%] shrink-0 grid grid-cols-4 gap-2">
        {PRODUCTS.map((p) => (
          <div
            key={p.slug}
            className={`h-full rounded-lg overflow-hidden bg-[#f3f3f5] shimmer border-2 ${p.slug === featured.slug ? 'border-accent' : 'border-transparent'}`}
          >
            <FadeImage src={productImages(p).front} alt="" loading="lazy" className="block w-full h-full object-contain" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function TryOnDemoSection() {
  const [videoFailed, setVideoFailed] = useState(false);
  const headRef = useScrollReveal<HTMLDivElement>({ stagger: 0.1, yOffset: 20, duration: 0.85 });
  const bodyRef = useScrollReveal<HTMLDivElement>({ stagger: 0.12, yOffset: 24, duration: 0.85 });

  return (
    // Opaque and above the fixed 3D canvas: the floating shirt passes behind this section.
    <section id="how-it-works" className="relative z-10 bg-page-2 border-y border-line/[0.06] scroll-mt-16">
      <div className="max-w-7xl mx-auto px-6 py-20 sm:py-32">
        <div ref={headRef} className="max-w-2xl mb-14 sm:mb-16 space-y-4">
          <div className="reveal-child text-[13px] font-medium text-accent-ink">How it works</div>
          <h2 className="reveal-child font-headline text-[34px] sm:text-5xl md:text-6xl font-bold tracking-tight text-ink leading-[1.05] text-balance">
            Your camera in. You, wearing it, out<span className="text-accent">.</span>
          </h2>
          <div className="reveal-child flex flex-wrap gap-2 pt-2">
            {BADGES.map((badge) => (
              <span
                key={badge}
                className="px-3 py-1.5 rounded-full bg-accent-soft text-accent-ink text-[12px] font-medium"
              >
                {badge}
              </span>
            ))}
          </div>
        </div>

        <div ref={bodyRef} className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
          {/* Demo: the recording if there is one, otherwise a mock-up of the try-on screen */}
          <div className="reveal-child lg:col-span-7">
            <div className="relative aspect-[4/5] sm:aspect-[4/3] rounded-[28px] overflow-hidden bg-[#111113] shadow-2xl ring-1 ring-line/5">
              {videoFailed ? (
                <TryOnMockup />
              ) : (
                <video
                  className="absolute inset-0 w-full h-full object-cover"
                  src={DEMO_VIDEO}
                  poster={DEMO_POSTER}
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  aria-label="Screen recording of the live try-on"
                  onError={() => setVideoFailed(true)}
                />
              )}
            </div>
          </div>

          {/* Steps */}
          <div className="reveal-child lg:col-span-5">
            <ol className="space-y-8">
              {STEPS.map(({ icon: Icon, title, body }, i) => (
                <li key={title} className="flex gap-5">
                  <div className="shrink-0 flex flex-col items-center">
                    <div className="w-12 h-12 rounded-2xl bg-surface hairline-border-dark shadow-sm flex items-center justify-center">
                      <Icon className="w-5 h-5 text-accent" />
                    </div>
                  </div>
                  <div className="pt-1">
                    <div className="font-mono text-[11px] text-ink-3 mb-1">0{i + 1}</div>
                    <h3 className="font-headline text-[20px] font-bold text-ink leading-snug">{title}</h3>
                    <p className="text-[14px] text-ink-2 leading-relaxed mt-1">{body}</p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="flex flex-wrap items-center gap-3 mt-10">
              <a
                href="/try-on/"
                className="group inline-flex items-center gap-2 px-6 py-3 bg-ink-solid hover:bg-ink-solid-hover text-white text-[15px] font-medium rounded-full transition-all shadow-sm active:scale-95"
              >
                <span>Try it yourself</span>
                <ArrowRight className="w-4 h-4 text-accent group-hover:translate-x-0.5 transition-transform" />
              </a>
              <a
                href="/try-on/"
                className="inline-flex items-center px-6 py-3 bg-surface hover:bg-surface-2 text-ink text-[15px] font-medium rounded-full hairline-border-dark transition-colors shadow-sm active:scale-95"
              >
                Browse the shop
              </a>
            </div>
            <a
              href="/behind-the-scenes/"
              className="group mt-6 inline-flex items-center gap-1.5 text-[14px] font-medium text-ink-2 hover:text-ink transition-colors"
            >
              How it's built
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
