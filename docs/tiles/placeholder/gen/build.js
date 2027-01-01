#!/usr/bin/env node
'use strict';
/*
 * Tile theme sheets for Heavenly Hand / The Blank Edict.
 * Usage: node tiles/gen/build.js
 * Writes six self-contained SVG sheets (2400 x 1200) into docs/tiles/sheets/.
 * Chinese characters come only from ./glyphs.js outlines. No <text> is used for them.
 * No filters are used, only gradients, clip paths and one pattern, so any SVG renderer should cope.
 */
const fs = require('fs');
const path = require('path');
const GLYPHS = require(path.join(__dirname, 'glyphs.js'));
const OUT = path.join(__dirname, '..', 'sheets');

// ---------- geometry ----------
const W = 204, H = 270, R = 28, D = 26;          // tile face, corner radius, visible thickness
const GX = 76, PX = 244, Y1 = 244, Y2 = 668;     // grid origin, column pitch, row tops
const BK = 250 / W;                               // back tile scale
const BX = 2400 - 76 - 250, BY = 438;             // back tile position

// ---------- small helpers ----------
const f = v => String(+(+v).toFixed(2));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const h2r = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const r2h = r => '#' + r.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const mix = (a, b, t) => { const A = h2r(a), B = h2r(b); return r2h(A.map((v, i) => v + (B[i] - v) * t)); };
const dk = (h, t) => mix(h, '#000000', t);
const lt = (h, t) => mix(h, '#FFFFFF', t);

const stops = ss => ss.map(s => `<stop offset="${s[0]}" stop-color="${s[1]}"${s[2] !== undefined ? ` stop-opacity="${s[2]}"` : ''}/>`).join('');
const lin = (id, x1, y1, x2, y2, ss, user) =>
  `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${user ? ' gradientUnits="userSpaceOnUse"' : ''}>${stops(ss)}</linearGradient>`;
const rad = (id, cx, cy, r, ss, user) =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}"${user ? ' gradientUnits="userSpaceOnUse"' : ''}>${stops(ss)}</radialGradient>`;

// ---------- inlay: carved recess filled with enamel ----------
// light sliver below-right (lit wall), dark sliver above-left (shadowed wall), colour on top.
function inlay(T, key, fn) {
  const c = typeof key === 'string' ? T.C[key] : key;
  const s = T.inlay;
  let o = '';
  if (s.hi) o += `<g transform="translate(${s.hi[0]} ${s.hi[1]})" opacity="${s.hi[2]}">${fn(T.hiColor)}</g>`;
  o += fn(c.d);
  o += `<g transform="translate(${s.main[0]} ${s.main[1]})">${fn(c.m)}</g>`;
  return o;
}
const gid = (font, ch) => 'g' + (font === 'serif' ? 's' : 'n') + ch.codePointAt(0).toString(16);
function glyphUse(T, ch, font) {
  if (!GLYPHS[font] || !GLYPHS[font][ch]) throw new Error('glyph not supplied: ' + ch);
  T._used.add(font + ':' + ch);
  return gid(font, ch);
}
function glyph(T, ch, cx, cy, s, key, font) {
  const id = glyphUse(T, ch, font || T.font);
  return inlay(T, key, c => `<use xlink:href="#${id}" transform="translate(${cx} ${cy}) scale(${s})" fill="${c}"/>`);
}

// ---------- suit symbols (content coordinates, origin at face centre, box about 160 x 226) ----------
function arcSpec(T, x, y, r, sw) {
  const a0 = 205 * Math.PI / 180, a1 = 250 * Math.PI / 180;
  const ox = T.inlay.main[0], oy = T.inlay.main[1];
  return `<path d="M ${f(x + ox + r * Math.cos(a0))},${f(y + oy + r * Math.sin(a0))} A ${f(r)} ${f(r)} 0 0 1 ${f(x + ox + r * Math.cos(a1))},${f(y + oy + r * Math.sin(a1))}" fill="none" stroke="#FFFFFF" stroke-opacity="${T.enamelSpec}" stroke-width="${f(sw)}" stroke-linecap="round"/>`;
}
function dot(T, x, y, r, key) {
  return inlay(T, key, c =>
    `<circle cx="${x}" cy="${y}" r="${f(r * 0.79)}" fill="none" stroke="${c}" stroke-width="${f(r * 0.36)}"/><circle cx="${x}" cy="${y}" r="${f(r * 0.36)}" fill="${c}"/>`)
    + arcSpec(T, x, y, r * 0.79, r * 0.11);
}
function dot1(T) {
  let o = '';
  o += inlay(T, 'blue', c => `<circle r="60" fill="none" stroke="${c}" stroke-width="13"/>`);
  o += inlay(T, 'green', c => {
    let s = '';
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; s += `<circle cx="${f(44 * Math.cos(a))}" cy="${f(44 * Math.sin(a))}" r="6" fill="${c}"/>`; }
    return s;
  });
  o += inlay(T, 'red', c => {
    let s = '';
    for (let i = 0; i < 6; i++) s += `<ellipse cx="0" cy="-21" rx="9" ry="13.5" transform="rotate(${i * 60})" fill="${c}"/>`;
    return s;
  });
  o += inlay(T, 'blue', c => `<circle r="9.5" fill="${c}"/>`);
  o += arcSpec(T, 0, 0, 60, 4);
  return o;
}
function dot5(T) {
  return dot(T, -44, -66, 31, 'blue') + dot(T, 44, -66, 31, 'green') + dot(T, 0, 0, 31, 'red')
    + dot(T, -44, 66, 31, 'green') + dot(T, 44, 66, 31, 'blue');
}
function dot9(T) {
  let o = '';
  const cols = [[-54, 'blue'], [0, 'red'], [54, 'green']];
  for (const y of [-72, 0, 72]) for (const [x, k] of cols) o += dot(T, x, y, 22, k);
  return o;
}
function stick(T, x, y, hh, w, key) {
  const nw = w + 8;
  let o = inlay(T, key, c =>
    `<rect x="${f(x - w / 2)}" y="${f(y - hh / 2)}" width="${w}" height="${hh}" rx="${f(w * 0.4)}" fill="${c}"/>`
    + [-1, 0, 1].map(k => `<rect x="${f(x - nw / 2)}" y="${f(y + k * (hh / 2 - 4.5) - 4)}" width="${nw}" height="8" rx="4" fill="${c}"/>`).join(''));
  const ox = T.inlay.main[0], oy = T.inlay.main[1];
  const seg = hh / 2 - 15;
  o += `<rect x="${f(x - w / 2 + 3 + ox)}" y="${f(y - hh / 2 + 9.5 + oy)}" width="3" height="${f(seg)}" rx="1.5" fill="#FFFFFF" opacity="${T.enamelSpec}"/>`;
  o += `<rect x="${f(x - w / 2 + 3 + ox)}" y="${f(y + 5.5 + oy)}" width="3" height="${f(seg)}" rx="1.5" fill="#FFFFFF" opacity="${T.enamelSpec}"/>`;
  return o;
}
function bam5(T) {
  return stick(T, -38, -74, 58, 17, 'green') + stick(T, 38, -74, 58, 17, 'blue') + stick(T, 0, 0, 58, 17, 'red')
    + stick(T, -38, 74, 58, 17, 'blue') + stick(T, 38, 74, 58, 17, 'green');
}
function bam9(T) {
  let o = '';
  const cols = [[-52, 'green'], [0, 'red'], [52, 'blue']];
  for (const y of [-74, 0, 74]) for (const [x, k] of cols) o += stick(T, x, y, 58, 17, k);
  return o;
}
// 1 bamboo: the bird, perched on one stick
function bird(T) {
  let o = '';
  const feather = (ang, len, key) => inlay(T, key, c => `<rect x="0" y="-7.5" width="${len}" height="15" rx="7.5" transform="translate(34 0) rotate(${ang})" fill="${c}"/>`);
  o += feather(-62, 58, 'green') + feather(-38, 52, 'red') + feather(-14, 46, 'blue');
  o += inlay(T, 'ink', c => `<rect x="-10" y="46" width="6.5" height="30" rx="3" fill="${c}"/><rect x="10" y="46" width="6.5" height="30" rx="3" fill="${c}"/>`);
  o += inlay(T, 'green', c => `<ellipse cx="4" cy="14" rx="46" ry="37" transform="rotate(-20 4 14)" fill="${c}"/><circle cx="-30" cy="-38" r="26" fill="${c}"/>`);
  o += inlay(T, 'red', c => `<ellipse cx="-16" cy="16" rx="21" ry="24" fill="${c}"/>`);
  o += inlay(T, 'blue', c => `<path d="M 0,-8 C 38,-14 56,10 48,40 C 26,44 2,30 0,-8 Z" fill="${c}"/>`);
  o += inlay(T, 'red', c => `<path d="M -53,-46 L -78,-36 L -53,-27 Z" fill="${c}"/><circle cx="-26" cy="-66" r="7.5" fill="${c}"/>`);
  o += `<circle cx="-37" cy="-43" r="7.5" fill="${T.eyeFill}"/><circle cx="-38.5" cy="-43" r="3.6" fill="${T.pupil}"/>`;
  // perch
  o += inlay(T, 'green', c =>
    `<rect x="-62" y="72" width="124" height="15" rx="6" fill="${c}"/>`
    + [-56, -4, 48].map(x => `<rect x="${x}" y="68.5" width="8" height="22" rx="4" fill="${c}"/>`).join(''));
  return o;
}
function wan(T, num) {
  const one = num === '一';
  return glyph(T, num, 0, one ? -56 : -69, one ? 0.092 : 0.079, 'ink') + glyph(T, '萬', 0, 41, 0.12, 'red');
}
const big = (T, ch, key) => glyph(T, ch, 0, 0, 0.168, key);
function whiteDragon(T) {
  return inlay(T, 'blue', c =>
    `<rect x="-62" y="-88" width="124" height="176" rx="13" fill="none" stroke="${c}" stroke-width="11"/>`
    + `<rect x="-43" y="-69" width="86" height="138" rx="6" fill="none" stroke="${c}" stroke-width="4"/>`);
}
// flower 1: plum blossom, with its numeral and its name character from the glyph set
function flower(T) {
  let o = '';
  o += inlay(T, 'ink', c =>
    `<path d="M -46,104 C -30,70 -4,64 2,30" fill="none" stroke="${c}" stroke-width="9" stroke-linecap="round"/>`
    + `<path d="M -14,72 C 10,70 30,60 42,42" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round"/>`);
  o += inlay(T, 'green', c =>
    `<ellipse cx="-38" cy="56" rx="17" ry="9" transform="rotate(-35 -38 56)" fill="${c}"/>`
    + `<ellipse cx="30" cy="60" rx="14" ry="7.5" transform="rotate(32 30 60)" fill="${c}"/>`);
  o += inlay(T, 'red', c => {
    let s = '';
    for (let i = 0; i < 5; i++) {
      const a = (-90 + i * 72) * Math.PI / 180;
      s += `<circle cx="${f(2 + 31 * Math.cos(a))}" cy="${f(-26 + 31 * Math.sin(a))}" r="24" fill="${c}"/>`;
    }
    return s;
  });
  o += inlay(T, 'green', c => `<circle cx="2" cy="-26" r="10" fill="${c}"/>`);
  for (let i = 0; i < 5; i++) {
    const a = (-90 + i * 72) * Math.PI / 180;
    o += `<circle cx="${f(2 + 19 * Math.cos(a))}" cy="${f(-26 + 19 * Math.sin(a))}" r="2.8" fill="${T.eyeFill}"/>`;
  }
  o += glyph(T, '一', -58, -98, 0.043, 'blue');
  o += glyph(T, '梅', 57, 93, 0.043, 'blue');
  return o;
}

