import * as cheerio from 'cheerio';
import { chromium } from 'playwright';

const LAUNCH_HOST = 'startupwiki.tech';

function launchHostnameWithoutWww(value) { return value.toLowerCase().replace(/^www\./, ''); }
function isLaunchBoardLink(href, baseUrl) {
  if (!href) return false;
  try { const url = new URL(href, baseUrl); if (launchHostnameWithoutWww(url.hostname) !== LAUNCH_HOST) return false; const p = url.pathname.toLowerCase(); return p === '/launch' || p.startsWith('/launch/'); } catch { return false; }
}
function isStartupWikiBadgeImage(src, baseUrl) {
  if (!src) return false;
  try { const url = new URL(src, baseUrl); if (launchHostnameWithoutWww(url.hostname) !== LAUNCH_HOST) return false; return /\/featured-on-startupwiki[^/]*\.svg$/.test(url.pathname.toLowerCase()); } catch { return false; }
}
function hasLaunchBadge(html, finalUrl) {
  const $ = cheerio.load(html);
  for (const anchor of $('a[href]').toArray()) {
    const $a = $(anchor);
    const rel = ($a.attr('rel') || '').toLowerCase().split(/\s+/);
    if (rel.includes('nofollow') || rel.includes('ugc')) continue;
    if (!isLaunchBoardLink($a.attr('href'), finalUrl)) continue;
    const hasImg = $a.find('img').toArray().some((img) => isStartupWikiBadgeImage($(img).attr('src') || undefined, finalUrl));
    if (hasImg) return true;
  }
  return false;
}

async function verify(url) {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
    const html = await page.content();
    const raw = await (await fetch(url)).text();
    return { renderedDetected: hasLaunchBadge(html, url), rawDetected: hasLaunchBadge(raw, url), finalUrl: page.url() };
  } finally { await browser.close(); }
}

const urls = ['http://localhost:8181/static.html', 'http://localhost:8181/spa.html', 'http://localhost:8181/nobadge.html'];
for (const u of urls) {
  const r = await verify(u);
  console.log(u, JSON.stringify(r));
}
