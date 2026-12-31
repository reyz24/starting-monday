// Предметы экрана без текста: формы и градиенты взяты из style/day, night, sunday, shop.
// box – x, y, ширина, высота в единицах SVG; scale – во сколько раз крупнее рисуем.
import { readFileSync } from 'node:fs';
const EGG = 'M0 -24q17 4 17 27q0 21 -17 21t-17 -21q0 -23 17 -27z';
const SHELL = 'M-14 12l5 -10l6 8l5 -9l7 8l5 -7v10q-2 12 -14 12t-14 -12z';
const HEART = 'M0 26q-32 -20 -32 -42q0 -18 17 -18q11 0 15 11q4 -11 15 -11q17 0 17 18q0 22 -32 42z';
const STAR = 'M132 0L75 17L111 56L51 47L55 95L11 61L-19 103L-32 56L-86 79L-66 34L-127 29L-78 0L-127 -29L-66 -34L-86 -79L-32 -56L-19 -103L11 -61L55 -95L51 -47L111 -56L75 -17z';
const TICKET = '<path d="M-52 -30h104v18a12 12 0 0 0 0 24v18h-104v-18a12 12 0 0 0 0 -24z" fill="#FFF8E7"/>';
const ticket = (c) => `<g filter="url(#shs)">${TICKET}<path d="M-44 -23h88v46h-88z" fill="none" stroke="${c}" stroke-width="3" stroke-dasharray="7 5"/><path d="M0 -14l4.6 9.4l10.3 1.5l-7.4 7.3l1.7 10.3l-9.2 -4.9l-9.2 4.9l1.7 -10.3l-7.4 -7.3l10.3 -1.5z" fill="${c}"/></g>`;
const heart = (id, a, b, c, dark) => `<radialGradient id="${id}" cx=".36" cy=".22" r=".95"><stop offset="0" stop-color="${a}"/><stop offset=".42" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient><clipPath id="${id}c"><path d="${HEART}"/></clipPath><path d="${HEART}" transform="translate(0,5)" fill="${dark}"/><path d="${HEART}" fill="url(#${id})"/><g clip-path="url(#${id}c)"><path d="${HEART}" fill="none" stroke="${dark}" stroke-opacity=".45" stroke-width="14" transform="translate(-4,-7)" filter="url(#b5)"/><path d="${HEART}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="7" transform="translate(4,6)" filter="url(#b2)"/></g><ellipse cx="-15" cy="-20" rx="4" ry="7" transform="rotate(30 -15 -20)" fill="#fff" opacity=".85"/>`;
/** Магнит по рецепту раздела 7: толщина, тело с градиентом, внутренняя тень и светлая кромка. */
let n = 0;
const magnet = (d, light, main, deep, line, w = 6) => {
  const id = `m${n++}`;
  return `<radialGradient id="${id}" cx=".36" cy=".22" r=".95"><stop offset="0" stop-color="${light}"/><stop offset=".42" stop-color="${main}"/><stop offset="1" stop-color="${deep}"/></radialGradient><clipPath id="${id}c"><path d="${d}"/></clipPath><path d="${d}" transform="translate(0,6)" fill="${deep}" stroke="${line}" stroke-width="${w}" stroke-linejoin="round"/><path d="${d}" fill="url(#${id})"/><g clip-path="url(#${id}c)"><path d="${d}" fill="none" stroke="${deep}" stroke-opacity=".6" stroke-width="10" transform="translate(-3,-5)" filter="url(#b2)"/><path d="${d}" fill="none" stroke="${light}" stroke-width="4" transform="translate(1.6,2.6)" filter="url(#b1)" opacity=".9"/></g><path d="${d}" fill="none" stroke="${line}" stroke-width="${w}" stroke-linejoin="round"/>`;
};
const chromeSpoon = `<path d="M0 -34v62" stroke="#6d8293" stroke-width="10" stroke-linecap="round" transform="translate(1.5,2)"/><rect x="-4" y="-38" width="8" height="70" rx="4" fill="url(#chrome)"/><path d="M-1.5 -30v52" stroke="#fff" stroke-width="2" opacity=".9"/><ellipse cx="0" cy="44" rx="15" ry="21" fill="#6d8293" transform="translate(1.5,3)"/><ellipse cx="0" cy="44" rx="15" ry="21" fill="url(#chrome)"/><ellipse cx="0" cy="45" rx="10" ry="15" fill="url(#bowl)"/><path d="M-6 36q2 -8 8 -8" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>`;
const FORK = 'M-4 -34q0 -4 4 -4t4 4v48q8 3 8 16v30q0 4 -3 4t-3 -4v-24h-3v24q0 4 -3 4t-3 -4v-24h-3v24q0 4 -3 4t-3 -4v-30q0 -13 8 -16z';
const chromeFork = `<path d="${FORK}" fill="#6d8293" transform="translate(1.5,3)"/><path d="${FORK}" fill="url(#chrome)"/><path d="M-1.5 -30v44" stroke="#fff" stroke-width="2" opacity=".9"/>`;
const hook = '<path d="M0 -38q0 -10 7 -8" stroke="#5d7384" stroke-width="3.5" fill="none"/>';
const egg = (face) => `<g filter="url(#shs)"><path d="${EGG}" fill="url(#egg)" stroke="#C9A97F" stroke-width="1.5"/>${face}</g>`;
const ink = '#1E1B2E';
const icon = (s) => `<g filter="url(#shs)">${s}</g>`;