// ---------- animals ----------
function cat(T, oneEar) {
  const M = T.animalMain;
  let o = '';
  o += inlay(T, M, c => `<path d="M 40,96 C 82,98 88,56 66,40" fill="none" stroke="${c}" stroke-width="17" stroke-linecap="round"/>`);
  const rightEar = oneEar ? 'M 54,-52 L 45,-80 L 31,-69 L 10,-70 Z' : 'M 54,-52 L 46,-104 L 10,-70 Z';
  o += inlay(T, M, c =>
    `<ellipse cx="0" cy="50" rx="50" ry="54" fill="${c}"/><ellipse cx="0" cy="-30" rx="58" ry="47" fill="${c}"/>`
    + `<path d="M -54,-52 L -46,-104 L -10,-70 Z" fill="${c}"/><path d="${rightEar}" fill="${c}"/>`);
  o += inlay(T, 'red', c => `<path d="M -45,-64 L -42,-90 L -25,-71 Z" fill="${c}"/>` + (oneEar ? '' : `<path d="M 45,-64 L 42,-90 L 25,-71 Z" fill="${c}"/>`));
  o += `<ellipse cx="0" cy="60" rx="24" ry="29" fill="${T.eyeFill}"/>`;
  o += inlay(T, 'red', c => `<rect x="-36" y="8" width="72" height="13" rx="6.5" fill="${c}"/>`);
  o += inlay(T, 'green', c => `<circle cx="0" cy="25" r="8.5" fill="${c}"/>`);
  o += `<ellipse cx="-23" cy="-36" rx="10.5" ry="12.5" fill="${T.eyeFill}"/><ellipse cx="23" cy="-36" rx="10.5" ry="12.5" fill="${T.eyeFill}"/>`;
  o += `<ellipse cx="-23" cy="-36" rx="3.8" ry="9.5" fill="${T.pupil}"/><ellipse cx="23" cy="-36" rx="3.8" ry="9.5" fill="${T.pupil}"/>`;
  o += `<path d="M -7,-19 L 7,-19 L 0,-11 Z" fill="${T.C.red.m}"/>`;
  o += `<path d="M 0,-11 C -2,-1 -14,-1 -16,-8 M 0,-11 C 2,-1 14,-1 16,-8" fill="none" stroke="${T.eyeFill}" stroke-width="3.2" stroke-linecap="round"/>`;
  o += `<path d="M -51,-21 L -29,-16 M -51,-8 L -29,-10 M 51,-21 L 29,-16 M 51,-8 L 29,-10" fill="none" stroke="${T.eyeFill}" stroke-width="2.6" stroke-linecap="round"/>`;
  o += `<path d="M -27,90 v11 M -15,91 v11 M 27,90 v11 M 15,91 v11" fill="none" stroke="${T.eyeFill}" stroke-width="3" stroke-linecap="round"/>`;
  return o;
}
function rooster(T) {
  const M = T.animalMain;
  let o = '';
  const plume = (d, key) => inlay(T, key, c => `<path d="${d}" fill="none" stroke="${c}" stroke-width="17" stroke-linecap="round"/>`);
  o += plume('M 30,26 C 50,0 58,-44 40,-84', 'green');
  o += plume('M 38,32 C 66,14 78,-22 68,-58', 'blue');
  o += plume('M 40,44 C 66,40 80,18 76,-10', 'red');
  o += inlay(T, T.animalBeak, c =>
    `<rect x="-16" y="66" width="7" height="36" rx="3" fill="${c}"/><rect x="8" y="66" width="7" height="36" rx="3" fill="${c}"/>`
    + `<rect x="-32" y="98" width="24" height="7" rx="3.5" fill="${c}"/><rect x="-8" y="98" width="24" height="7" rx="3.5" fill="${c}"/>`);
  o += inlay(T, 'red', c => `<circle cx="-50" cy="-60" r="9.5" fill="${c}"/><circle cx="-36" cy="-66" r="9.5" fill="${c}"/><circle cx="-22" cy="-60" r="9.5" fill="${c}"/>`);
  o += inlay(T, M, c =>
    `<ellipse cx="0" cy="36" rx="50" ry="40" fill="${c}"/>`
    + `<ellipse cx="-26" cy="2" rx="23" ry="36" transform="rotate(18 -26 2)" fill="${c}"/>`
    + `<circle cx="-36" cy="-34" r="25" fill="${c}"/>`);
  o += inlay(T, 'red', c => `<ellipse cx="-49" cy="-5" rx="7.5" ry="12" fill="${c}"/>`);
  o += inlay(T, T.animalBeak, c => `<path d="M -58,-41 L -81,-31 L -58,-22 Z" fill="${c}"/>`);
  o += inlay(T, 'green', c => `<path d="M -18,26 C 8,8 40,20 36,46 C 16,62 -12,54 -18,26 Z" fill="${c}"/>`);
  o += `<circle cx="-42" cy="-38" r="7" fill="${T.eyeFill}"/><circle cx="-43.5" cy="-38" r="3.2" fill="${T.pupil}"/>`;
  return o;
}
function mouse(T) {
  const M = T.animalMain;
  let o = '';
  o += inlay(T, 'ink', c => `<path d="M 52,78 C 92,80 90,26 62,22" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round"/>`);
  o += inlay(T, M, c => `<circle cx="-14" cy="-50" r="24" fill="${c}"/><circle cx="22" cy="-44" r="22" fill="${c}"/>`);
  o += inlay(T, 'red', c => `<circle cx="-14" cy="-50" r="13" fill="${c}"/><circle cx="22" cy="-44" r="11" fill="${c}"/>`);
  o += inlay(T, M, c =>
    `<ellipse cx="8" cy="48" rx="56" ry="44" fill="${c}"/>`
    + `<path d="M -80,6 C -72,-28 -38,-44 -8,-28 C 16,-12 10,34 -22,38 C -50,40 -74,26 -80,6 Z" fill="${c}"/>`);
  o += `<ellipse cx="4" cy="64" rx="30" ry="19" fill="${T.eyeFill}"/>`;
  o += inlay(T, 'red', c => `<ellipse cx="-20" cy="92" rx="15" ry="7" fill="${c}"/><ellipse cx="34" cy="92" rx="15" ry="7" fill="${c}"/>`);
  o += `<circle cx="-44" cy="-6" r="8" fill="${T.eyeFill}"/><circle cx="-45.5" cy="-6" r="4.2" fill="${T.pupil}"/>`;
  o += inlay(T, 'red', c => `<circle cx="-79" cy="7" r="6" fill="${c}"/>`);
  o += `<path d="M -63,13 L -50,24 M -60,18 L -52,32" fill="none" stroke="${T.eyeFill}" stroke-width="2.4" stroke-linecap="round"/>`;
  return o;
}
function centipede(T) {
  const M = T.animalMain;
  const N = 11, pts = [];
  for (let i = 0; i < N; i++) { const t = i / (N - 1); pts.push([38 * Math.sin(t * Math.PI * 2.1 + 0.4), -84 + t * 176]); }
  let o = '';
  o += inlay(T, 'red', c => {
    let s = '';
    for (let i = 1; i < N; i++) {
      const [x, y] = pts[i];
      s += `<path d="M ${f(x - 12)},${f(y)} L ${f(x - 29)},${f(y + 7)} M ${f(x + 12)},${f(y)} L ${f(x + 29)},${f(y + 7)}" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`;
    }
    return s;
  });
  for (let i = N - 1; i >= 1; i--) {
    const [x, y] = pts[i];
    o += inlay(T, i % 2 ? M : 'green', c => `<circle cx="${f(x)}" cy="${f(y)}" r="14" fill="${c}"/>`);
  }
  const [hx, hy] = pts[0];
  o += inlay(T, 'ink', c =>
    `<path d="M ${f(hx - 8)},${f(hy - 12)} C ${f(hx - 12)},${f(hy - 24)} ${f(hx - 24)},${f(hy - 27)} ${f(hx - 29)},${f(hy - 21)}" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`
    + `<path d="M ${f(hx + 8)},${f(hy - 12)} C ${f(hx + 12)},${f(hy - 24)} ${f(hx + 24)},${f(hy - 27)} ${f(hx + 29)},${f(hy - 21)}" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`);
  o += inlay(T, 'red', c => `<circle cx="${f(hx)}" cy="${f(hy)}" r="17" fill="${c}"/>`);
  o += `<circle cx="${f(hx - 7)}" cy="${f(hy - 3)}" r="4.2" fill="${T.eyeFill}"/><circle cx="${f(hx + 7)}" cy="${f(hy - 3)}" r="4.2" fill="${T.eyeFill}"/>`;
  o += `<circle cx="${f(hx - 7)}" cy="${f(hy - 3)}" r="1.9" fill="${T.pupil}"/><circle cx="${f(hx + 7)}" cy="${f(hy - 3)}" r="1.9" fill="${T.pupil}"/>`;
  return o;
}
const ANIMALS = {
  cat: ['Cat', T => cat(T, false)],
  'one-eared cat': ['One-eared cat', T => cat(T, true)],
  rooster: ['Rooster', rooster],
  mouse: ['Mouse', mouse],
  centipede: ['Centipede', centipede],
};
function faces(T) {
  const an = ANIMALS[T.animal];
  return [
    ['1 dot', dot1], ['5 dots', dot5], ['9 dots', dot9],
    ['1 bamboo', bird], ['5 bamboo', bam5], ['9 bamboo', bam9],
    ['1 character', t => wan(t, '一')], ['5 character', t => wan(t, '五')],
    ['9 character', t => wan(t, '九')], ['East wind', t => big(t, '東', 'ink')], ['North wind', t => big(t, '北', 'ink')],
    ['Red dragon', t => big(t, '中', 'red')], ['Green dragon', t => big(t, '發', 'green')], ['White dragon', whiteDragon],
    [an[0], an[1]], ['Flower 1, plum', flower],
  ];
}

