// Rasterizes public/logo.svg into the favicon/app-icon set the site ships.
// Run with: npm run icons
//
// The PNGs are rendered by Chromium so the SVG's gradients and antialiasing
// match what browsers draw; favicon.ico is packed from those same PNGs.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT = process.cwd();
const LOGO_PATH = path.join(ROOT, 'public', 'logo.svg');
const ICONS_DIR = path.join(ROOT, 'public', 'icons');
const BRAND_DIR = path.join(ROOT, 'brand');
const DARK = '#08080b';

const logoSvg = fs.readFileSync(LOGO_PATH, 'utf-8');

const sizedSvg = (size) =>
  logoSvg.replace(/<svg[^>]*>/, (tag) =>
    tag.replace(/\swidth="\d+"/, ` width="${size}"`).replace(/\sheight="\d+"/, ` height="${size}"`)
  );

function pageHtml({ size, markSize, background }) {
  return `<!doctype html>
<html><head><style>
  html, body { margin: 0; padding: 0; width: ${size}px; height: ${size}px; }
  body {
    display: grid;
    place-items: center;
    overflow: hidden;
    background: ${background};
  }
  svg { display: block; }
</style></head><body>${sizedSvg(markSize)}</body></html>`;
}

async function renderPng(browser, { size, markSize = size, background = 'transparent' }, outPath) {
  const page = await browser.newPage({
    viewport: { width: size, height: size },
    deviceScaleFactor: 1,
  });
  await page.setContent(pageHtml({ size, markSize, background }), { waitUntil: 'load' });
  await page.screenshot({ path: outPath, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  await page.close();
  return fs.readFileSync(outPath);
}

// PNG-in-ICO container: every modern browser and Windows Vista+ reads this.
function buildIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);

  const directory = Buffer.alloc(16 * images.length);
  let offset = header.length + directory.length;

  images.forEach(({ size, data }, i) => {
    const at = i * 16;
    directory.writeUInt8(size >= 256 ? 0 : size, at);
    directory.writeUInt8(size >= 256 ? 0 : size, at + 1);
    directory.writeUInt8(0, at + 2); // palette size
    directory.writeUInt8(0, at + 3); // reserved
    directory.writeUInt16LE(1, at + 4); // color planes
    directory.writeUInt16LE(32, at + 6); // bits per pixel
    directory.writeUInt32LE(data.length, at + 8);
    directory.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });

  return Buffer.concat([header, directory, ...images.map((image) => image.data)]);
}

