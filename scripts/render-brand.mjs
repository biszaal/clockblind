// Renders the SVG masters in docs/brand/ to the PNGs app.json uses, and the
// Play feature graphic to store/. Run: npm run brand
import { Resvg } from '@resvg/resvg-js';
import { readFileSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const brandDir = new URL('../docs/brand/', import.meta.url);
const outDir = new URL('../assets/images/', import.meta.url);
const repoDir = new URL('../', import.meta.url);

// Geist and Geist Mono, the app's fonts, for SVGs that contain text.
const fontFiles = [
  'node_modules/@expo-google-fonts/geist/400Regular/Geist_400Regular.ttf',
  'node_modules/@expo-google-fonts/geist/700Bold/Geist_700Bold.ttf',
  'node_modules/@expo-google-fonts/geist-mono/600SemiBold/GeistMono_600SemiBold.ttf',
].map((path) => new URL(path, repoDir).pathname);

const jobs = [
  // iOS rejects app icons with an alpha channel, so these are written as opaque RGB.
  { svg: 'clockblind-icon.svg', png: 'icon.png', size: 1024, opaque: true },
  { svg: 'clockblind-icon.svg', png: 'favicon.png', size: 48, opaque: true },
  { svg: 'clockblind-android-foreground.svg', png: 'android-icon-foreground.png', size: 1024 },
  { svg: 'clockblind-android-monochrome.svg', png: 'android-icon-monochrome.png', size: 1024 },
  { svg: 'clockblind-splash.svg', png: 'splash-icon.png', size: 512 },
  { svg: 'clockblind-splash-dark.svg', png: 'splash-icon-dark.png', size: 512 },
  // Play rejects a feature graphic with alpha, so it is opaque too.
  { svg: 'clockblind-feature-graphic.svg', png: '../../store/feature-graphic.png', size: 1024, opaque: true },
];

for (const job of jobs) {
  const svg = readFileSync(new URL(job.svg, brandDir), 'utf8');
  const image = new Resvg(svg, {
    fitTo: { mode: 'width', value: job.size },
    font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Geist' },
  }).render();
  const png = job.opaque ? encodeOpaqueRgbPng(image.pixels, image.width, image.height) : image.asPng();
  writeFileSync(new URL(job.png, outDir), png);
  console.log(`${job.png.padEnd(30)} ${image.width}x${image.height}${job.opaque ? ' RGB' : ' RGBA'}`);
}

/** Minimal PNG encoder: RGBA pixels in, 8-bit RGB PNG (no alpha) out. */
function encodeOpaqueRgbPng(rgba, width, height) {
  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter: none
    for (let x = 0; x < width; x++) {
      const src = (y * width + x) * 4;
      if (rgba[src + 3] !== 255) {
        throw new Error(`Pixel ${x},${y} is not opaque; an opaque SVG must fill its whole canvas`);
      }
      const dst = y * stride + 1 + x * 3;
      raw[dst] = rgba[src];
      raw[dst + 1] = rgba[src + 1];
      raw[dst + 2] = rgba[src + 2];
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // colour type: truecolour RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}