// ---------- the tile block ----------
function tileBase(T, isBack) {
  const L = isBack ? T.layers.slice().reverse() : T.layers;
  let o = '';
  o += `<ellipse cx="${f(W / 2 + T.shadowDx)}" cy="${H + D + 9}" rx="${f(W * 0.6)}" ry="25" fill="url(#sh)"/>`;
  o += `<ellipse cx="${W / 2}" cy="${H + D}" rx="${f(W * 0.47)}" ry="9" fill="url(#sh2)"/>`;
  o += `<rect width="${W}" height="${H + D}" rx="${R}" fill="${L[L.length - 1].c}"/>`;
  o += `<g clip-path="url(#cB)">`;
  let acc = 0;
  L.forEach((l, i) => {
    const top = i === 0 ? H - R : H + D * acc;
    const bot = H + D * (acc + l.f);
    o += `<rect x="0" y="${f(top)}" width="${W}" height="${f(bot - top + 1)}" fill="${l.c}"/>`;
    acc += l.f;
  });
  if (T.dovetail && L.length > 1) {
    const yb = H + D * L[0].f;
    let d = '';
    for (let x = 7; x < W - 12; x += 22) d += `M ${x},${f(yb)} L ${x + 3},${f(yb + 5)} L ${x + 11},${f(yb + 5)} L ${x + 14},${f(yb)} Z `;
    o += `<path d="${d}" fill="${L[0].c}"/>`;
  }
  if (T.stripExtra) o += T.stripExtra(isBack);
  o += `<rect x="0" y="${H - R}" width="${W}" height="${R + D}" fill="url(#stV)"/>`;
  o += `<rect x="0" y="${H - R}" width="${W}" height="${R + D}" fill="url(#stH)"/>`;
  o += `</g>`;
  o += `<rect width="${W}" height="${H}" rx="${R}" fill="url(#${isBack ? 'backG' : 'faceG'})"/>`;
  o += `<g clip-path="url(#cF)">${isBack ? T._backArt : T._faceArt}</g>`;
  o += `<path d="M ${R},${H + 2.5} H ${W - R}" fill="none" stroke="#000000" stroke-opacity="0.22" stroke-width="3" stroke-linecap="round"/>`;
  o += `<path d="M ${f(R * 0.8)},${H - 1} H ${f(W - R * 0.8)}" fill="none" stroke="#FFFFFF" stroke-opacity="${T.bevel.lip}" stroke-width="2" stroke-linecap="round"/>`;
  o += `<rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="${R - 2}" fill="none" stroke="url(#bvL)" stroke-width="4"/>`;
  o += `<rect x="1.5" y="1.5" width="${W - 3}" height="${H - 3}" rx="${R - 1.5}" fill="none" stroke="url(#bvD)" stroke-width="3"/>`;
  return o;
}
function tileTop(T) {
  let o = `<g clip-path="url(#cF)">`;
  o += `<path d="M -4,-4 H ${W + 4} V ${f(H * 0.26)} C ${f(W * 0.72)},${f(H * 0.40)} ${f(W * 0.34)},${f(H * 0.16)} -4,${f(H * 0.33)} Z" fill="url(#gl)"/>`;
  o += `<rect x="24" y="11" width="70" height="9" rx="4.5" fill="#FFFFFF" opacity="${T.gloss.spec}"/>`;
  o += `<rect x="101" y="11" width="13" height="9" rx="4.5" fill="#FFFFFF" opacity="${T.gloss.spec}"/>`;
  o += `</g>`;
  o += `<rect x="1.5" y="1.5" width="${W - 3}" height="${H + D - 3}" rx="${R - 1}" fill="none" stroke="url(#rim)" stroke-width="3"/>`;
  return o;
}
function tileAt(T, x, y, inner, label) {
  let o = `<g transform="translate(${x} ${y})">`;
  o += `<use xlink:href="#tb"/>`;
  o += `<g transform="translate(${W / 2} ${H / 2}) scale(${T.cs})">${inner}</g>`;
  o += `<use xlink:href="#tt"/>`;
  if (T.tileExtra) o += T.tileExtra();
  o += `</g>`;
  const lw = label.length * 11.5 + 28;
  o += `<rect x="${f(x + W / 2 - lw / 2)}" y="${y + H + D + 24}" width="${f(lw)}" height="31" rx="15.5" fill="${T.dip[0]}" opacity="${T.dip[1]}"/>`;
  o += `<text x="${x + W / 2}" y="${y + H + D + 46}" text-anchor="middle" font-family="${T.fontUI}" font-size="21" font-weight="600" fill="${T.text.label}">${esc(label)}</text>`;
  return o;
}

// ---------- sheet furniture ----------
function bead(x, y, s, tint) {
  return `<ellipse cx="${f(x + s * 0.25)}" cy="${f(y + s * 0.95)}" rx="${f(s * 1.05)}" ry="${f(s * 0.34)}" fill="#000000" opacity="0.16"/>`
    + `<circle cx="${x}" cy="${y}" r="${s}" fill="#FFFFFF" opacity="0.26"/>`
    + `<circle cx="${x}" cy="${y}" r="${s}" fill="none" stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="1.5"/>`
    + `<path d="M ${f(x - s * 0.72)},${f(y + s * 0.3)} A ${f(s * 0.8)} ${f(s * 0.8)} 0 0 0 ${f(x + s * 0.72)},${f(y + s * 0.3)} A ${f(s * 1.1)} ${f(s * 1.1)} 0 0 1 ${f(x - s * 0.72)},${f(y + s * 0.3)} Z" fill="${tint}" opacity="0.55"/>`
    + `<circle cx="${f(x - s * 0.36)}" cy="${f(y - s * 0.38)}" r="${f(s * 0.22)}" fill="#FFFFFF" opacity="0.92"/>`;
}
const BEADS = [[1330, 66, 9], [1478, 170, 6], [1724, 50, 7], [2026, 204, 8], [2356, 236, 6], [38, 642, 7], [2368, 560, 8], [2040, 622, 6], [1188, 632, 7], [642, 628, 6], [2352, 1128, 9], [1996, 1140, 6]];