export const DEFS = `
<filter id="sh" x="-40%" y="-40%" width="180%" height="200%"><feDropShadow dx="5" dy="12" stdDeviation="8" flood-color="#12233f" flood-opacity=".34"/></filter>
<filter id="shs" x="-40%" y="-40%" width="180%" height="200%"><feDropShadow dx="2" dy="4" stdDeviation="3" flood-color="#12233f" flood-opacity=".35"/></filter>
<filter id="b1"><feGaussianBlur stdDeviation="1"/></filter><filter id="b2"><feGaussianBlur stdDeviation="2"/></filter>
<filter id="b5" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter>
<filter id="b10" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="10"/></filter>
<filter id="b30" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="30"/></filter>
<filter id="glow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="9" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<linearGradient id="chrome" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f9fdff"/><stop offset=".22" stop-color="#b9c9d6"/><stop offset=".42" stop-color="#fff"/><stop offset=".55" stop-color="#7e93a5"/><stop offset=".78" stop-color="#dfeaf2"/><stop offset="1" stop-color="#8ea3b3"/></linearGradient>
<linearGradient id="chromeV" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#c5d3de"/><stop offset=".5" stop-color="#7e93a5"/><stop offset=".62" stop-color="#e8f1f7"/><stop offset="1" stop-color="#9db0be"/></linearGradient>
<linearGradient id="bowl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8ba0b0"/><stop offset="1" stop-color="#e8f2f8"/></linearGradient>
<linearGradient id="egg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF9EE"/><stop offset="1" stop-color="#F0D3AC"/></linearGradient>
<linearGradient id="tray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8EA6C9"/><stop offset="1" stop-color="#6480AB"/></linearGradient>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#54C8FF"/><stop offset=".55" stop-color="#B8F0FF"/><stop offset=".56" stop-color="#2EC4E6"/><stop offset="1" stop-color="#1AA0D0"/></linearGradient>
<linearGradient id="noteD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffeb85"/><stop offset="1" stop-color="#FFE45C"/></linearGradient>
<linearGradient id="noteN" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6d74c4"/><stop offset="1" stop-color="#5a60b0"/></linearGradient>
<linearGradient id="plate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#dfe9ee"/></linearGradient>
<linearGradient id="key" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#FFE9A8"/></linearGradient>`;

const enamel = (stops, night) => `<linearGradient id="en" x1="0" y1="0" x2="0.6" y2="1">${stops}</linearGradient><rect width="1600" height="900" fill="url(#en)"/>
<g opacity="${night ? 0.05 : 0.34}" filter="url(#b10)"><path d="M250 -40L520 -40L120 960L-150 960z" fill="#fff"/><path d="M580 -40L640 -40L240 960L180 960z" fill="#fff"/></g>`;

