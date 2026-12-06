import { useCallback, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Box,
  Camera,
  Cloud,
  Code2,
  Github,
  HardDrive,
  KeyRound,
  Layers,
  Monitor,
  Palette,
  Server,
  Share2,
  ShieldCheck,
  Sparkles,
  Timer,
  Wand2,
  Zap,
  BookOpen,
  Target,
  Ban,
  FlaskConical,
} from 'lucide-react';
import { Navigation } from './Navigation';
import { LiveTryOn } from './LiveTryOn';
import { ShopFooter } from './ShopFooter';
import { PRODUCTS } from '../data/products';

// /behind-the-scenes/: how WearLens works, what it keeps private, and what it's built with.

const NODES = [
  {
    icon: Monitor,
    title: 'Your browser',
    body: 'The WearLens page. Grabs your camera (or a photo) and shows the try-on video that comes back.',
  },
  {
    icon: Server,
    title: 'Token function',
    body: 'A tiny serverless function on Vercel. Holds the secret Decart key and hands out 60-second passes.',
  },
  {
    icon: Cloud,
    title: 'Decart Lucy VTON',
    body: "A real-time virtual try-on model on Decart's GPUs. Redraws every frame with the garment on you.",
  },
];

const STEPS = [
  { title: 'You pick a shirt', body: 'Each shirt has a product photo and a short written description of the garment.' },
  {
    title: 'The page asks for a pass',
    body: 'It calls /api/realtime-token. The function uses the secret key to create a token that expires in 60 seconds, only works with the try-on model and caps the session at 3 minutes.',
  },
  {
    title: 'Your video goes live',
    body: 'Using that token, the browser opens a WebRTC connection (the same tech as video calls) straight to Decart and sends your camera feed plus the shirt photo and description.',
  },
  {
    title: 'The model dresses you',
    body: 'Lucy VTON redraws each frame with the shirt on you and streams it back, fast enough to move around in. Picking another shirt sends a new photo over the same connection.',
  },
  {
    title: 'Snapshots stay with you',
    body: 'Snapshot grabs the current frame in the browser. It is saved in this browser (IndexedDB) for My Looks, and only leaves your device if you share it.',
  },
];

const PRIVACY = [
  { icon: KeyRound, title: 'The API key', where: 'Server only', body: 'The permanent key never reaches the browser. Visitors only ever get a short-lived token.' },
  { icon: Camera, title: 'Your camera video', where: 'Decart, while live', body: 'Streamed only during a session, which stops after 3 minutes at most. WearLens never records it.' },
  { icon: HardDrive, title: 'Your looks', where: 'This browser', body: 'Saved in IndexedDB on your device. Nothing is uploaded; Clear all wipes them.' },
  { icon: Timer, title: 'Your bag', where: 'This browser', body: 'Kept in localStorage so it survives a refresh. Checkout is switched off in this demo store.' },
];

const STACK = [
  { icon: Code2, name: 'React 19 + TypeScript', use: 'The whole interface, written as typed components' },
  { icon: Zap, name: 'Vite', use: 'Dev server and build, with three pages: home, shop and this one' },
  { icon: Palette, name: 'Tailwind CSS 4', use: 'Styling, with the colours and fonts set as design tokens' },
  { icon: Box, name: 'Three.js + GSAP', use: 'The 3D shirts on the home page that move as you scroll' },
  { icon: Wand2, name: 'Decart realtime SDK', use: 'The WebRTC connection to the live try-on model' },
  { icon: Server, name: 'Vercel', use: 'Hosting, plus the serverless function that mints tokens' },
  { icon: HardDrive, name: 'IndexedDB', use: 'Stores your snapshots for My Looks, in the browser' },
  { icon: Share2, name: 'Canvas + Web Share', use: 'Builds the share cards and opens the phone share sheet' },
];

// "About this project": the why, the scope and the plan, from the WearLens project proposal.
const ABOUT = [
  {
    icon: Target,
    title: 'The problem',
    body: 'Product photos show clothes on someone else, so shoppers have to imagine how a piece would look on them. Planning an outfit also means jumping between inspiration, product pages and your own photos. WearLens puts it in one place: pick something and see it on you.',
  },
  {
    icon: BookOpen,
    title: 'The approach',
    body: 'Instead of training a new try-on model, WearLens connects existing AI services into one shopper journey, from choosing a garment to seeing a personal preview, built in short iterations: one complete workflow at a time, tested before moving on.',
  },
  {
    icon: Ban,
    title: 'What it does not claim',
    body: 'A generated preview shows how a piece looks, not how it fits. Sizing, body measurement, fabric comfort and accurate cloth simulation are out of scope, and so are checkout and native apps.',
  },
  {
    icon: FlaskConical,
    title: 'How it will be evaluated',
    body: 'The plan: 30 consented test cases across garments, poses, lighting and appearances, and task sessions with about 10 people. Targets are a median rubric score of 4 out of 5 for visual quality, 80% of tasks completed without help and 90% reliability. These are targets, not results yet.',
  },
];