function bgSun(T, r) {
  const B = T.bg;
  let o = `<rect width="2400" height="1200" fill="url(#bgG)"/>`;
  [310, 625, 930].forEach((y, i) => { if (i % 2 === 0) o += `<rect x="0" y="${y}" width="2400" height="${i === 0 ? 315 : 270}" fill="${B.grainD}" opacity="0.05"/>`; });
  for (let k = 0; k < 80; k++) {
    const y = r() * 1200, x0 = r() * 2400 - 200, len = 300 + r() * 900, amp = (r() - 0.5) * 14;
    o += `<path d="M ${f(x0)},${f(y)} C ${f(x0 + len / 3)},${f(y + amp)} ${f(x0 + 2 * len / 3)},${f(y - amp)} ${f(x0 + len)},${f(y + amp * 0.3)}" fill="none" stroke="${r() < 0.6 ? B.grainD : B.grainL}" stroke-opacity="${f(0.08 + r() * 0.14)}" stroke-width="${f(0.8 + r() * 2)}"/>`;
  }
  [310, 625, 930].forEach(y => {
    o += `<path d="M 0,${y} H 2400" stroke="${B.grainD}" stroke-opacity="0.34" stroke-width="3"/>`;
    o += `<path d="M 0,${y + 3} H 2400" stroke="${B.grainL}" stroke-opacity="0.3" stroke-width="2"/>`;
  });
  o += `<path d="M 1500,-20 L 1900,-20 L 900,1220 L 500,1220 Z" fill="${B.shaft}" opacity="0.11"/>`;
  o += `<path d="M 2150,-20 L 2300,-20 L 1300,1220 L 1150,1220 Z" fill="${B.shaft}" opacity="0.09"/>`;
  o += `<path d="M 700,-20 L 860,-20 L -140,1220 L -300,1220 Z" fill="${B.shaft}" opacity="0.08"/>`;
  if (B.rings) {
    [[1612, 118, 56], [2232, 1086, 62]].forEach(([x, y, rr]) => {
      o += `<circle cx="${x}" cy="${y}" r="${rr}" fill="none" stroke="${B.ring}" stroke-opacity="0.32" stroke-width="6"/>`;
      o += `<circle cx="${x + 9}" cy="${y + 5}" r="${rr - 3}" fill="none" stroke="${B.ring}" stroke-opacity="0.16" stroke-width="4"/>`;
    });
  }
  BEADS.forEach(([x, y, s]) => { o += bead(x, y, s, '#FFC24D'); });
  o += `<rect width="2400" height="1200" fill="url(#vig)"/>`;
  return o;
}
function bgStorm(T, r) {
  const B = T.bg;
  let o = `<rect width="2400" height="1200" fill="url(#bgG)"/>`;
  o += `<rect width="2400" height="1200" fill="url(#tealG)"/>`;
  o += `<rect width="2400" height="1200" fill="url(#lampG)"/>`;
  for (let k = 0; k < B.rain; k++) {
    const x = r() * 2400, y = r() * 1200, len = 22 + r() * 34;
    o += `<path d="M ${f(x)},${f(y)} L ${f(x - len * 0.32)},${f(y + len)}" fill="none" stroke="#BCCBD6" stroke-opacity="${f(0.1 + r() * 0.22)}" stroke-width="${f(3 + r() * 2)}" stroke-linecap="round"/>`;
  }
  for (let k = 0; k < 12; k++) {
    const x = 40 + r() * 2320, y = 220 + r() * 960, rx = 14 + r() * 18;
    o += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(rx * 0.32)}" fill="none" stroke="#BCCBD6" stroke-opacity="0.18" stroke-width="2"/>`;
  }
  BEADS.forEach(([x, y, s]) => { o += bead(x, y, s, '#F5A53A'); });
  o += `<rect width="2400" height="1200" fill="url(#vig)"/>`;
  return o;
}
function header(T) {
  let o = '';
  const chars = Array.from(T.mark);
  chars.forEach((ch, i) => {
    const x = 76 + i * 84, y = 50;
    const id = glyphUse(T, ch, 'serif');
    o += `<rect x="${x}" y="${y + 8}" width="72" height="72" rx="16" fill="${dk(T.seal, 0.42)}"/>`;
    o += `<rect x="${x}" y="${y}" width="72" height="72" rx="16" fill="${T.seal}"/>`;
    o += `<rect x="${x + 9}" y="${y + 6}" width="38" height="7" rx="3.5" fill="#FFFFFF" opacity="0.4"/>`;
    o += `<use xlink:href="#${id}" transform="translate(${x + 36} ${y + 35}) scale(0.05)" fill="${dk(T.seal, 0.5)}"/>`;
    o += `<use xlink:href="#${id}" transform="translate(${x + 36} ${y + 37}) scale(0.05)" fill="${T.sealInk}"/>`;
  });
  const tx = 76 + chars.length * 84 + 14;
  o += `<text x="${tx}" y="115" font-family="${T.fontTitle}" font-size="68" font-weight="700" fill="${T.text.shadow}" opacity="0.35">${esc(T.en)}</text>`;
  o += `<text x="${tx}" y="111" font-family="${T.fontTitle}" font-size="68" font-weight="700" fill="${T.text.title}">${esc(T.en)}</text>`;
  o += `<text x="76" y="186" font-family="${T.fontUI}" font-size="27" font-weight="500" fill="${T.text.sub}">${esc(T.pitch)}</text>`;
  o += `<text x="2324" y="88" text-anchor="end" font-family="${T.fontUI}" font-size="30" font-weight="700" letter-spacing="6" fill="${T.text.title}">${esc(T.dir.toUpperCase())}</text>`;
  o += `<text x="2324" y="124" text-anchor="end" font-family="${T.fontUI}" font-size="21" font-weight="500" fill="${T.text.sub}">The Blank Edict, tile theme ${T.n} of 6</text>`;
  return o;
}
function profile(T) {
  const w = 250, h = 64, x = BX, y = 256;
  let o = `<g transform="translate(${x} ${y})">`;
  o += `<ellipse cx="${w / 2}" cy="${h + 8}" rx="${w * 0.56}" ry="16" fill="url(#sh)"/>`;
  o += `<g clip-path="url(#cPr)">`;
  let acc = 0;
  T.layers.forEach(l => { o += `<rect x="0" y="${f(h * acc)}" width="${w}" height="${f(h * l.f + 1)}" fill="${l.c}"/>`; acc += l.f; });
  if (T.dovetail) {
    const yb = h * T.layers[0].f;
    let d = '';
    for (let xx = 10; xx < w - 24; xx += 34) d += `M ${xx},${f(yb)} L ${xx + 5},${f(yb + 10)} L ${xx + 19},${f(yb + 10)} L ${xx + 24},${f(yb)} Z `;
    o += `<path d="${d}" fill="${T.layers[0].c}"/>`;
  }
  if (T.profileExtra) o += T.profileExtra(w, h);
  o += `<rect width="${w}" height="${h}" fill="url(#prV)"/>`;
  o += `<rect x="18" y="6" width="90" height="6" rx="3" fill="#FFFFFF" opacity="${T.gloss.spec}"/>`;
  o += `</g>`;
  o += `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="14" fill="none" stroke="url(#rim)" stroke-width="2.5"/>`;
  o += `</g>`;
  o += `<text x="${x + w / 2}" y="${y + h + 40}" text-anchor="middle" font-family="${T.fontUI}" font-size="21" font-weight="600" fill="${T.text.label}">Edge, seen from the side</text>`;
  return o;
}
function backBlock(T) {
  let o = profile(T);
  o += `<g transform="translate(${BX} ${BY}) scale(${f(BK)})">`;
  o += `<use xlink:href="#tbk"/><use xlink:href="#tt"/>`;
  if (T.tileExtra) o += T.tileExtra(true);
  o += `</g>`;
  const cy = BY + (H + D) * BK;
  o += `<text x="${BX + 125}" y="${f(cy + 54)}" text-anchor="middle" font-family="${T.fontUI}" font-size="30" font-weight="700" fill="${T.text.title}">Back</text>`;
  o += `<text x="${BX + 125}" y="${f(cy + 86)}" text-anchor="middle" font-family="${T.fontUI}" font-size="19" font-weight="500" fill="${T.text.sub}">identical on all 148 tiles</text>`;
  return o;
}
function swatches(T) {
  let o = '';
  T.sw.forEach(([name, hex], i) => {
    const x = 98 + i * 272, y = 1076;
    o += `<circle cx="${x}" cy="${y + 4}" r="23" fill="#000000" opacity="0.22"/>`;
    o += `<circle cx="${x}" cy="${y}" r="23" fill="${hex}" stroke="${T.text.label}" stroke-opacity="0.7" stroke-width="2.5"/>`;
    o += `<ellipse cx="${x - 7}" cy="${y - 10}" rx="9" ry="4.5" fill="#FFFFFF" opacity="0.45"/>`;
    o += `<text x="${x + 36}" y="${y - 3}" font-family="${T.fontUI}" font-size="19" font-weight="700" fill="${T.text.label}">${esc(name)}</text>`;
    o += `<text x="${x + 36}" y="${y + 20}" font-family="${T.fontUI}" font-size="17" font-weight="500" fill="${T.text.sub}">${hex}</text>`;
  });
  o += `<text x="76" y="1140" font-family="${T.fontUI}" font-size="20" font-weight="500" fill="${T.text.sub}">${esc(T.materials)}</text>`;
  o += `<text x="76" y="1170" font-family="${T.fontUI}" font-size="20" font-weight="500" fill="${T.text.sub}">${esc('Earned: ' + T.earnedShort)}</text>`;
  return o;
}