const kraft = 'M-70 -44H70Q78 -44 78 -36V44Q78 52 70 52H-70Q-78 52 -78 44V-36Q-78 -44 -70 -44Z';

/** Крупные подложки: свои файлы. */
export const BACKS = {
  day: { box: [0, 0, 1600, 900], scale: 0.6, svg: `${enamel('<stop offset="0" stop-color="#B6F2E4"/><stop offset=".45" stop-color="#7FD9C8"/><stop offset="1" stop-color="#4DB9A8"/>')}<radialGradient id="vg" cx=".5" cy=".42" r=".78"><stop offset=".62" stop-color="#0a4b45" stop-opacity="0"/><stop offset="1" stop-color="#0a4b45" stop-opacity=".42"/></radialGradient><rect width="1600" height="900" fill="url(#vg)"/>` },
  night: { box: [0, 0, 1600, 900], scale: 0.5, svg: `${enamel('<stop offset="0" stop-color="#263179"/><stop offset=".5" stop-color="#192158"/><stop offset="1" stop-color="#0e1338"/>', true)}` },
  shop: { box: [0, 0, 1600, 900], scale: 1, svg: `
<linearGradient id="s1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EAFBFF"/><stop offset="1" stop-color="#BFE6F2"/></linearGradient>
<linearGradient id="s2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#A9D7E6"/><stop offset="1" stop-color="#D3F0F8"/></linearGradient>
<linearGradient id="s3" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#D3F0F8"/><stop offset="1" stop-color="#9FD0E1"/></linearGradient>
<linearGradient id="s4" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#DDF6FC"/></linearGradient>
<linearGradient id="s5" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9CCBDC"/><stop offset="1" stop-color="#BFE4EF"/></linearGradient>
<linearGradient id="s6" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#8FD3E8"/><stop offset="1" stop-color="#5FB3CE"/></linearGradient>
<radialGradient id="lamp" cx=".5" cy="0" r=".95"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset=".3" stop-color="#FFFCEB" stop-opacity=".8"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<rect width="1600" height="900" fill="url(#s1)"/><path d="M0 0L190 96V806L0 900z" fill="url(#s2)"/><path d="M1600 0L1410 96V806L1600 900z" fill="url(#s3)"/><path d="M0 0H1600L1410 96H190z" fill="url(#s4)"/><path d="M0 900H1600L1410 806H190z" fill="url(#s5)"/><rect width="1600" height="900" fill="url(#lamp)"/>
<rect x="640" y="26" width="320" height="26" rx="13" fill="#fff" filter="url(#glow)"/>
${[330, 690].map((y) => `<path d="M150 ${y}H1450L1500 ${y + 40}H100z" fill="#D9F5FF" opacity=".72"/><path d="M150 ${y}H1450L1500 ${y + 40}H100z" fill="none" stroke="#fff" stroke-width="3" opacity=".9"/><rect x="100" y="${y + 40}" width="1400" height="15" rx="5" fill="url(#s6)"/><path d="M110 ${y + 44}H1490" stroke="#fff" stroke-width="3" opacity=".9"/>`).join('')}` },
};

