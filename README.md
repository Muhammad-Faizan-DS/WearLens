<div align="center">

# WearLens

### Try it on. Live.
**Point your camera. See the garment on you in real time.**

[**▶ Live demo**](https://wear-lens.vercel.app) · [**Try-on shop**](https://wear-lens.vercel.app/try-on/)

![React](https://img.shields.io/badge/React_19-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=threedotjs&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=flat-square&logo=vercel&logoColor=white)

</div>

---

## ⚡ What's inside

| | Feature | Status |
|---|---|---|
| 🎥 | **Live try-on.** Your camera is streamed over WebRTC to Decart's Lucy VTON model (on fal.ai, or Decart's own API), and the garment comes back on you in real time. | ✅ Working |
| 🛍️ | **Try-on shop** (`/try-on/`): product grid, product pages and a bag that remembers what you add. Pick a piece and it swaps onto you live. | ✅ Working |
| 📸 | **Snapshots** of your live try-on, saved as a photo. | ✅ Working |
| 👕 | **Try any top**: upload a photo of your own garment (with an optional description) and wear it live. | ✅ Working |
| 🖼️ | **My Looks** (`/try-on/?view=looks`): every snapshot saved in your browser, with download, delete and a side-by-side **compare**. | ✅ Working |
| 🧭 | **Guided first try-on**: three tips before the camera starts and a framing outline while it connects. | ✅ Working |
| 🖼️ | **Photo mode**: no camera? Try clothes on using a photo of yourself. | ✅ Working |
| 📤 | **Share cards**: any look becomes a branded image (photo, shirt, price, logo) for the phone share sheet. | ✅ Working |
| 📽️ | **Presentation mode**: press **P** in the try-on for a full-screen layout made for projectors. | ✅ Working |
| 🎨 | **Colour variants**: every shirt comes in three colours, with swatches in the shop, on product pages and inside the live try-on. | ✅ Working |
| 🌙 | **Dark mode**: follows your system, with a toggle in the nav that's remembered. | ✅ Working |
| 🔍 | **Behind the scenes** (`/behind-the-scenes/`): how it works, what stays private, the stack, design decisions and *About this project*. | ✅ Working |
| ✨ | **Page transitions**: pages cross-fade into each other (Chrome, Edge and recent Safari; other browsers just load normally). | ✅ Working |
| ⚡ | **Light on phones**: 0.6 MB before you scroll (the other 3D models load on first scroll); images fade in over a placeholder. | ✅ Working |
| 🧵 | **Scroll-driven 3D landing page.** A Three.js shirt moves through the story as you scroll (GSAP + lazy-loaded 3D chunk). | ✅ Working |
| 🧑‍🎨 | **AI stylist** and **wardrobe** experience. | 🎨 Design prototype with sample content |
| 🏬 | **Embeddable try-on widget for stores.** | 🎨 Design prototype (the embed snippet is a placeholder) |

## 🔐 Built so the API key stays private

The browser never sees a permanent key. A serverless function (`api/realtime-token.ts`) mints a **short-lived token** that:

- expires within **2 minutes**
- works **only with the try-on model**
- and sessions stop at **3 minutes**, so one visitor can't run up the bill

Two providers run the same model: **fal.ai** (used when `FAL_KEY` is set) and **Decart** (`DECART_API_KEY`). Switching is a setting on the server; the site follows it. `TRYON_PROVIDER=decart` or `=fal` forces one.

## 🚀 Run it locally

```bash
git clone https://github.com/Muhammad-Faizan-DS/WearLens.git
cd WearLens
npm install
cp .env.example .env.local     # then set FAL_KEY (fal.ai) or DECART_API_KEY (platform.decart.ai)
npm run dev
```

Open **http://localhost:3000**, then go to **/try-on/** to use the live camera try-on. The code only reads `FAL_KEY`, `DECART_API_KEY` and `TRYON_PROVIDER`; the other keys in `.env.example` are left over from the project template.

**Demo video:** the "How it works" section on the homepage plays `public/demo/try-on-demo.mp4` (with `public/demo/try-on-demo.jpg` as its poster). Until that file exists it shows a mock-up of the try-on screen instead.

Deploys to Vercel as-is (`vercel.json` is included). Add `FAL_KEY` (or `DECART_API_KEY`) under Project Settings → Environment Variables.

## 🧱 Stack

**React 19 · TypeScript · Vite · Tailwind CSS 4 · Three.js · GSAP · Decart realtime SDK · fal.ai client · Vercel serverless**

## 📁 Project map

```
WearLens/
├── src/                  # landing page, 3D scenes, try-on shop UI
│   ├── components/       # LiveTryOn, TryOnProductPage, 3D scenes, sections
│   └── data/products.ts  # try-on catalogue (prices are placeholders)
├── try-on/index.html     # entry for the /try-on/ shop page
├── behind-the-scenes/    # entry for the behind-the-scenes page
├── scripts/recolor-products.py # makes the colour-variant shots from the product renders
├── api/realtime-token.ts # mints short-lived fal / Decart tokens
└── public/               # product shots and 3D models
```

## 🗺️ Next

- Real product photos for each colour (the extra colours are recoloured from the renders)
- Wire the stylist to a real model
- A genuine embeddable store widget

---

<div align="center">

Built by [**Muhammad Faizan**](https://github.com/Muhammad-Faizan-DS)

</div>