// ---------- texture helpers ----------
function wavyV(r, n, col, o0, o1, w0, w1, h) {
  let o = '';
  for (let i = 0; i < n; i++) {
    const x = 6 + r() * (W - 12), a = (r() - 0.5) * 12, b = (r() - 0.5) * 12;
    o += `<path d="M ${f(x)},2 C ${f(x + a)},${f(h * 0.33)} ${f(x + b)},${f(h * 0.66)} ${f(x + a * 0.4)},${h - 2}" fill="none" stroke="${col}" stroke-opacity="${f(o0 + r() * (o1 - o0))}" stroke-width="${f(w0 + r() * (w1 - w0))}"/>`;
  }
  return o;
}
function brushedH(r, n) {
  let o = '';
  for (let i = 0; i < n; i++) {
    const y = r() * H, x0 = r() * W * 0.6 - 10, len = 40 + r() * W;
    o += `<path d="M ${f(x0)},${f(y)} h ${f(len)}" stroke="${r() < 0.5 ? '#FFFFFF' : '#3C4B59'}" stroke-opacity="${f(0.08 + r() * 0.16)}" stroke-width="${f(0.6 + r() * 0.7)}"/>`;
  }
  return o;
}
function blobs(r, n, id, o0, o1, s0, s1) {
  let o = '';
  for (let i = 0; i < n; i++) {
    const cx = r() * W, cy = r() * H, rx = s0 + r() * (s1 - s0), ry = rx * (0.45 + r() * 0.5);
    o += `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" transform="rotate(${f(r() * 180)} ${f(cx)} ${f(cy)})" fill="url(#${id})" opacity="${f(o0 + r() * (o1 - o0))}"/>`;
  }
  return o;
}
function droplets(r, n) {
  let o = '';
  for (let i = 0; i < n; i++) {
    const x = 18 + r() * (W - 36), y = 30 + r() * (H - 50), s = 2.5 + r() * 4;
    o += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(s)}" ry="${f(s * 1.15)}" fill="#FFFFFF" opacity="0.2"/>`;
    o += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(s)}" ry="${f(s * 1.15)}" fill="none" stroke="#FFFFFF" stroke-opacity="0.45" stroke-width="0.8"/>`;
    o += `<circle cx="${f(x - s * 0.3)}" cy="${f(y - s * 0.4)}" r="${f(s * 0.24)}" fill="#FFFFFF" opacity="0.9"/>`;
  }
  return o;
}

// ---------- shared direction settings ----------
const SUN = {
  dir: 'Sunshower',
  fontTitle: "Fraunces, Recoleta, 'Cooper Std', Georgia, 'Times New Roman', serif",
  fontUI: "Jost, 'Avenir Next', Futura, 'Helvetica Neue', Arial, sans-serif",
  seal: '#D4492F', sealInk: '#F7ECCD',
  shadow: '#27305E', shadowDx: -8,
  rim: { l: ['#FFFFFF', 0.5], r: ['#FFC24D', 0.8] },
  bgKind: 'sun',
  dip: ['#FFFFFF', 0.36],
};
const STORM = {
  dir: 'Storm Lantern',
  fontTitle: "'Albertus Nova', 'Marcellus SC', Marcellus, Georgia, 'Times New Roman', serif",
  fontUI: "'Alegreya Sans', 'Gill Sans', 'Helvetica Neue', Arial, sans-serif",
  seal: '#D9422B', sealInk: '#F0E4C6',
  shadow: '#050A1A', shadowDx: 8,
  rim: { l: ['#F5A53A', 0.85], r: ['#BCCBD6', 0.6] },
  bgKind: 'storm',
  dip: ['#050B12', 0.5],
  text: { title: '#F0E4C6', sub: '#C4D3CE', label: '#E9E0C6', shadow: '#000000' },
};
const DARK_TEXT = { title: '#4A2612', sub: '#5E3519', label: '#4A2612', shadow: '#FFFFFF' };