/** Картинка из style/marks: рамка из viewBox и запас на тень. */
const mark = (name, scale) => {
  const svg = readFileSync(`style/marks/${name}.svg`, 'utf8'), [x, y, w, h] = svg.match(/viewBox="([^"]*)"/)[1].split(' ').map(Number), M = 8;
  return { box: [x - M, y - M, w + M * 2, h + M * 2], scale, svg: icon(svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')) };
};

export const UI = {
  handleL: { box: [-12, 296, 84, 384], scale: 1.6, svg: '<g filter="url(#sh)"><rect x="12" y="330" width="30" height="300" rx="15" fill="url(#chrome)"/><rect x="8" y="318" width="38" height="34" rx="10" fill="url(#chrome)"/><rect x="8" y="608" width="38" height="34" rx="10" fill="url(#chrome)"/></g>' },
  handleS: { box: [-12, 14, 84, 160], scale: 1.6, svg: '<g filter="url(#sh)"><rect x="12" y="34" width="30" height="100" rx="15" fill="url(#chrome)"/></g>' },
  coupon: { box: [-62, -40, 130, 90], scale: 1.6, svg: ticket('#FF6FB1') },
  couponG: { box: [-62, -40, 130, 90], scale: 1.6, svg: ticket('#35C46B') },
  couponB: { box: [-62, -40, 130, 90], scale: 1.6, svg: ticket('#2F8BFF') },
  card: { box: [-90, -68, 190, 146], scale: 2.2, svg: '<g filter="url(#shs)"><rect x="-78" y="-54" width="156" height="108" rx="6" fill="#FFF8E7"/><rect x="-70" y="-46" width="140" height="66" fill="url(#sky)"/><circle cx="36" cy="-24" r="13" fill="#FFD23E"/><path d="M-70 20q40 -18 140 -4v4z" fill="#FFE2A6"/><path d="M-34 14q-4 -24 6 -40" stroke="#8a5a2b" stroke-width="5" fill="none"/><path d="M-28 -26q-20 -8 -28 6M-28 -26q-6 -16 -22 -12M-28 -26q16 -14 28 0M-28 -26q18 0 20 14" stroke="#2ea84f" stroke-width="7" fill="none" stroke-linecap="round"/></g>' },
  note: { box: [-136, -84, 284, 186], scale: 1.6, svg: '<g filter="url(#sh)"><path d="M-113 -68h226v114l-22 22h-204z" fill="url(#noteD)"/><path d="M113 46l-22 22v-16q0 -6 6 -6z" fill="#d9be59"/></g>' },
  noteN: { box: [-136, -84, 284, 186], scale: 1.2, svg: '<g filter="url(#sh)"><path d="M-113 -68h226v114l-22 22h-204z" fill="url(#noteN)"/><path d="M113 46l-22 22v-16q0 -6 6 -6z" fill="#4d52a4"/></g>' },
  ring: { box: [-12, -20, 26, 38], scale: 2, svg: '<circle cx="0" cy="9" r="5.5" fill="#1b3f3a" opacity=".55"/><path d="M-3 9q-7 -28 6 -26q9 3 3 25" fill="none" stroke="url(#chrome)" stroke-width="4.5"/>' },
  rail: { box: [142, 716, 898, 34], scale: 1.6, svg: '<rect x="150" y="724" width="880" height="13" rx="6" fill="url(#chromeV)" filter="url(#shs)"/>' },
  spoon: { box: [-22, -52, 46, 126], scale: 2, svg: hook + chromeSpoon },
  fork: { box: [-22, -52, 46, 126], scale: 2, svg: hook + chromeFork },
  bent: { box: [-22, -52, 58, 118], scale: 2, svg: `${hook}<g opacity=".62"><path d="M0 -34v26q0 14 12 18q10 4 6 14" stroke="#7e93a5" stroke-width="8" fill="none" stroke-linecap="round"/><ellipse cx="13" cy="36" rx="12" ry="17" fill="#93a7b6" transform="rotate(28 13 36)"/><ellipse cx="13" cy="37" rx="8" ry="12" fill="#6f8494" transform="rotate(28 13 37)"/></g>` },
  bigSpoon: { box: [-20, -42, 42, 116], scale: 4.4, svg: chromeSpoon },
  bigFork: { box: [-20, -42, 42, 116], scale: 4.4, svg: chromeFork },
  egg: { box: [-24, -30, 50, 64], scale: 2, svg: egg(`<circle cx="-6" cy="0" r="2.7" fill="${ink}"/><circle cx="7" cy="0" r="2.7" fill="${ink}"/><path d="M-4 8q5 5 9 0" stroke="${ink}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`) },
  eggSleep: { box: [-24, -30, 50, 64], scale: 2, svg: egg('<path d="M-10 1q4 4 8 0M3 1q4 4 8 0" stroke="#5b4a30" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M-3 11h6" stroke="#5b4a30" stroke-width="2.4" stroke-linecap="round"/>') },
  eggFear: { box: [-24, -30, 50, 64], scale: 2, svg: egg(`<circle cx="-6" cy="-1" r="5" fill="#fff" stroke="#8a6b45"/><circle cx="7" cy="-1" r="5.6" fill="#fff" stroke="#8a6b45"/><circle cx="-6" cy="0" r="2" fill="${ink}"/><circle cx="7" cy="0" r="2" fill="${ink}"/><ellipse cx="0" cy="12" rx="4" ry="5" fill="#7a2f2f"/>`) },
  shell: { box: [-24, -30, 50, 64], scale: 2, svg: `<path d="${SHELL}" fill="#F6E3C8" stroke="#C9A97F" stroke-width="2"/><ellipse cx="0" cy="22" rx="17" ry="5" fill="#FFC22E" opacity=".9"/>` },
  // Лоток на 10 яиц; длину меняет растяжка середины.
  tray: { box: [1050, 798, 418, 66], scale: 1.6, svg: `<g filter="url(#shs)"><path d="M1062 806h394l-8 38q-2 8 -10 8h-358q-8 0 -10 -8z" fill="url(#tray)"/>${Array.from({ length: 10 }, (_, i) => `<path d="M${1074 + i * 37} 807q18 22 37 0" fill="#55709B"/>`).join('')}<path d="M1076 840h366" stroke="#A9BEDC" stroke-width="4" stroke-linecap="round" opacity=".7"/></g>` },
  switchOn: { box: [1450, 722, 138, 170], scale: 1.6, svg: '<g filter="url(#sh)"><rect x="1470" y="738" width="92" height="126" rx="18" fill="url(#plate)"/><rect x="1488" y="756" width="56" height="78" rx="12" fill="#c3d0d8"/><rect x="1491" y="758" width="50" height="62" rx="10" fill="url(#key)"/><circle cx="1516" cy="778" r="6" fill="#FFC22E"/></g>' },
  switchOff: { box: [1450, 722, 138, 170], scale: 1.6, svg: '<g filter="url(#sh)"><rect x="1470" y="738" width="92" height="126" rx="18" fill="url(#plate)"/><rect x="1488" y="756" width="56" height="78" rx="12" fill="#c3d0d8"/><rect x="1491" y="770" width="50" height="62" rx="10" fill="#eef2f5"/><circle cx="1516" cy="808" r="6" fill="#9fb0bc"/></g>' },
  hand: { box: [-50, -80, 146, 166], scale: 1.6, svg: '<g filter="url(#sh)"><path d="M-8 -58q0 -12 11 -12q11 0 11 12v34q4 -7 13 -5q8 2 8 10q5 -6 12 -3q7 3 7 10q6 -4 11 0q5 4 5 12v28q0 34 -34 34h-16q-18 0 -28 -16l-24 -36q-6 -10 2 -15q8 -5 15 3l7 9z" fill="#fff" stroke="#1E1B2E" stroke-width="6" stroke-linejoin="round"/><path d="M14 -20v22M35 -14v18M54 -7v14" stroke="#1E1B2E" stroke-width="4.5" stroke-linecap="round"/></g>' },
  heart: { box: [-36, -38, 72, 72], scale: 1.8, svg: heart('h1', '#ff97ab', '#FF4B6E', '#cc3d65', '#a6325f') },
  heartP: { box: [-36, -38, 72, 72], scale: 1.4, svg: heart('h2', '#ffb2cd', '#FF7AA8', '#cc6091', '#a64d81') },
  star: { box: [-146, -116, 296, 252], scale: 1.6, svg: `<g filter="url(#sh)"><path d="${STAR}" fill="#fff" stroke="${ink}" stroke-width="7" stroke-linejoin="round"/><path d="${STAR}" fill="#FFE45C" transform="scale(.84)"/></g>` },
  spark: { box: [-20, -20, 40, 40], scale: 2, svg: '<path d="M0 -18Q2 -2 18 0Q2 2 0 18Q-2 2 -18 0Q-2 -2 0 -18z" fill="#fff"/>' },
  puff: { box: [-32, -32, 64, 64], scale: 1, svg: '<radialGradient id="pf"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".5" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><circle r="32" fill="url(#pf)"/>' },
  // Мягкие формы света и тени: мелкие, растягиваются.
  spot: { box: [-100, -100, 200, 200], scale: 0.64, svg: '<radialGradient id="sp"><stop offset="0" stop-color="#FFE9A0"/><stop offset=".5" stop-color="#FFB23E" stop-opacity=".8"/><stop offset="1" stop-color="#F0761E" stop-opacity="0"/></radialGradient><circle r="100" fill="url(#sp)"/>' },
  cone: { box: [400, 150, 760, 580], scale: 0.4, svg: '<linearGradient id="cn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD978" stop-opacity=".9"/><stop offset="1" stop-color="#FF9A2E" stop-opacity=".1"/></linearGradient><path d="M743 176L817 176L1125 700L435 700z" fill="url(#cn)" filter="url(#b10)"/>' },
  lampbar: { box: [-84, -46, 168, 92], scale: 1, svg: '<rect x="-44" y="-7" width="88" height="14" rx="7" fill="#FFF6CF" filter="url(#glow)"/>' },
  soft: { box: [-60, -60, 120, 120], scale: 0.6, svg: '<rect x="-30" y="-30" width="60" height="60" rx="10" fill="#fff" filter="url(#b10)"/>' },
  vign: { box: [0, 0, 1600, 900], scale: 0.12, svg: '<radialGradient id="vn" cx=".5" cy=".45" r=".75"><stop offset=".45" stop-color="#050720" stop-opacity="0"/><stop offset="1" stop-color="#050720" stop-opacity=".75"/></radialGradient><rect width="1600" height="900" fill="url(#vn)"/>' },
  radial: { box: [66, 200, 1484, 516], scale: 0.3, svg: '<radialGradient id="rd" gradientUnits="userSpaceOnUse" cx="790" cy="480" r="720"><stop offset="0" stop-color="#FFF6C2"/><stop offset=".34" stop-color="#FFD24A" stop-opacity=".6"/><stop offset="1" stop-color="#E0263C" stop-opacity=".55"/></radialGradient><rect x="66" y="200" width="1484" height="516" fill="url(#rd)"/>' },
  // Исходы встреч для подсказки.
  door: { box: [-28, -32, 62, 72], scale: 2.4, svg: icon(magnet('M-14 -20Q-14 -23 -11 -23H11Q14 -23 14 -20V20H-14Z', '#FFD9A0', '#E09A55', '#B2643A', '#3A1426', 4) + '<circle cx="7" cy="1" r="3" fill="#FFE45C" stroke="#3A1426" stroke-width="2"/>') },
  gift: { box: [-30, -34, 66, 74], scale: 2.4, svg: icon(magnet('M-18 -8H18V18Q18 21 15 21H-15Q-18 21 -18 18Z', '#FFC6E3', '#FF66AE', '#DB2F8E', '#430F4E', 4) + '<path d="M0 -8V24" stroke="#FFE45C" stroke-width="7"/><path d="M0 -10Q-16 -26 -12 -12Q-10 -8 0 -10Q16 -26 12 -12Q10 -8 0 -10z" fill="#FFE45C" stroke="#430F4E" stroke-width="3" stroke-linejoin="round"/>') },
  teeth: { box: [-32, -30, 70, 68], scale: 2.4, svg: icon(magnet('M-21 -8Q0 -24 21 -8Q22 20 0 20Q-22 20 -21 -8Z', '#ff97ab', '#C01548', '#7a0f38', '#3D0A33', 4) + '<path d="M-16 -7l5 9l5 -11l6 11l6 -11l5 11l5 -9M-12 17l5 -8l5 9l5 -9l5 8" fill="#fff" stroke="#3D0A33" stroke-width="2" stroke-linejoin="round"/>') },
  tapeRoll: { box: [-32, -32, 70, 72], scale: 2.4, svg: icon(magnet('M0 -20A20 20 0 1 1 -0.1 -20Z', '#A9CBFF', '#2B6CF6', '#174CC4', '#0E1857', 4) + '<circle r="8" fill="#FFFBF0" stroke="#0E1857" stroke-width="4"/><path d="M14 14l13 5l-3 5l-14 -4z" fill="#6FA8FF" stroke="#0E1857" stroke-width="3" stroke-linejoin="round"/>') },
  // Наклейки.
  envelope: { box: [-100, -66, 206, 152], scale: 1.6, svg: `<g filter="url(#sh)">${magnet(kraft, '#FFE9C4', '#E8BE86', '#B98350', '#4A2A18', 6)}<path d="M-74 -40L0 16L74 -40" fill="none" stroke="#4A2A18" stroke-width="5" stroke-linejoin="round"/><path d="M-74 48L-22 2M74 48L22 2" stroke="#B98350" stroke-width="4" stroke-linecap="round"/><circle cx="0" cy="14" r="22" fill="#FF4B4B" stroke="#4A2A18" stroke-width="5"/></g>` },
  ice: { box: [-90, -90, 180, 180], scale: 1.2, svg: '<linearGradient id="ic" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".4" stop-color="#A8E9FF" stop-opacity=".42"/><stop offset="1" stop-color="#4FB9F2" stop-opacity=".62"/></linearGradient><rect x="-80" y="-80" width="160" height="160" rx="26" fill="url(#ic)" stroke="#fff" stroke-width="5" stroke-opacity=".9"/><path d="M-60 -34Q-58 -60 -34 -62M58 24l-34 34M66 0l-20 20" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none" opacity=".85"/>' },
  lock: { box: [-32, -38, 70, 82], scale: 2, svg: icon('<path d="M-11 -4V-14Q-11 -26 0 -26Q11 -26 11 -14V-4" fill="none" stroke="#3b4a63" stroke-width="13"/><path d="M-11 -4V-14Q-11 -26 0 -26Q11 -26 11 -14V-4" fill="none" stroke="#C5D3DE" stroke-width="6"/>' + magnet('M-19 -4H19V22Q19 26 15 26H-15Q-19 26 -19 22Z', '#FFF6A8', '#FFCB2E', '#D88A12', '#56230F', 5) + '<circle cy="9" r="4" fill="#56230F"/><path d="M0 9v8" stroke="#56230F" stroke-width="4"/>') },
  plug: { box: [-40, -56, 100, 130], scale: 2, svg: icon(`<path d="M0 26Q0 60 30 60" stroke="${ink}" stroke-width="9" fill="none"/><path d="M-10 -24V-44M10 -24V-44" stroke="url(#chrome)" stroke-width="8"/><path d="M-10 -24V-44M10 -24V-44" stroke="#8ea3b3" stroke-width="6" stroke-linecap="round"/>` + magnet('M-24 -24H24V2Q24 28 0 28Q-24 28 -24 2Z', '#FFFFFF', '#E6EDF2', '#A9BAC7', '#2b3a4a', 5)) },
  socket: { box: [-60, -60, 130, 140], scale: 1.6, svg: '<g filter="url(#sh)"><rect x="-46" y="-46" width="92" height="92" rx="18" fill="url(#plate)"/><circle r="30" fill="#d3dde4"/><circle r="30" fill="none" stroke="#aebdc8" stroke-width="3"/><circle cx="-10" r="5" fill="#2b3a4a"/><circle cx="10" r="5" fill="#2b3a4a"/></g>' },
  // Пометки недели, звезда усиления и открытка с елкой.
  clock: mark('clock', 1.8), thermo: mark('thermo', 1.8), snow: mark('snow', 1.8), up: mark('up', 1.8), cardY: mark('cardY', 2.2),
};