const DECISIONS = [
  {
    title: 'Live video, not a still render',
    body: 'Most virtual fitting rooms make you upload a photo and wait. Streaming makes it feel like a mirror: you can turn, move and switch shirts mid-session.',
  },
  {
    title: 'Light on phones',
    body: 'The first 3D shirt loads straight away; the other models wait until you scroll. That cut the first download from 4.7 MB to 0.6 MB.',
  },
  {
    title: 'Guided first try-on',
    body: 'First-time visitors get three tips and a head-and-shoulders outline, because the model works best with your upper body in frame.',
  },
  {
    title: 'Works without a camera',
    body: 'Photo mode turns a still photo into a video stream, so laptops without a webcam (or a projector demo) still work.',
  },
  {
    title: 'One accent colour',
    body: 'Everything is black, white and grey apart from one orange, so the clothes are always the most colourful thing on screen. Syne for headlines, Space Grotesk for text.',
  },
  {
    title: 'Honest limits',
    body: 'Sessions are capped, checkout is switched off and prices are placeholders. The page says so instead of pretending.',
  },
];

export function BehindTheScenesPage() {
  const [tryOnOpen, setTryOnOpen] = useState(false);
  const closeTryOn = useCallback(() => setTryOnOpen(false), []);

  return (
    <div className="min-h-screen bg-page text-ink selection:bg-accent/20 font-subline">
      <title>Behind the scenes · WearLens</title>
      <meta name="description" content="How WearLens works: live virtual try-on over WebRTC, what stays private, and the stack it's built with." />

      <Navigation onTryOn={() => setTryOnOpen(true)} />

      <main className="max-w-6xl mx-auto px-6 pt-28 sm:pt-36 pb-24 space-y-24 sm:space-y-32">
        {/* Intro */}
        <header className="max-w-3xl space-y-5">
          <div className="text-[13px] font-medium text-accent-ink">Behind the scenes</div>
          <h1 className="font-headline text-[40px] sm:text-6xl md:text-7xl font-bold tracking-tight text-ink leading-[1.02] text-balance">
            How a shirt ends up on you<span className="text-accent">.</span>
          </h1>
          <p className="text-[16px] sm:text-[19px] text-ink-2 leading-relaxed max-w-2xl">
            WearLens streams your camera to an AI model that redraws you wearing the garment, live. Here is how the pieces
            fit together, what stays private, and the choices behind the design.
          </p>
        </header>

        {/* Architecture */}
        <section aria-labelledby="bts-architecture" className="space-y-8">
          <SectionTitle id="bts-architecture" kicker="The big picture" title="Three parts, one loop" />
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr_auto_1fr] items-stretch gap-3 lg:gap-4">
            {NODES.map(({ icon: Icon, title, body }, i) => (
              <div key={title} className="contents">
                <div className="rounded-3xl bg-surface hairline-border p-6 sm:p-7 flex flex-col gap-4 shadow-sm">
                  <div className="w-12 h-12 rounded-2xl bg-accent-soft flex items-center justify-center">
                    <Icon className="w-5 h-5 text-accent-ink" />
                  </div>
                  <div>
                    <h3 className="font-headline text-[20px] font-bold text-ink">{title}</h3>
                    <p className="text-[14px] text-ink-2 leading-relaxed mt-1.5">{body}</p>
                  </div>
                </div>
                {i < NODES.length - 1 && (
                  <div className="flex lg:flex-col items-center justify-center gap-2 py-1 text-[11px] font-medium text-ink-3">
                    <ArrowDown className="w-4 h-4 text-accent lg:hidden" />
                    <ArrowRight className="w-4 h-4 text-accent hidden lg:block" />
                    <span className="lg:max-w-[84px] lg:text-center">{i === 0 ? 'asks for a 60s token' : 'creates the token'}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="rounded-3xl bg-ink-solid text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6">
            <div className="shrink-0 w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center">
              <Zap className="w-5 h-5 text-accent" />
            </div>
            <p className="text-[15px] sm:text-[16px] text-white/80 leading-relaxed">
              <span className="text-white font-medium">Then the server steps out.</span> With the token, your browser talks to
              Decart directly over WebRTC: your video goes up, the dressed-up video comes back, frame by frame. The token
              function is only used to start the session.
            </p>
          </div>
        </section>

        {/* Step by step */}
        <section aria-labelledby="bts-steps" className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16">
          <div className="lg:col-span-4">
            <SectionTitle id="bts-steps" kicker="Step by step" title="One try-on, from tap to photo" />
          </div>
          <ol className="lg:col-span-8 relative space-y-8 before:absolute before:left-[19px] before:top-2 before:bottom-2 before:w-px before:bg-line/10">
            {STEPS.map(({ title, body }, i) => (
              <li key={title} className="relative flex gap-5">
                <div className="relative shrink-0 w-10 h-10 rounded-full bg-surface hairline-border-dark shadow-sm flex items-center justify-center font-mono text-[13px] font-semibold text-accent-ink">
                  {i + 1}
                </div>
                <div className="pt-1.5">
                  <h3 className="font-headline text-[19px] font-bold text-ink leading-snug">{title}</h3>
                  <p className="text-[15px] text-ink-2 leading-relaxed mt-1">{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Privacy */}
        <section aria-labelledby="bts-privacy" className="space-y-8">
          <SectionTitle id="bts-privacy" kicker="Privacy" title="What goes where" icon={ShieldCheck} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {PRIVACY.map(({ icon: Icon, title, where, body }) => (
              <div key={title} className="rounded-3xl bg-surface hairline-border p-6 flex gap-4">
                <div className="shrink-0 w-11 h-11 rounded-2xl bg-surface-2 flex items-center justify-center">
                  <Icon className="w-5 h-5 text-ink" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h3 className="font-headline text-[18px] font-bold text-ink">{title}</h3>
                    <span className="px-2.5 py-1 rounded-full bg-accent-soft text-accent-ink text-[11px] font-semibold">{where}</span>
                  </div>
                  <p className="text-[14px] text-ink-2 leading-relaxed mt-1.5">{body}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Stack */}
        <section aria-labelledby="bts-stack" className="space-y-8">
          <SectionTitle id="bts-stack" kicker="The stack" title="What it's built with" icon={Layers} />
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {STACK.map(({ icon: Icon, name, use }) => (
              <li key={name} className="rounded-3xl bg-surface hairline-border p-5 sm:p-6 space-y-3">
                <Icon className="w-5 h-5 text-accent" />
                <div>
                  <div className="font-medium text-[15px] text-ink">{name}</div>
                  <div className="text-[13px] text-ink-2 leading-relaxed mt-0.5">{use}</div>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* Design decisions */}
        <section aria-labelledby="bts-decisions" className="space-y-8">
          <SectionTitle id="bts-decisions" kicker="Design decisions" title="Why it works the way it does" icon={Sparkles} />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-10">
            {DECISIONS.map(({ title, body }, i) => (
              <div key={title} className="space-y-2">
                <div className="font-mono text-[11px] text-ink-3">0{i + 1}</div>
                <h3 className="font-headline text-[19px] font-bold text-ink leading-snug">{title}</h3>
                <p className="text-[14px] text-ink-2 leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* About this project */}
        <section aria-labelledby="bts-about" className="space-y-8">
          <SectionTitle id="bts-about" kicker="About this project" title="Why WearLens exists" icon={BookOpen} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ABOUT.map(({ icon: Icon, title, body }) => (
              <div key={title} className="rounded-3xl bg-surface hairline-border p-6 sm:p-7 space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-accent-soft flex items-center justify-center">
                  <Icon className="w-5 h-5 text-accent-ink" />
                </div>
                <h3 className="font-headline text-[19px] font-bold text-ink">{title}</h3>
                <p className="text-[14px] text-ink-2 leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Credits */}
        <section aria-labelledby="bts-credits" className="rounded-[32px] bg-surface hairline-border p-8 sm:p-12 flex flex-col md:flex-row md:items-center md:justify-between gap-8">
          <div className="space-y-3 max-w-xl">
            <div className="text-[13px] font-medium text-accent-ink">Credits</div>
            <h2 id="bts-credits" className="font-headline text-3xl sm:text-4xl font-bold tracking-tight text-ink">
              Built by Muhammad Faizan
            </h2>
            <p className="text-[15px] text-ink-2 leading-relaxed">
              Live try-on powered by Decart's Lucy VTON model. 3D shirts rendered with Three.js. Hosted on Vercel.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => setTryOnOpen(true)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-ink-solid hover:bg-ink-solid-hover text-white text-[14px] font-medium rounded-full transition-colors cursor-pointer active:scale-95"
            >
              <Sparkles className="w-4 h-4 text-accent" />
              Try it on live
            </button>
            <a
              href="https://github.com/Muhammad-Faizan-DS/WearLens"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3 bg-surface hover:bg-surface-2 text-ink text-[14px] font-medium rounded-full hairline-border-dark transition-colors"
            >
              <Github className="w-4 h-4" />
              Source code
            </a>
          </div>
        </section>
      </main>

      <ShopFooter />
      {tryOnOpen && <LiveTryOn product={PRODUCTS[0]} onClose={closeTryOn} />}
    </div>
  );
}

interface SectionTitleProps {
  id: string;
  kicker: string;
  title: string;
  icon?: typeof Sparkles;
}

function SectionTitle({ id, kicker, title, icon: Icon }: SectionTitleProps) {
  return (
    <div className="space-y-2">
      <div className="inline-flex items-center gap-1.5 text-[13px] font-medium text-accent-ink">
        {Icon && <Icon className="w-4 h-4" />}
        {kicker}
      </div>
      <h2 id={id} className="font-headline text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-ink leading-[1.05]">
        {title}
      </h2>
    </div>
  );
}
