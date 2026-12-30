// npm run onepager: docs/onepager.md → public/onepager.pdf, A4, ровно одна страница.
import './browsers.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const { chromium } = await import('@playwright/test');
const link = JSON.parse(readFileSync('package.json', 'utf8')).homepage ?? '';
const md = readFileSync('docs/onepager.md', 'utf8').replaceAll('{{ИГРА}}', link);
const lines = md.split('\n').map((l) => l.trim()).filter(Boolean);
const bold = (s) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const title = lines[0].replace('# ', ''), lead = lines[1];
const points = lines.filter((l) => l.startsWith('- ')).map((l) => `<p>${bold(l.slice(2))}</p>`).join('');
const facts = lines.filter((l) => !/^(#|- )/.test(l) && l !== lead).map((l) => {
  const at = l.indexOf(':'), k = l.slice(0, at), v = l.slice(at + 1).trim();
  return `<div><i>${k}</i>${v.startsWith('http') ? `<a href="${v}">${v.replace(/^https:\/\//, '').replace(/\/$/, '')}</a>` : v}</div>`;
}).join('');
const data = (f, type) => `data:${type};base64,${readFileSync(f).toString('base64')}`;
const font = (family, file, weight, range) => `@font-face{font-family:${family};font-weight:${weight};src:url(${data(`node_modules/@fontsource/${file}.woff2`, 'font/woff2')});unicode-range:${range}}`;
const CYR = 'U+0400-04FF', LAT = 'U+0000-00FF,U+2000-206F';
const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${title}</title><style>
${[['700', CYR, 'cyrillic'], ['700', LAT, 'latin'], ['900', CYR, 'cyrillic'], ['900', LAT, 'latin']].map(([w, r, s]) => font('Nunito', `nunito/files/nunito-${s}-${w}-normal`, w, r)).join('')}
${[[CYR, 'cyrillic'], [LAT, 'latin']].map(([r, s]) => font('Pacifico', `pacifico/files/pacifico-${s}-400-normal`, 400, r)).join('')}
@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;width:210mm;height:297mm;padding:13mm 14mm 11mm;font:700 10.4pt/1.38 Nunito;color:#1E1B2E;background:linear-gradient(160deg,#B6F2E4,#7FD9C8 55%,#4DB9A8);display:flex;flex-direction:column;gap:4.4mm;-webkit-print-color-adjust:exact}
h1{font:400 35pt/1.15 Pacifico;color:#fff;margin:0 0 2.4mm;text-shadow:0 .6mm 0 #2F8377}h2{font:900 15pt/1.2 Nunito;color:#0d4a43;margin:0}
.big{width:100%;height:46mm;object-fit:cover;border-radius:4mm;border:1.4mm solid #fff;display:block}body>.big{height:74mm;object-position:50% 42%}.two{display:grid;grid-template-columns:1fr 1fr;gap:4mm}
.paper{background:#FFFBF0;border-radius:4mm;padding:4.4mm 6.5mm}.paper p{margin:0 0 2mm}.paper p:last-child{margin:0}b{font-weight:900;color:#c3283c}
.facts{display:grid;grid-template-columns:1fr 1fr;gap:1.2mm 6mm;font-size:10pt;color:#0b3b36}.facts i{font-style:normal;font-weight:900;margin-right:1.5mm}.facts i:after{content:':'}a{color:#174CC4;font-weight:900}
.facts div:nth-last-child(-n+2){grid-column:1/3}.facts div:last-child{font-size:12.5pt}
</style></head><body><div><h1>${title}</h1><h2>${lead}</h2></div>
<img class="big" src="${data('docs/img/sunday.jpg', 'image/jpeg')}"><div class="two"><img class="big" src="${data('docs/img/day.jpg', 'image/jpeg')}"><img class="big" src="${data('docs/img/night.jpg', 'image/jpeg')}"></div>
<div class="paper">${points}</div><div class="facts">${facts}</div></body></html>`;
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
const over = await page.evaluate(() => { const h = (297 / 25.4) * 96; return Math.max(...[...document.body.children].map((e) => e.getBoundingClientRect().bottom)) > h; });
const pdf = await page.pdf({ format: 'A4', printBackground: true });
await page.setViewportSize({ width: 794, height: 1123 });
await page.screenshot({ path: '.tmp/onepager.png' });
await browser.close();
const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;
if (pages !== 1 || over) throw new Error(`страниц ${pages}, текст ${over ? 'не влез' : 'влез'}`);
writeFileSync('public/onepager.pdf', pdf);
console.log(`public/onepager.pdf: 1 страница, ${(pdf.length / 1024).toFixed(0)} КБ, ссылка ${link || 'пока не задана'}`);
