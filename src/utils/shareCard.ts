// Share cards: a look turned into a branded portrait image (photo, WearLens logo, shirt name
// and price) that can go straight to Instagram, WhatsApp and so on. Phones get the system share
// sheet; browsers that can't share files download the card instead.

export interface ShareCardInput {
  image: Blob; // the try-on photo
  name: string; // shirt name
  detail: string; // price, or "Your own top"
  file: string; // file name without extension
}

const WIDTH = 1080;
const HEIGHT = 1350; // 4:5, the portrait size Instagram shows in full
const PAD = 56;
const FOOTER = 230;
const ACCENT = '#ff6a13';
const INK = '#1d1d1f';
const MUTED = '#6e6e73';

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Shortens text with an ellipsis so it fits in maxWidth.
function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) out = out.slice(0, -1);
  return `${out.trimEnd()}…`;
}

export async function makeShareCard({ image, name, detail }: ShareCardInput): Promise<Blob> {
  // The card uses the site's fonts; make sure they're loaded before drawing.
  await Promise.all([
    document.fonts.load('700 56px Syne'),
    document.fonts.load('500 32px "Space Grotesk"'),
  ]).catch(() => undefined);
  const bitmap = await createImageBitmap(image);

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');

  ctx.fillStyle = '#f5f6f9';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Photo, cropped to fill the frame like object-fit: cover.
  const frameW = WIDTH - PAD * 2;
  const frameH = HEIGHT - PAD - FOOTER;
  const scale = Math.max(frameW / bitmap.width, frameH / bitmap.height);
  const drawW = bitmap.width * scale;
  const drawH = bitmap.height * scale;
  ctx.save();
  roundedRect(ctx, PAD, PAD, frameW, frameH, 40);
  ctx.clip();
  ctx.fillStyle = '#111113';
  ctx.fillRect(PAD, PAD, frameW, frameH);
  ctx.drawImage(bitmap, PAD + (frameW - drawW) / 2, PAD + (frameH - drawH) / 2, drawW, drawH);
  ctx.restore();
  bitmap.close();

  // "Tried on live" badge over the photo.
  ctx.font = '500 26px "Space Grotesk", sans-serif';
  const badge = 'Tried on live';
  const badgeW = ctx.measureText(badge).width + 76;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundedRect(ctx, PAD + 28, PAD + 28, badgeW, 56, 28);
  ctx.fill();
  ctx.fillStyle = ACCENT;
  ctx.beginPath();
  ctx.arc(PAD + 58, PAD + 56, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(badge, PAD + 80, PAD + 57);

  // Footer: shirt name and price on the left, WearLens logo on the right.
  const footerTop = HEIGHT - FOOTER;
  ctx.textBaseline = 'alphabetic';
  ctx.font = '700 40px Syne, sans-serif';
  const logoW = ctx.measureText('WearLens').width + 34;

  ctx.fillStyle = INK;
  ctx.font = '700 50px Syne, sans-serif';
  ctx.fillText(fit(ctx, name, frameW - logoW - 40), PAD, footerTop + 110);
  ctx.fillStyle = MUTED;
  ctx.font = '500 32px "Space Grotesk", sans-serif';
  ctx.fillText(detail, PAD, footerTop + 162);

  const logoX = WIDTH - PAD - logoW;
  ctx.fillStyle = ACCENT;
  ctx.beginPath();
  ctx.arc(logoX + 9, footerTop + 96, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = '700 40px Syne, sans-serif';
  ctx.fillText('WearLens', logoX + 34, footerTop + 110);
  ctx.fillStyle = MUTED;
  ctx.font = '500 24px "Space Grotesk", sans-serif';
  const host = window.location.host;
  ctx.fillText(host, WIDTH - PAD - ctx.measureText(host).width, footerTop + 158);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not make the card'))), 'image/jpeg', 0.92)
  );
}

export type ShareResult = 'shared' | 'downloaded' | 'cancelled';

export async function shareLook(input: ShareCardInput): Promise<ShareResult> {
  const card = await makeShareCard(input);
  const file = new File([card], `wearlens-${input.file}-card.jpg`, { type: 'image/jpeg' });

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: `Me in the ${input.name}`, text: 'Tried on live with WearLens' });
      return 'shared';
    } catch (err) {
      if ((err as DOMException).name === 'AbortError') return 'cancelled';
      // Anything else: fall through to a download.
    }
  }

  const url = URL.createObjectURL(card);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
