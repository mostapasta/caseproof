// "Studio photo": two of the designer's phone screens placed into a real product photo
// (two floating iPhones), at exactly the photo's angles. Built in the browser, saved as one image,
// so it works everywhere a screen does, downloads included.
//
// The photo comes in three parts (made once from the original): the photo with both screens blanked,
// the front phone's edge where it covers the back phone, and the two notches that sit on top.

const DIR = "/mockups/studio";
const SIZE = { w: 1800, h: 1200 };
type Pt = [number, number];
// Each screen's corners in the photo: top-left, top-right, bottom-right, bottom-left
const FRONT: Pt[] = [
  [492.9, 110.8],
  [865.9, 80.7],
  [1077.7, 854.2],
  [693.2, 899.0],
];
const BACK: Pt[] = [
  [1101.6, 280.9],
  [1415.2, 328.5],
  [1159.8, 1120.0],
  [848.1, 1051.0],
];
const COVER_AT: Pt = [890, 555]; // where "front-over-back.png" goes
const ISLANDS_AT: Pt = [640, 95]; // where "islands.png" goes
const SCREEN_RATIO = 1179 / 2556; // the photo's screens are iPhone-shaped

/** Is a screen the right shape for the studio photo (a phone screen)? */
export const fitsStudio = (w: number, h: number) => h > w * 1.6;

export const STUDIO_NAME = "Studio photo";

export async function composeStudio(front: string, back: string): Promise<Blob> {
  const [base, cover, islands, f, b] = await Promise.all([
    load(`${DIR}/base.jpg`),
    load(`${DIR}/front-over-back.png`),
    load(`${DIR}/islands.png`),
    load(front),
    load(back),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE.w;
  canvas.height = SIZE.h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(base, 0, 0);
  // Each screen is drawn twice: the second pass hides the hairline seams between the small triangles
  const back2 = screen(b);
  warp(ctx, back2, BACK);
  warp(ctx, back2, BACK); // the back phone first
  ctx.drawImage(cover, COVER_AT[0], COVER_AT[1]); // then the front phone's edge over it
  const front2 = screen(f);
  warp(ctx, front2, FRONT);
  warp(ctx, front2, FRONT);
  ctx.drawImage(islands, ISLANDS_AT[0], ISLANDS_AT[1]); // the notches on top
  return new Promise((resolve, reject) => canvas.toBlob((x) => (x ? resolve(x) : reject(new Error("Couldn’t build the photo."))), "image/jpeg", 0.92));
}

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Couldn’t load an image for the studio photo."));
    img.src = src;
  });
}

/** The screen cut to the phone's shape (top kept), with the phone's rounded corners */
function screen(img: HTMLImageElement) {
  const w = img.naturalWidth;
  const h = Math.min(img.naturalHeight, Math.round(w / SCREEN_RATIO));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const rx = w * 0.14;
  const ry = h * 0.065;
  ctx.beginPath();
  ctx.moveTo(rx, 0);
  ctx.lineTo(w - rx, 0);
  ctx.ellipse(w - rx, ry, rx, ry, 0, -Math.PI / 2, 0);
  ctx.lineTo(w, h - ry);
  ctx.ellipse(w - rx, h - ry, rx, ry, 0, 0, Math.PI / 2);
  ctx.lineTo(rx, h);
  ctx.ellipse(rx, h - ry, rx, ry, 0, Math.PI / 2, Math.PI);
  ctx.lineTo(0, ry);
  ctx.ellipse(rx, ry, rx, ry, 0, Math.PI, Math.PI * 1.5);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(img, 0, 0, w, h, 0, 0, w, h);
  return c;
}

/* ---------- Perspective: draw a flat picture into a tilted four-corner shape ---------- */

/** The 3×3 perspective transform that takes the unit square to the four corners */
function squareToQuad(q: Pt[]) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den;
  const h = (dx1 * dy3 - dx3 * dy1) / den;
  return (u: number, v: number): Pt => {
    const w = g * u + h * v + 1;
    return [((x1 - x0 + g * x1) * u + (x3 - x0 + h * x3) * v + x0) / w, ((y1 - y0 + g * y1) * u + (y3 - y0 + h * y3) * v + y0) / w];
  };
}

/** Draws the picture as many small triangles, each with its own flat transform: a close match to true perspective */
function warp(ctx: CanvasRenderingContext2D, src: HTMLCanvasElement, quad: Pt[], cols = 24, rows = 48) {
  const map = squareToQuad(quad);
  const W = src.width;
  const H = src.height;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const u0 = i / cols, u1 = (i + 1) / cols, v0 = j / rows, v1 = (j + 1) / rows;
      const s: Pt[] = [
        [u0 * W, v0 * H],
        [u1 * W, v0 * H],
        [u1 * W, v1 * H],
        [u0 * W, v1 * H],
      ];
      const d = [map(u0, v0), map(u1, v0), map(u1, v1), map(u0, v1)];
      triangle(ctx, src, [s[0], s[1], s[2]], [d[0], d[1], d[2]]);
      triangle(ctx, src, [s[0], s[2], s[3]], [d[0], d[2], d[3]]);
    }
  }
}

function triangle(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, s: Pt[], d: Pt[]) {
  // Grow the triangle a little so neighbours overlap and no hairline gaps show
  const cx = (d[0][0] + d[1][0] + d[2][0]) / 3;
  const cy = (d[0][1] + d[1][1] + d[2][1]) / 3;
  const grow = (p: Pt): Pt => {
    const dx = p[0] - cx, dy = p[1] - cy, len = Math.hypot(dx, dy) || 1;
    return [p[0] + (dx / len) * 0.7, p[1] + (dy / len) * 0.7];
  };
  const g = d.map(grow);
  // The flat transform taking the source triangle onto the target one
  const [[sx0, sy0], [sx1, sy1], [sx2, sy2]] = s;
  const [[dx0, dy0], [dx1, dy1], [dx2, dy2]] = d;
  const den = (sx1 - sx0) * (sy2 - sy0) - (sx2 - sx0) * (sy1 - sy0);
  if (Math.abs(den) < 1e-9) return;
  const a = ((dx1 - dx0) * (sy2 - sy0) - (dx2 - dx0) * (sy1 - sy0)) / den;
  const b = ((dy1 - dy0) * (sy2 - sy0) - (dy2 - dy0) * (sy1 - sy0)) / den;
  const c = ((dx2 - dx0) * (sx1 - sx0) - (dx1 - dx0) * (sx2 - sx0)) / den;
  const dd = ((dy2 - dy0) * (sx1 - sx0) - (dy1 - dy0) * (sx2 - sx0)) / den;
  const e = dx0 - a * sx0 - c * sy0;
  const f = dy0 - b * sx0 - dd * sy0;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(g[0][0], g[0][1]);
  ctx.lineTo(g[1][0], g[1][1]);
  ctx.lineTo(g[2][0], g[2][1]);
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, dd, e, f);
  // Only the part of the picture this triangle needs
  const x = Math.max(0, Math.floor(Math.min(sx0, sx1, sx2)) - 2);
  const y = Math.max(0, Math.floor(Math.min(sy0, sy1, sy2)) - 2);
  const w = Math.min(img.width - x, Math.ceil(Math.max(sx0, sx1, sx2)) + 2 - x);
  const h = Math.min(img.height - y, Math.ceil(Math.max(sy0, sy1, sy2)) + 2 - y);
  ctx.drawImage(img, x, y, w, h, x, y, w, h);
  ctx.restore();
}