async function writePreview(browser) {
  const sheet = `<!doctype html>
<html><head><style>
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; width: 1200px; height: 630px; }
  body { font-family: Arial, Helvetica, sans-serif; display: flex; }
  .light { width: 50%; height: 100%; background: #f6f6ef; padding: 56px 48px; color: #0a0a0d; }
  .dark { width: 50%; height: 100%; background: #0a0a0d; padding: 56px 48px; color: #f6f6ef; display: flex; flex-direction: column; justify-content: space-between; }
  .eyebrow { font-family: "Courier New", monospace; font-size: 11px; font-weight: 700; letter-spacing: 3px; text-transform: uppercase; opacity: .55; margin: 0 0 22px; }
  .result { background: #fff; border: 1px solid #e2e2d8; border-radius: 10px; padding: 18px; box-shadow: 3px 3px 0 #e5e5dc; }
  .result-head { display: flex; align-items: center; gap: 12px; }
  .orb { width: 28px; height: 28px; border-radius: 50%; overflow: hidden; display: grid; place-items: center; background: #fff; border: 1px solid #ecece4; }
  .orb img { width: 22px; height: 22px; display: block; }
  .site { font-size: 13px; line-height: 1.35; }
  .site b { display: block; font-size: 14px; }
  .site span { color: #5f6368; }
  .title { color: #1a0dab; font-size: 19px; line-height: 1.3; margin: 14px 0 6px; }
  .snippet { color: #4d5156; font-size: 13px; line-height: 1.55; margin: 0; }
  .wordmark { font-size: 46px; font-weight: 800; letter-spacing: -2px; line-height: 1; }
  .wordmark em { font-style: normal; color: #efc04e; }
  .tagline { font-size: 13px; line-height: 1.6; color: #a7a7b1; margin: 12px 0 0; max-width: 430px; }
  .lockup { display: flex; align-items: center; gap: 20px; }
  .lockup img { width: 96px; height: 96px; display: block; }
  .sizes { display: flex; align-items: flex-end; gap: 22px; margin-top: 34px; }
  .sizes figure { margin: 0; text-align: center; }
  .sizes img { display: block; margin: 0 auto 8px; }
  .sizes figcaption { font-family: "Courier New", monospace; font-size: 10px; letter-spacing: 1px; color: #8a8a94; }
  .pill { display: inline-block; font-family: "Courier New", monospace; font-size: 10px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; color: #efc04e; border: 1px solid #3a3221; background: #17130a; padding: 6px 10px; border-radius: 4px; }
</style></head><body>
  <section class="light">
    <p class="eyebrow">How it reads in search</p>
    <div class="result">
      <div class="result-head">
        <div class="orb"><img src="data:image/png;base64,${fs.readFileSync(path.join(ICONS_DIR, 'icon-96.png')).toString('base64')}" alt="" /></div>
        <div class="site"><b>Startup Wiki</b><span>https://startupwiki.tech</span></div>
      </div>
      <div class="title">Startup Wiki — AI-Powered Startup Research Directory</div>
      <p class="snippet">A community-driven, AI-researched directory of global startups. Explore funding, metrics, competitors and team insights across AI, FinTech, Biotech and more.</p>
    </div>
    <div class="sizes">
      <figure><img src="data:image/png;base64,${fs.readFileSync(path.join(ICONS_DIR, 'icon-48.png')).toString('base64')}" width="48" height="48" alt="" /><figcaption>48</figcaption></figure>
      <figure><img src="data:image/png;base64,${fs.readFileSync(path.join(ICONS_DIR, 'icon-32.png')).toString('base64')}" width="32" height="32" alt="" /><figcaption>32</figcaption></figure>
      <figure><img src="data:image/png;base64,${fs.readFileSync(path.join(ICONS_DIR, 'icon-16.png')).toString('base64')}" width="16" height="16" alt="" /><figcaption>16</figcaption></figure>
    </div>
    <p class="eyebrow" style="margin-top:44px">Favicon files</p>
    <p style="font-family:'Courier New',monospace;font-size:11px;line-height:1.9;color:#55554e;margin:0">
      favicon.ico &middot; 16 / 32 / 48<br>
      logo.svg &middot; any size<br>
      apple-touch-icon.png &middot; 180<br>
      icons/icon-192.png &middot; icons/icon-512.png
    </p>
  </section>
  <section class="dark">
    <div>
      <p class="eyebrow">The mark</p>
      <div class="lockup">
        <img src="data:image/svg+xml;base64,${Buffer.from(logoSvg).toString('base64')}" alt="StartupWiki logo" />
        <div>
          <div class="wordmark">Startup<em>Wiki</em></div>
          <p class="tagline">A gold W on the ink tile — the same gold as the launch badge, so the tab, the badge and the profile pages read as one brand.</p>
        </div>
      </div>
    </div>
    <div>
      <span class="pill">Favicon + app icon</span>
      <div class="sizes">
        <figure><img src="data:image/png;base64,${fs.readFileSync(path.join(ICONS_DIR, 'icon-96.png')).toString('base64')}" width="96" height="96" alt="" /><figcaption>96</figcaption></figure>
        <figure><img src="data:image/png;base64,${fs.readFileSync(path.join(ICONS_DIR, 'icon-48.png')).toString('base64')}" width="48" height="48" alt="" /><figcaption>48</figcaption></figure>
        <figure><img src="data:image/png;base64,${fs.readFileSync(path.join(ICONS_DIR, 'icon-32.png')).toString('base64')}" width="32" height="32" alt="" /><figcaption>32</figcaption></figure>
        <figure><img src="data:image/png;base64,${fs.readFileSync(path.join(ICONS_DIR, 'icon-16.png')).toString('base64')}" width="16" height="16" alt="" /><figcaption>16</figcaption></figure>
      </div>
    </div>
  </section>
</body></html>`;

  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
  await page.setContent(sheet, { waitUntil: 'load' });
  fs.mkdirSync(BRAND_DIR, { recursive: true });
  await page.screenshot({ path: path.join(BRAND_DIR, 'logo-preview.png') });
  await page.close();
}

async function main() {
  fs.mkdirSync(ICONS_DIR, { recursive: true });
  const browser = await chromium.launch();

  try {
    const png = {};
    for (const size of [16, 32, 48, 96, 192, 512]) {
      png[size] = await renderPng(browser, { size }, path.join(ICONS_DIR, `icon-${size}.png`));
    }

    // Maskable icons need their content inside the safe zone, so the mark is
    // scaled down and the tile corners are hidden by the full-bleed backdrop.
    await renderPng(
      browser,
      { size: 512, markSize: 410, background: DARK },
      path.join(ICONS_DIR, 'maskable-512.png')
    );

    // iOS fills transparency with black and rounds the corners itself.
    await renderPng(
      browser,
      { size: 180, markSize: 180, background: DARK },
      path.join(ROOT, 'public', 'apple-touch-icon.png')
    );

    const ico = buildIco([48, 32, 16].map((size) => ({ size, data: png[size] })));
    fs.writeFileSync(path.join(ROOT, 'public', 'favicon.ico'), ico);

    await writePreview(browser);
  } finally {
    await browser.close();
  }

  console.log('[icons] wrote favicon.ico, apple-touch-icon.png, icons/*.png, brand/logo-preview.png');
}

main().catch((error) => {
  console.error('[icons] failed:', error);
  process.exit(1);
});