// ---------- the six themes ----------
const THEMES = [
  // 1 ------------------------------------------------------------
  Object.assign({}, SUN, {
    n: 1, slug: 'first-table-bone', en: 'First Table Bone', mark: '頭桌骨竹', animal: 'cat',
    pitch: 'Fat cream bone on honey bamboo, thumb-worn and glowing amber at the edge. The set the story starts with.',
    earnedShort: 'yours from the first hand; its thumb-gloss deepens at 148, 1,000 and 9,000 hands',
    materials: 'Face: semi-matt cream bone, enamel-filled engraving.  Back: bare honey bamboo, grain lengthwise.  Edge: bone dovetailed to bamboo.',
    font: 'serif', cs: 1,
    face: { a: '#FFF9E6', b: '#F2E3B9' }, back: { a: '#E3A445', b: '#B66F22' },
    layers: [{ f: 0.42, c: '#F1E2B8' }, { f: 0.58, c: '#C98A33' }], dovetail: true,
    col: { blue: '#2E4E94', red: '#D4492F', green: '#3F9A3A', ink: '#27407F' }, shadeAmt: 0.38,
    inlay: { hi: [2, 2.8, 0.8], main: [1, 1.5] }, hiColor: '#FFFFFF', enamelSpec: 0.5,
    eyeFill: '#FFF6DC', pupil: '#1B1B2A', animalMain: 'blue', animalBeak: 'ink',
    bevel: { l: 0.95, d: 0.2, lip: 0.6 }, gloss: { band: 0.3, spec: 0.7 },
    text: { title: '#FFF3D2', sub: '#FBE4B8', label: '#FFF0CF', shadow: '#3A1C08' },
    dip: ['#3A1C08', 0.42],
    bg: { a: '#A5662D', b: '#7A431C', grainD: '#4E2A10', grainL: '#D9A060', shaft: '#FFE9A8', rings: true, ring: '#E3B273', vig: '#2E1505' },
    sw: [['Sunlit Bone', '#F7ECCD'], ['Honey Bamboo', '#C98A33'], ['Thumb Amber', '#F2B327'], ['Washed Indigo', '#2E4E94'], ['Faded Vermilion', '#D4492F'], ['Meadow Enamel', '#3F9A3A'], ['Teak', '#7C4421']],
    defs() {
      return rad('fGlow', 0.5, 0.5, 0.78, [[0.6, '#F2B327', 0], [1, '#F2A01F', 0.3]])
        + lin('bEdge', 0, 0, 1, 0, [[0, '#6B3A0E', 0.45], [0.2, '#6B3A0E', 0], [0.8, '#6B3A0E', 0], [1, '#6B3A0E', 0.45]]);
    },
    faceArt(r) { return wavyV(r, 16, '#CDB57A', 0.12, 0.32, 0.8, 2.4, H) + `<rect width="${W}" height="${H}" fill="url(#fGlow)"/>`; },
    backArt(r) {
      let o = wavyV(r, 26, '#7A4512', 0.12, 0.34, 0.8, 2.2, H) + wavyV(r, 12, '#FFD78A', 0.12, 0.3, 0.8, 1.8, H);
      for (const y of [H * 0.3, H * 0.72]) {
        o += `<path d="M 0,${f(y)} Q ${W / 2},${f(y + 6)} ${W},${f(y)}" fill="none" stroke="#6B3A0E" stroke-opacity="0.5" stroke-width="2.6"/>`;
        o += `<path d="M 0,${f(y + 3.5)} Q ${W / 2},${f(y + 9.5)} ${W},${f(y + 3.5)}" fill="none" stroke="#FFE0A0" stroke-opacity="0.45" stroke-width="2"/>`;
      }
      return o + `<rect width="${W}" height="${H}" fill="url(#bEdge)"/>`;
    },
  }),
  // 2 ------------------------------------------------------------
  Object.assign({}, STORM, {
    n: 2, slug: 'mandate-jade', en: 'The Mandate Jade', mark: '麟角玉牌', animal: 'centipede',
    pitch: 'The Mandate Set itself: pale river jade as glossy as a boiled sweet, milky at the edge, a sliver of antler in every back.',
    earnedShort: 'one suit per pillar warrant won; honours and flowers on the fifth step of the Jade Stair',
    materials: 'Face: pale grey-green jade, matt vermilion and blue-black ink.  Back: polished jade with an antler sliver.  Edge: solid jade, milky where it thins.',
    font: 'serif', cs: 1,
    face: { a: '#E6F8EE', b: '#A6DEC3' }, back: { a: '#66C7A3', b: '#278A6B' },
    layers: [{ f: 0.3, c: '#8FD9BB' }, { f: 0.7, c: '#2E9E7B' }],
    col: { blue: '#2A3F8C', red: '#D9422B', green: '#0C6B4B', ink: '#1F2C63' }, shadeAmt: 0.42,
    inlay: { hi: [2, 2.8, 0.75], main: [1, 1.5] }, hiColor: '#FFFFFF', enamelSpec: 0.45,
    eyeFill: '#EAF9F0', pupil: '#101830', animalMain: 'blue', animalBeak: 'ink',
    bevel: { l: 0.95, d: 0.28, lip: 0.7 }, gloss: { band: 0.36, spec: 0.8 },
    bg: { a: '#0E1B26', b: '#173B47', lamp: [430, 300, 1250, 0.5], teal: [2050, 1050, 1100, 0.55], rain: 70, vig: '#02060C' },
    sw: [['Milk Mint', '#A8E6CB'], ['Stele Jade', '#2E9E7B'], ['Antler Bone', '#F0E4C6'], ['Ember Vermilion', '#D9422B'], ['Blue-Black Ink', '#1F2C63'], ['Deep Indigo', '#2A3F8C'], ['Bottle Green', '#0C6B4B']],
    defs() {
      return rad('jC', 0.5, 0.5, 0.5, [[0, '#FFFFFF', 0.75], [1, '#FFFFFF', 0]])
        + rad('jV', 0.5, 0.5, 0.5, [[0, '#1E8A68', 0.5], [1, '#1E8A68', 0]])
        + rad('jGlow', 0.5, 0.5, 0.78, [[0.55, '#F2FFF8', 0], [1, '#F2FFF8', 0.6]])
        + rad('jGlowB', 0.5, 0.5, 0.78, [[0.55, '#A8E6CB', 0], [1, '#C9F5E0', 0.55]]);
    },
    faceArt(r) {
      return blobs(r, 7, 'jC', 0.4, 0.8, 30, 75) + blobs(r, 4, 'jV', 0.25, 0.5, 30, 70)
        + wavyV(r, 4, '#FFFFFF', 0.2, 0.4, 0.8, 1.6, H) + `<rect width="${W}" height="${H}" fill="url(#jGlow)"/>`;
    },
    backArt(r) {
      let o = blobs(r, 7, 'jC', 0.25, 0.55, 30, 80) + blobs(r, 5, 'jV', 0.4, 0.8, 30, 70) + wavyV(r, 4, '#FFFFFF', 0.15, 0.3, 0.8, 1.6, H);
      const cx = W * 0.6, cy = H * 0.36;
      const moon = `M ${f(cx)},${f(cy - 30)} A 30 30 0 0 1 ${f(cx)},${f(cy + 30)} A 33 33 0 0 0 ${f(cx)},${f(cy - 30)} Z`;
      o += `<path d="${moon}" transform="translate(1.6 2.2)" fill="#FFFFFF" opacity="0.5"/><path d="${moon}" fill="#7A6A48"/><path d="${moon}" transform="translate(0.8 1.1)" fill="#F0E4C6"/>`;
      return o + droplets(r, 11) + `<rect width="${W}" height="${H}" fill="url(#jGlowB)"/>`;
    },
  }),
  // 3 ------------------------------------------------------------
  Object.assign({}, STORM, {
    n: 3, slug: 'four-trades-horn', en: 'Four Trades Horn', mark: '四行角牌', animal: 'rooster',
    pitch: 'The night set: black buffalo horn that goes amber where the lantern gets through, cut by four guilds and filled with lime.',
    earnedShort: 'win twenty chicken hands, and one hand holding each of the four animals',
    materials: 'Face: polished black horn, engraving filled with white lime and one colour per suit.  Back: black horn, one burned ring.  Edge: horn thinning to amber.',
    font: 'sans', cs: 1,
    face: { a: '#2E2522', b: '#110D0C' }, back: { a: '#322825', b: '#0E0B0A' },
    layers: [{ f: 0.36, c: '#5A3414' }, { f: 0.64, c: '#C07A22' }],
    col: { blue: '#62B5F5', red: '#FF5B3A', green: '#53D17E', ink: '#F4EFE0' }, shadeAmt: 0.78,
    inlay: { hi: [1.6, 2.2, 0.45], main: [0.9, 1.3] }, hiColor: '#8A6A4A', enamelSpec: 0.22,
    eyeFill: '#1A1412', pupil: '#F4EFE0', animalMain: 'ink', animalBeak: 'green',
    bevel: { l: 0.55, d: 0.4, lip: 0.35 }, gloss: { band: 0.22, spec: 0.55 },
    rim: { l: ['#F5A53A', 0.9], r: ['#F5A53A', 0.55] },
    bg: { a: '#0E1B26', b: '#1C3340', lamp: [1060, 640, 1500, 0.72], teal: [2300, 80, 900, 0.5], rain: 50, vig: '#02060C' },
    sw: [['Night Horn', '#1A1412'], ['Thin-Edge Amber', '#E8902A'], ['Lime White', '#F4EFE0'], ['Rooster Red', '#FF5B3A'], ['Tarp Blue', '#62B5F5'], ['Pandan Green', '#53D17E'], ['Burned Ring', '#C4691C']],
    defs() {
      return rad('hGlow', 0.5, 0.5, 0.78, [[0.5, '#F5A53A', 0], [0.86, '#E8902A', 0.34], [1, '#FFB347', 0.72]]);
    },
    faceArt(r) { return wavyV(r, 9, '#8A5426', 0.16, 0.38, 3, 10, H) + `<rect width="${W}" height="${H}" fill="url(#hGlow)"/>`; },
    backArt(r) {
      let o = wavyV(r, 9, '#8A5426', 0.16, 0.38, 3, 10, H) + `<rect width="${W}" height="${H}" fill="url(#hGlow)"/>`;
      o += `<circle cx="${W / 2}" cy="${H / 2}" r="21" fill="none" stroke="#000000" stroke-opacity="0.6" stroke-width="8"/>`;
      o += `<circle cx="${W / 2}" cy="${H / 2}" r="21" fill="none" stroke="#C4691C" stroke-width="4.5"/>`;
      o += `<circle cx="${W / 2 + 0.8}" cy="${H / 2 + 1.2}" r="21" fill="none" stroke="#F0A04A" stroke-opacity="0.55" stroke-width="1.6"/>`;
      return o;
    },
    stripExtra() { return `<rect x="0" y="${H - R}" width="${W}" height="${R + D}" fill="url(#hGlow)" opacity="0.6"/>`; },
  }),
  // 4 ------------------------------------------------------------
  Object.assign({}, SUN, {
    n: 4, slug: 'second-sky-porcelain', en: 'Second Sky Porcelain', mark: '朱雀影瓷', animal: 'mouse',
    pitch: 'White South Reach porcelain painted in cobalt with one touch of vermilion, backed in a black glaze as still as water.',
    earnedShort: "win House Zhu's Sitting at the Mirror Table, and hold each of the eight Inner Court tiles in a winning hand",
    materials: 'Face: white porcelain, underglaze cobalt, overglaze vermilion and clove green.  Back: mirror-black glaze.  Edge: glazed white, one unglazed line.',
    font: 'serif', cs: 0.93,
    face: { a: '#FFFFFF', b: '#E6EDF4' }, back: { a: '#1C2028', b: '#05060A' },
    layers: [{ f: 0.6, c: '#F4F6F8' }, { f: 0.14, c: '#E3D3B5' }, { f: 0.26, c: '#0E1014' }],
    col: { blue: '#1F4FB0', red: '#D4492F', green: '#2F8057', ink: '#1A3F93' }, shadeAmt: 0.3,
    inlay: { hi: null, main: [0.7, 1] }, hiColor: '#FFFFFF', enamelSpec: 0.55,
    eyeFill: '#FFFFFF', pupil: '#0F1F4A', animalMain: 'blue', animalBeak: 'ink',
    bevel: { l: 1, d: 0.16, lip: 0.8 }, gloss: { band: 0.34, spec: 0.95 },
    text: DARK_TEXT,
    bg: { a: '#ECC27C', b: '#CE9445', grainD: '#8A5A1E', grainL: '#FFE3AE', shaft: '#FFF6D6', rings: false, vig: '#6B3E10' },
    sw: [['Glaze White', '#FBFCFD'], ['Underglaze Cobalt', '#1F4FB0'], ['Overglaze Vermilion', '#D4492F'], ['Clove Green', '#2F8057'], ['Biscuit', '#E3D3B5'], ['Mirror Black', '#0B0D12']],
    defs() {
      return rad('pShade', 0.5, 0.5, 0.78, [[0.5, '#B7C8DD', 0], [1, '#B7C8DD', 0.4]]);
    },
    faceArt() {
      return `<rect width="${W}" height="${H}" fill="url(#pShade)"/>`
        + `<rect x="10.5" y="10.5" width="${W - 21}" height="${H - 21}" rx="${R - 9}" fill="none" stroke="#1F4FB0" stroke-width="3.2"/>`
        + `<rect x="16.5" y="16.5" width="${W - 33}" height="${H - 33}" rx="${R - 14}" fill="none" stroke="#1F4FB0" stroke-opacity="0.75" stroke-width="1.2"/>`;
    },
    backArt(r) {
      let o = '';
      for (let i = 0; i < 120; i++) o += `<circle cx="${f(r() * W)}" cy="${f(r() * H)}" r="${f(0.8 + r() * 1.5)}" fill="#9FB6D9" opacity="${f(0.1 + r() * 0.22)}"/>`;
      o += `<path d="M ${f(W * 0.15)},${f(H * 0.1)} L ${f(W * 0.53)},${f(H * 0.07)} L ${f(W * 0.49)},${f(H * 0.41)} L ${f(W * 0.12)},${f(H * 0.45)} Z" fill="#DCE8F5" opacity="0.15"/>`;
      o += `<path d="M ${f(W * 0.34)},${f(H * 0.085)} L ${f(W * 0.305)},${f(H * 0.43)} M ${f(W * 0.135)},${f(H * 0.27)} L ${f(W * 0.51)},${f(H * 0.24)}" fill="none" stroke="#05060A" stroke-opacity="0.7" stroke-width="3"/>`;
      o += `<ellipse cx="${f(W * 0.6)}" cy="${f(H * 0.7)}" rx="70" ry="16" transform="rotate(-18 ${f(W * 0.6)} ${f(H * 0.7)})" fill="#D4492F" opacity="0.14"/>`;
      o += `<ellipse cx="${f(W * 0.6)}" cy="${f(H * 0.7)}" rx="52" ry="6" transform="rotate(-18 ${f(W * 0.6)} ${f(H * 0.7)})" fill="#E2573C" opacity="0.32"/>`;
      return o;
    },
  }),
  // 5 ------------------------------------------------------------
  Object.assign({}, STORM, {
    n: 5, slug: 'tiger-guard-field-steel', en: 'Tiger Guard Field Steel', mark: '白虎行軍鋼牌', animal: 'one-eared cat',
    pitch: 'A field set for soldiers: brushed steel with knurled edges and white field enamel, heavy enough for the Stone Table in rain.',
    earnedShort: "win House Bai's Sitting at the Stone Table, and thirty hands with three or more exposed sets",
    materials: 'Face: brushed steel, etched and flooded with white enamel, suit colours laid in.  Back: plain brushed steel.  Edge: knurled steel.',
    font: 'sans', cs: 0.84,
    face: { a: '#DDE6ED', b: '#94A7B7' }, back: { a: '#CCD7E0', b: '#7E92A3' },
    layers: [{ f: 0.12, c: '#F2F1EA' }, { f: 0.88, c: '#8496A6' }],
    col: { blue: '#1F3F8A', red: '#D9422B', green: '#1C8558', ink: '#1A2433' }, shadeAmt: 0.4,
    inlay: { hi: [1.4, 2, 0.9], main: [0.8, 1.2] }, hiColor: '#FFFFFF', enamelSpec: 0.4,
    eyeFill: '#FAF9F3', pupil: '#0F1620', animalMain: 'blue', animalBeak: 'ink',
    bevel: { l: 0.9, d: 0.34, lip: 0.7 }, gloss: { band: 0.2, spec: 0.75 },
    rim: { l: ['#BCCBD6', 0.7], r: ['#F5A53A', 0.85] },
    shadowDx: -8,
    bg: { a: '#0B1720', b: '#2D4C5E', lamp: [2000, 230, 1100, 0.46], teal: [300, 1000, 1200, 0.5], rain: 130, vig: '#02060C' },
    sw: [['Tiger Steel', '#BCCBD6'], ['Gunmetal', '#55677A'], ['Field Enamel', '#FAF9F3'], ['Signal Vermilion', '#D9422B'], ['Guard Indigo', '#1F3F8A'], ['Field Green', '#1C8558'], ['Rain Slate', '#2D4C5E']],
    defs() {
      return `<pattern id="knurl" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M 0,6 L 6,0 M 0,0 L 6,6" fill="none" stroke="#1F2B38" stroke-opacity="0.5" stroke-width="0.9"/></pattern>`
        + lin('enG', 0, 0, 1, 1, [[0, '#FFFFFF'], [1, '#E6E7E2']])
        + lin('enD', 0, 0, 0, 1, [[0, '#1F2B38', 0.55], [0.35, '#1F2B38', 0]])
        + lin('enL', 0, 0, 0, 1, [[0.6, '#FFFFFF', 0], [1, '#FFFFFF', 0.95]]);
    },
    faceArt(r) {
      let o = brushedH(r, 70);
      const x = 15, y = 15, w = W - 30, h = H - 30;
      o += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="17" fill="url(#enG)"/>`;
      o += `<rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${h - 2}" rx="16" fill="none" stroke="url(#enD)" stroke-width="3"/>`;
      o += `<rect x="${x - 1}" y="${y - 1}" width="${w + 2}" height="${h + 2}" rx="18" fill="none" stroke="url(#enL)" stroke-width="2"/>`;
      for (const [cx, cy] of [[12.5, 12.5], [W - 12.5, 12.5], [12.5, H - 12.5], [W - 12.5, H - 12.5]]) {
        o += `<circle cx="${cx}" cy="${cy}" r="3.6" fill="#4A5B6C"/><circle cx="${cx - 0.9}" cy="${cy - 1}" r="1.3" fill="#FFFFFF" opacity="0.8"/>`;
      }
      return o;
    },
    backArt(r) {
      let o = brushedH(r, 90);
      for (let i = 0; i < 7; i++) {
        const cy = 26 + i * 37, cx = i % 2 ? W * 0.68 : W * 0.32;
        o += `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(62 - (i % 3) * 8)}" ry="6.5" transform="rotate(${i % 2 ? -24 : 24} ${f(cx)} ${f(cy)})" fill="#FFFFFF" opacity="0.2"/>`;
      }
      return o + droplets(r, 9);
    },
    stripExtra() { return `<rect x="0" y="${H - R}" width="${W}" height="${R + D}" fill="url(#knurl)"/>`; },
    profileExtra(w, h) { return `<rect x="0" y="${f(h * 0.12)}" width="${w}" height="${f(h * 0.88)}" fill="url(#knurl)"/>`; },
  }),
  // 6 ------------------------------------------------------------
  Object.assign({}, SUN, {
    n: 6, slug: 'tide-strung', en: 'Tide-Strung', mark: '潮串牌', animal: 'rooster',
    pitch: 'A set that lives on boats: pearl shell pinned to salt-bleached boat timber, strung on tarred cord like a catch.',
    earnedShort: 'win nine hands on the Kelong Roads that each hold a pong or kong of Bamboo, the ninth self-drawn',
    materials: 'Face: pearl shell held by one copper rivet gone green.  Back: sea-worn hardwood with one burned horizon line.  Edge: boat-rib wood under a sliver of shell.',
    font: 'serif', cs: 0.84,
    face: { a: '#74503A', b: '#3E2616' }, back: { a: '#8F7157', b: '#56392A' },
    layers: [{ f: 0.2, c: '#F3EBDD' }, { f: 0.8, c: '#4A2E1C' }],
    col: { blue: '#24508F', red: '#D4492F', green: '#2C8C5C', ink: '#1F3F78' }, shadeAmt: 0.4,
    inlay: { hi: [1.8, 2.5, 0.85], main: [0.9, 1.4] }, hiColor: '#FFFFFF', enamelSpec: 0.45,
    eyeFill: '#FFFAF0', pupil: '#14203A', animalMain: 'blue', animalBeak: 'ink',
    bevel: { l: 0.6, d: 0.3, lip: 0.45 }, gloss: { band: 0.24, spec: 0.6 },
    text: DARK_TEXT,
    bg: { a: '#F7E9C2', b: '#E3C88E', grainD: '#A98645', grainL: '#FFF7DC', shaft: '#FFFFFF', rings: false, vig: '#8A6A2E' },
    sw: [['Pearl Shell', '#FBF6EC'], ['Shell Rose', '#F7C2D3'], ['Shell Aqua', '#A6E3DA'], ['Boat-Rib Wood', '#4A2E1C'], ['Verdigris Rivet', '#4FA58C'], ['Tarred Cord', '#2B2420'], ['Faded Vermilion', '#D4492F']],
    plate() {
      const x0 = 13, y0 = 13, x1 = W - 13, y1 = H - 13, r = 15, c = 38;
      return `M ${x0 + r},${y0} H ${x1 - c} L ${x1},${y0 + c} V ${y1 - r} Q ${x1},${y1} ${x1 - r},${y1} H ${x0 + r} Q ${x0},${y1} ${x0},${y1 - r} V ${y0 + r} Q ${x0},${y0} ${x0 + r},${y0} Z`;
    },
    defs() {
      return `<clipPath id="cP"><path d="${this.plate()}"/></clipPath>`
        + lin('peG', 0, 0, 1, 1, [[0, '#FFFFFF'], [1, '#F2E9DA']])
        + rad('peR', 0.5, 0.5, 0.5, [[0, '#FFB3CC', 0.7], [1, '#FFB3CC', 0]])
        + rad('peA', 0.5, 0.5, 0.5, [[0, '#8FE3D8', 0.7], [1, '#8FE3D8', 0]])
        + rad('peY', 0.5, 0.5, 0.5, [[0, '#FFE49A', 0.7], [1, '#FFE49A', 0]])
        + rad('peL', 0.5, 0.5, 0.5, [[0, '#C9B8F5', 0.6], [1, '#C9B8F5', 0]]);
    },
    faceArt(r) {
      let o = wavyV(r, 18, '#E0CDAA', 0.14, 0.34, 1, 2.6, H) + wavyV(r, 8, '#1E0F07', 0.18, 0.36, 1, 2.4, H);
      const p = this.plate();
      o += `<path d="${p}" transform="translate(-1.2 -1.8)" fill="#1A0D06" opacity="0.7"/>`;
      o += `<path d="${p}" transform="translate(1.2 1.8)" fill="#E9D2AE" opacity="0.5"/>`;
      o += `<path d="${p}" fill="url(#peG)"/>`;
      o += `<g clip-path="url(#cP)">`;
      o += `<ellipse cx="46" cy="58" rx="96" ry="70" transform="rotate(-30 46 58)" fill="url(#peR)"/>`;
      o += `<ellipse cx="160" cy="140" rx="90" ry="78" transform="rotate(-30 160 140)" fill="url(#peA)"/>`;
      o += `<ellipse cx="50" cy="226" rx="100" ry="62" transform="rotate(-30 50 226)" fill="url(#peY)"/>`;
      o += `<ellipse cx="176" cy="238" rx="60" ry="44" fill="url(#peL)"/>`;
      for (let rr = 110; rr < 470; rr += 31) o += `<circle cx="-40" cy="${H + 50}" r="${rr}" fill="none" stroke="#FFFFFF" stroke-opacity="0.5" stroke-width="1.5"/>`;
      o += `</g>`;
      // the one copper rivet, gone green
      const rx = W / 2, ry = H - 25;
      o += `<circle cx="${rx}" cy="${ry + 1.5}" r="7.5" fill="#1E3A33" opacity="0.6"/><circle cx="${rx}" cy="${ry}" r="7" fill="#4FA58C"/>`;
      o += `<circle cx="${rx}" cy="${ry}" r="3.4" fill="#B86A3A"/><circle cx="${rx - 2.2}" cy="${ry - 2.4}" r="1.6" fill="#FFFFFF" opacity="0.8"/>`;
      return o;
    },
    backArt(r) {
      let o = wavyV(r, 26, '#F0E2C8', 0.14, 0.36, 1, 2.8, H) + wavyV(r, 16, '#2A170C', 0.16, 0.36, 1, 2.6, H);
      const y = H * 0.44;
      o += `<path d="M 8,${f(y + 2)} C ${f(W * 0.3)},${f(y - 1)} ${f(W * 0.7)},${f(y + 5)} ${W - 8},${f(y + 2)}" fill="none" stroke="#F3DDB6" stroke-opacity="0.5" stroke-width="2.4" stroke-linecap="round"/>`;
      o += `<path d="M 8,${f(y)} C ${f(W * 0.3)},${f(y - 3)} ${f(W * 0.7)},${f(y + 3)} ${W - 8},${f(y)}" fill="none" stroke="#1C0F08" stroke-opacity="0.9" stroke-width="4.5" stroke-linecap="round"/>`;
      return o;
    },
    tileExtra() {
      const hx = W - 17, hy = 17;
      let o = `<circle cx="${hx}" cy="${hy}" r="8.5" fill="#E9D2AE" opacity="0.45"/><circle cx="${hx}" cy="${hy}" r="7.5" fill="#120B07"/>`;
      o += `<path d="M ${hx},${hy + 1} C ${hx + 1},${hy - 18} ${hx - 6},${hy - 34} ${hx - 10},-36" fill="none" stroke="#2B2420" stroke-width="6.5" stroke-linecap="round"/>`;
      o += `<path d="M ${hx - 1},${hy - 6} C ${hx - 1},${hy - 20} ${hx - 7},${hy - 33} ${hx - 10},-34" fill="none" stroke="#7A6A5C" stroke-opacity="0.7" stroke-width="1.6" stroke-linecap="round"/>`;
      return o;
    },
    rowExtra() {
      let o = '';
      for (const y of [Y1, Y2]) {
        const x0 = GX - 26, x1 = GX + 7 * PX + W + 10, yy = y - 36;
        let d = `M ${x0},${yy - 4}`;
        for (let i = 0; i < 8; i++) {
          const kx = GX + i * PX + W - 27;
          d += ` Q ${f(kx - PX / 2)},${yy + 7} ${kx},${yy}`;
        }
        d += ` L ${x1},${yy - 3}`;
        o += `<path d="${d}" fill="none" stroke="#000000" stroke-opacity="0.18" stroke-width="8" stroke-linecap="round" transform="translate(-5 9)"/>`;
        o += `<path d="${d}" fill="none" stroke="#2B2420" stroke-width="7.5" stroke-linecap="round"/>`;
        o += `<path d="${d}" fill="none" stroke="#7A6A5C" stroke-opacity="0.6" stroke-width="1.6" stroke-linecap="round" transform="translate(0 -1.8)"/>`;
        for (let i = 0; i < 8; i++) o += `<circle cx="${GX + i * PX + W - 27}" cy="${yy}" r="6.5" fill="#2B2420"/>`;
      }
      // the back tile hangs from its own short knot
      const bx = BX + (W - 27) * BK, by = BY - 36 * BK;
      o += `<circle cx="${f(bx)}" cy="${f(by)}" r="8" fill="#2B2420"/>`;
      return o;
    },
    profileExtra(w, h) {
      return `<circle cx="${w / 2}" cy="${f(h * 0.1)}" r="6" fill="#4FA58C"/><rect x="${w / 2 - 2.5}" y="${f(h * 0.1)}" width="5" height="${f(h * 0.45)}" fill="#8A5230"/>`
        + `<circle cx="${w - 24}" cy="${f(h * 0.55)}" r="7" fill="#120B07"/>`;
    },
  }),
];

// ---------- assemble one sheet ----------
function sheet(T) {
  T._used = new Set();
  T.C = {};
  for (const k of Object.keys(T.col)) T.C[k] = { m: T.col[k], d: dk(T.col[k], T.shadeAmt) };
  const r = rng(T.n * 7919 + 13);
  T._faceArt = T.faceArt(r);
  T._backArt = T.backArt(r);

  let body = '';
  body += T.bgKind === 'sun' ? bgSun(T, r) : bgStorm(T, r);
  body += header(T);
  if (T.rowExtra) body += T.rowExtra();
  faces(T).forEach((fc, i) => {
    const col = i % 8, row = (i / 8) | 0;
    body += tileAt(T, GX + col * PX, row ? Y2 : Y1, fc[1](T), fc[0]);
  });
  body += backBlock(T);
  body += swatches(T);

  const B = T.bg;
  let defs = '';
  defs += lin('bgG', 0, 0, 0, 1, [[0, B.a], [1, B.b]]);
  defs += rad('vig', 0.5, 0.5, 0.75, [[0.55, B.vig, 0], [1, B.vig, T.bgKind === 'sun' ? 0.3 : 0.6]]);
  if (T.bgKind === 'storm') {
    defs += rad('lampG', B.lamp[0], B.lamp[1], B.lamp[2], [[0, '#FFC76B', B.lamp[3]], [0.35, '#F5A53A', B.lamp[3] * 0.55], [1, '#F5A53A', 0]], true);
    defs += rad('tealG', B.teal[0], B.teal[1], B.teal[2], [[0, '#1E6E78', B.teal[3]], [1, '#1E6E78', 0]], true);
  }
  defs += lin('faceG', 0, 0, 1, 1, [[0, T.face.a], [1, T.face.b]]);
  defs += lin('backG', 0, 0, 1, 1, [[0, T.back.a], [1, T.back.b]]);
  defs += lin('bvL', 0, 0, 0, 1, [[0, '#FFFFFF', T.bevel.l], [0.5, '#FFFFFF', 0]]);
  defs += lin('bvD', 0, 0, 0, 1, [[0.55, '#000000', 0], [1, '#000000', T.bevel.d]]);
  defs += lin('gl', 0, 0, 0, 1, [[0, '#FFFFFF', T.gloss.band], [1, '#FFFFFF', 0.02]]);
  defs += lin('rim', 0, 0, 1, 0, [[0, T.rim.l[0], T.rim.l[1]], [0.22, T.rim.l[0], 0], [0.78, T.rim.r[0], 0], [1, T.rim.r[0], T.rim.r[1]]]);
  defs += rad('sh', 0.5, 0.5, 0.5, [[0, T.shadow, 0.55], [1, T.shadow, 0]]);
  defs += rad('sh2', 0.5, 0.5, 0.5, [[0, T.shadow, 0.7], [1, T.shadow, 0]]);
  defs += lin('stV', 0, 0, 0, 1, [[0, '#FFFFFF', 0], [0.5, '#FFFFFF', 0.16], [0.56, '#000000', 0.04], [1, '#000000', 0.4]]);
  defs += lin('stH', 0, 0, 1, 0, [[0, '#000000', 0.32], [0.1, '#000000', 0], [0.9, '#000000', 0], [1, '#000000', 0.32]]);
  defs += lin('prV', 0, 0, 0, 1, [[0, '#FFFFFF', 0.35], [0.4, '#FFFFFF', 0], [0.6, '#000000', 0], [1, '#000000', 0.32]]);
  defs += `<clipPath id="cF"><rect width="${W}" height="${H}" rx="${R}"/></clipPath>`;
  defs += `<clipPath id="cB"><rect width="${W}" height="${H + D}" rx="${R}"/></clipPath>`;
  defs += `<clipPath id="cPr"><rect width="250" height="64" rx="15"/></clipPath>`;
  defs += T.defs();
  for (const key of Array.from(T._used).sort()) {
    const [font, ch] = key.split(':');
    defs += `<path id="${gid(font, ch)}" d="${GLYPHS[font][ch].d}"/>`;
  }
  defs += `<g id="tb">${tileBase(T, false)}</g>`;
  defs += `<g id="tbk">${tileBase(T, true)}</g>`;
  defs += `<g id="tt">${tileTop(T)}</g>`;

  return `<?xml version="1.0" encoding="UTF-8"?>\n`
    + `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="2400" height="1200" viewBox="0 0 2400 1200">\n`
    + `<title>${esc(`Heavenly Hand tile theme ${T.n}: ${T.en} (${T.dir})`)}</title>\n`
    + `<defs>${defs}</defs>\n${body}\n</svg>\n`;
}

const written = [];
for (const T of THEMES) {
  const file = path.join(OUT, `theme-${T.n}-${T.slug}.svg`);
  const svg = sheet(T);
  fs.writeFileSync(file, svg);
  written.push(`${path.basename(file)}  ${(svg.length / 1024).toFixed(0)} KB  glyphs: ${Array.from(T._used).map(k => k.split(':')[1]).join('')}`);
}
console.log(written.join('\n'));
