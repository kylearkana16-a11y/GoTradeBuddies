// Prepares the web-ready GoTradeBuddies images from the owner's originals in public/Images, which are never changed.
// taki-mascot.webp is not made here: TAKI was cut out of "TAKI, your personal trading buddy.png" once, by hand-checked matting (P2L-AUTH-R2).
// Run `node scripts/brand-assets.mjs` after an original is replaced. Uses the sharp that Next.js brings. Guide: docs/design/brand.md
import { mkdirSync, statSync } from "node:fs";
import sharp from "sharp";

const FROM = "public/Images";
const TO = "src/assets/brand";
const LOGO = `${FROM}/GoTradeBuddies Flat Wolf Logo.png`;
const TRIO = `${FROM}/TAKI wolf icon trio.png`;
const POSTER = `${FROM}/TAKI Mascot Poster with Updated Wolf Logo.png`;
mkdirSync(TO, { recursive: true });

/** Where the icons sit in the three-icon picture: left is navy, right is white. They are slightly taller than wide, so a square canvas is added around them. */
const NAVY = { left: 36, top: 251, width: 480, height: 512 };
const WHITE = { left: 1020, top: 251, width: 482, height: 516 };
const SIDE = 516;

/** One icon, cut along its own rounded corners, unstretched on a transparent square. */
async function icon(box) {
  const { width, height } = box;
  const corners = Buffer.from(`<svg width="${width}" height="${height}"><rect width="${width}" height="${height}" rx="92" fill="#fff"/></svg>`);
  const cut = await sharp(TRIO).extract(box).ensureAlpha().composite([{ input: corners, blend: "dest-in" }]).png().toBuffer();
  return sharp({ create: { width: SIDE, height: SIDE, channels: 4, background: "#0000" } })
    .composite([{ input: cut, left: Math.round((SIDE - width) / 2), top: Math.round((SIDE - height) / 2) }]).png().toBuffer();
}

/** The letters of the logo in one colour on a transparent ground: how dark a pixel was becomes how solid it is. */
async function wordmark(color) {
  const box = { left: 462, top: 394, width: 1138, height: 134 };
  const { data, info } = await sharp(LOGO).extract(box).greyscale().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0; i < info.width * info.height; i++) {
    const alpha = Math.max(0, Math.min(255, Math.round(((246 - data[i * info.channels]) / 236) * 255)));
    out.set([...color, alpha], i * 4);
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

/** The horizontal logo without its white ground: laid on white it looks exactly like the original, on a pale colour it shows no box. */
async function clearLogo() {
  const { data, info } = await sharp(LOGO).extract({ left: 90, top: 312, width: 1510, height: 288 }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0; i < info.width * info.height; i++) {
    const rgb = [0, 1, 2].map((c) => Math.min(1, data[i * 3 + c] / 246));
    const alpha = 1 - Math.min(...rgb);
    if (alpha > 0.02) out.set([...rgb.map((c) => Math.round(((c - 1 + alpha) / alpha) * 255)), Math.round(alpha * 255)], i * 4);
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

const [light, dark, black, white] = await Promise.all([icon(WHITE), icon(NAVY), wordmark([8, 8, 8]), wordmark([255, 255, 255])]);
const webp = { quality: 90, alphaQuality: 100, effort: 6 };
const small = await sharp(white).resize({ height: 70 }).toBuffer({ resolveWithObject: true });
const jobs = {
  [`${TO}/icon-light.webp`]: sharp(light).resize(128).webp(webp),
  [`${TO}/icon-dark.webp`]: sharp(dark).resize(128).webp(webp),
  // A stencil: the stylesheet fills it with the text colour of the theme.
  [`${TO}/wordmark.webp`]: sharp(black).resize({ height: 60 }).webp(webp),
  [`${TO}/logo-light.webp`]: sharp(LOGO).extract({ left: 90, top: 312, width: 1510, height: 288 }).resize({ width: 760 }).webp(webp),
  [`${TO}/logo-dark.webp`]: sharp({ create: { width: 176 + small.info.width, height: 144, channels: 4, background: "#0000" } })
    .composite([{ input: await sharp(dark).resize(144).toBuffer(), left: 0, top: 0 }, { input: small.data, left: 168, top: 37 }]).webp(webp),
  [`${TO}/logo-clear.webp`]: sharp(await clearLogo()).resize({ width: 760 }).webp(webp),
  [`${TO}/taki-poster.webp`]: sharp(POSTER).resize({ width: 720 }).webp({ quality: 88, effort: 6 }),
  "src/app/icon.png": sharp(light).resize(192).png({ compressionLevel: 9 }),
  // Apple puts its own corners on the icon and turns transparency black.
  "src/app/apple-icon.png": sharp(light).resize(180).flatten({ background: "#fff" }).png({ compressionLevel: 9 }),
};
for (const [file, image] of Object.entries(jobs)) {
  const { width, height } = await image.toFile(file);
  console.log(`${file}  ${width}x${height}  ${(statSync(file).size / 1024).toFixed(1)} KB`);
}
