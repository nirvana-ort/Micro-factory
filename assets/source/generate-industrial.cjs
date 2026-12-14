'use strict';

// 0.6.0 industrial art set: fixed dimetric 2.5D, warm pencil ink and paper grain.
// Run: node assets/source/generate-industrial.cjs
// No network, third-party packages, random numbers or image generation required.

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'industrial');
const resourceDir = path.join(outDir, 'resources');
fs.mkdirSync(resourceDir, { recursive: true });

const INK = '#49443c';
const PAPER = '#e9dfcd';
const BUILDING_SIZE = 320;
const BUILDING_ANCHOR = [160, 276];
const TERRAIN_SIZE = [256, 180];
const TERRAIN_ANCHOR = [128, 168];
const ICON_SIZE = 64;
const ICON_ANCHOR = [32, 56];

const BUILDING_IDS = [
  'ironMine', 'lumberMill', 'silicaMine', 'copperMine',
  'alloyFoundry', 'sawmill', 'chipPlant', 'machineryPlant',
  'furniturePlant', 'electronicsPlant', 'power', 'recycler'
];
const TERRAIN_IDS = ['forest-a', 'forest-b', 'wilderness', 'cleared'];
const RESOURCE_IDS = ['iron', 'wood', 'silica', 'copper', 'alloy', 'planks', 'chips', 'machinery', 'furniture', 'electronics'];

const NAMES = {
  ironMine: '铁矿场', lumberMill: '伐木场', silicaMine: '硅砂矿', copperMine: '铜矿场',
  alloyFoundry: '合金厂', sawmill: '板材厂', chipPlant: '芯片厂', machineryPlant: '机械厂',
  furniturePlant: '家具厂', electronicsPlant: '电子厂', power: '发电厂', recycler: '回收站',
  'forest-a': '森林甲', 'forest-b': '森林乙', wilderness: '荒野', cleared: '已清理地块',
  iron: '铁矿石', wood: '木材', silica: '硅砂', copper: '铜矿石', alloy: '合金',
  planks: '板材', chips: '芯片', machinery: '机械', furniture: '家具', electronics: '电子设备'
};

function n(value) {
  return Math.round(value * 10) / 10;
}

function rgb(hex) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16));
}

function mix(a, b, amount) {
  const aa = rgb(a);
  const bb = rgb(b);
  return '#' + aa.map((v, i) => Math.round(v + (bb[i] - v) * amount).toString(16).padStart(2, '0')).join('');
}

function lighten(hex, amount) { return mix(hex, '#fffaf0', amount); }
function darken(hex, amount) { return mix(hex, '#302e2a', amount); }

function palette(roof, wall, accent, glass = '#a9d8d2') {
  return {
    roof, wall, accent, glass,
    roofLight: lighten(roof, .32),
    roofDark: darken(roof, .12),
    left: lighten(wall, .04),
    leftDark: darken(wall, .15),
    right: darken(wall, .07),
    rightDark: darken(wall, .24),
    metalLight: '#f2f0e4',
    metal: '#b5beb6',
    metalDark: '#778780'
  };
}

const PALETTES = {
  ironMine: palette('#d8b35f', '#b9914b', '#65736d', '#b8d4c8'),
  lumberMill: palette('#88a86d', '#9a744a', '#5d7255', '#c8d9b4'),
  silicaMine: palette('#91d1d5', '#b8c9bd', '#568f9a', '#dcf2ec'),
  copperMine: palette('#72b5a1', '#a78355', '#b96f45', '#b7e0d3'),
  alloyFoundry: palette('#df8c62', '#ad6650', '#6e5b52', '#f4c184'),
  sawmill: palette('#d8ae58', '#b4824c', '#725c45', '#c9dfcf'),
  chipPlant: palette('#a9dbe4', '#d4ded8', '#568da5', '#75c8dc'),
  machineryPlant: palette('#aa96cf', '#858594', '#5c596d', '#a9d5d5'),
  furniturePlant: palette('#dda08e', '#c18b68', '#6d8b72', '#f2d7a5'),
  electronicsPlant: palette('#a7a0dc', '#858ba6', '#5c5b82', '#83d4d9'),
  power: palette('#e4aa78', '#b88b6c', '#7a6658', '#f4d68c'),
  recycler: palette('#8fd0ad', '#91b6a0', '#4e826c', '#c8ead6')
};

function points(list) {
  return list.map(p => `${n(p[0])},${n(p[1])}`).join(' ');
}

function poly(list, fill, sw = 3, extra = '') {
  return `<polygon points="${points(list)}" fill="${fill}" stroke-width="${sw}" ${extra}/>`;
}

function ellipse(cx, cy, rx, ry, fill, sw = 3, extra = '') {
  return `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}" stroke-width="${sw}" ${extra}/>`;
}

function circle(cx, cy, r, fill, sw = 3, extra = '') {
  return `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${fill}" stroke-width="${sw}" ${extra}/>`;
}

function line(x1, y1, x2, y2, stroke = INK, sw = 2, extra = '') {
  return `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`;
}

function diamond(cx, y, w, d) {
  return [
    [cx, y - d / 2], [cx + w / 2, y], [cx, y + d / 2], [cx - w / 2, y]
  ];
}

function defs(uid, p, extra = '') {
  return `<defs>
  <linearGradient id="${uid}-top" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.roofLight}"/><stop offset="1" stop-color="${p.roof}"/></linearGradient>
  <linearGradient id="${uid}-left" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.left}"/><stop offset="1" stop-color="${p.leftDark}"/></linearGradient>
  <linearGradient id="${uid}-right" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.right}"/><stop offset="1" stop-color="${p.rightDark}"/></linearGradient>
  <linearGradient id="${uid}-metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.metalLight}"/><stop offset=".52" stop-color="${p.metal}"/><stop offset="1" stop-color="${p.metalDark}"/></linearGradient>
  <linearGradient id="${uid}-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${lighten(p.glass, .45)}"/><stop offset="1" stop-color="${p.glass}"/></linearGradient>
  <linearGradient id="${uid}-fire" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe8a1"/><stop offset=".55" stop-color="#f5a34f"/><stop offset="1" stop-color="#d86143"/></linearGradient>
  <filter id="${uid}-shadow" x="-35%" y="-50%" width="170%" height="210%"><feGaussianBlur stdDeviation="5"/></filter>
  <pattern id="${uid}-grain" width="19" height="19" patternUnits="userSpaceOnUse">
    <path d="M2 5l5-2M11 14l4-1M15 4l2 2M5 16l3 1" fill="none" stroke="${INK}" stroke-width=".8" opacity=".25"/>
    <circle cx="9" cy="9" r=".7" fill="${INK}" stroke="none" opacity=".22"/>
  </pattern>
  ${extra}
</defs>`;
}

function svgDocument(uid, width, height, body, extraDefs = '') {
  const p = PALETTES[uid] || palette('#b8c5b5', '#a79b83', '#61766b');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${NAMES[uid] || uid}">
${defs(uid, p, extraDefs)}
${body}
</svg>
`;
}

function ground(uid, variant = 'factory') {
  const top = 'M47 204 Q50 199 58 195 L151 145 Q160 140 170 145 L265 196 Q276 202 268 208 L169 267 Q160 272 151 267 L51 213 Q43 209 47 204Z';
  const clip = `<clipPath id="${uid}-plot-clip"><path d="${top}"/></clipPath>`;
  // The clip is appended by the caller's defs through this replacement marker.
  ground.extraDefs = clip;
  const grain = `<g clip-path="url(#${uid}-plot-clip)" stroke="none" opacity=".24"><rect x="42" y="140" width="236" height="137" fill="url(#${uid}-grain)"/></g>`;
  return `<ellipse cx="160" cy="253" rx="94" ry="23" fill="#554b3e" opacity=".18" filter="url(#${uid}-shadow)" stroke="none"/>
<g stroke="${INK}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M47 207 L151 263 L151 275 L50 220 Q43 216 47 207Z" fill="#c2b49e"/>
  <path d="M151 263 L270 204 L269 216 L169 274 Q159 280 151 275Z" fill="#a99b86"/>
  <path d="${top}" fill="${variant === 'dark' ? '#d7cebd' : PAPER}"/>
  ${grain}
  <path d="M70 222l19 10M231 222l18-10M143 256l13 7M181 254l15-8" fill="none" stroke="#aa9c86" stroke-width="2.1" opacity=".75"/>
  <path d="M55 211 Q102 235 151 262" fill="none" stroke="#f6efdf" stroke-width="2" opacity=".55"/>
`;
}

function closeGround() { return '</g>'; }

function box(cx, topY, w, d, h, c, sw = 3.1) {
  const L = [cx - w / 2, topY];
  const B = [cx, topY - d / 2];
  const R = [cx + w / 2, topY];
  const F = [cx, topY + d / 2];
  const Lb = [L[0], L[1] + h];
  const Fb = [F[0], F[1] + h];
  const Rb = [R[0], R[1] + h];
  const gradient = Boolean(c.uid);
  const leftFill = gradient ? `url(#${c.uid}-left)` : c.left;
  const rightFill = gradient ? `url(#${c.uid}-right)` : c.right;
  const topFill = gradient ? `url(#${c.uid}-top)` : c.roof;
  const grain = gradient ? poly([B, R, F, L], `url(#${c.uid}-grain)`, 0, 'opacity=".28" stroke="none"') : '';
  return `<g>${poly([L, F, Fb, Lb], leftFill, sw)}
  ${poly([F, R, Rb, Fb], rightFill, sw)}
  ${poly([B, R, F, L], topFill, sw)}
  ${grain}</g>`;
}

function roof(cx, y, w, d, thickness, c) {
  const B = [cx, y - d / 2], R = [cx + w / 2, y], F = [cx, y + d / 2], L = [cx - w / 2, y];
  const Fd = [F[0], F[1] + thickness], Ld = [L[0], L[1] + thickness], Rd = [R[0], R[1] + thickness];
  return `<g>${poly([L, F, Fd, Ld], c.leftDark, 3.1)}
  ${poly([F, R, Rd, Fd], c.rightDark, 3.1)}
  ${poly([B, R, F, L], `url(#${c.uid}-top)`, 3.3)}
  ${poly([B, R, F, L], `url(#${c.uid}-grain)`, 0, 'opacity=".3" stroke="none"')}
  <path d="M${n(cx - w * .34)} ${n(y)} L${n(cx)} ${n(y - d * .33)} L${n(cx + w * .34)} ${n(y)} M${n(cx - w * .34)} ${n(y)} L${n(cx)} ${n(y + d * .33)} L${n(cx + w * .34)} ${n(y)}" fill="none" stroke="${c.roofDark}" stroke-width="2" opacity=".5"/></g>`;
}

let currentHallGeometry = { cx: 158, topY: 154, w: 148, d: 72, h: 46 };

function facePoint(face, u, v) {
  const g = currentHallGeometry;
  const front = [g.cx, g.topY + g.d / 2];
  if (face === 'left') {
    const left = [g.cx - g.w / 2, g.topY];
    return [left[0] + (front[0] - left[0]) * u, left[1] + (front[1] - left[1]) * u + g.h * v];
  }
  const right = [g.cx + g.w / 2, g.topY];
  return [front[0] + (right[0] - front[0]) * u, front[1] + (right[1] - front[1]) * u + g.h * v];
}

function wallPanel(face, u0, u1, v0, v1, fill, sw = 2.3, extra = '') {
  return poly([
    facePoint(face, u0, v0), facePoint(face, u1, v0),
    facePoint(face, u1, v1), facePoint(face, u0, v1)
  ], fill, sw, extra);
}

function windowPanel(face, u0, u1, v0 = .24, v1 = .57) {
  const midU = (u0 + u1) / 2;
  const midV = (v0 + v1) / 2;
  const a = facePoint(face, midU, v0);
  const b = facePoint(face, midU, v1);
  const c = facePoint(face, u0, midV);
  const d = facePoint(face, u1, midV);
  return `${wallPanel(face, u0, u1, v0, v1, `url(#${currentUid}-glass)`, 2.3)}
  ${line(a[0], a[1], b[0], b[1], INK, 1.7)}${line(c[0], c[1], d[0], d[1], INK, 1.7)}
  ${wallPanel(face, u0 + .025, u1 - .025, v0 + .035, v0 + .1, 'none', 1.2, `stroke="${lighten(currentGlass || '#a9d8d2', .55)}" opacity=".8"`)}`;
}

// Set temporarily while a hall is composed; keeps window helpers compact.
let currentUid = '';
let currentGlass = '#a9d8d2';

function hall(c, options = {}) {
  currentUid = c.uid;
  currentGlass = c.glass;
  const w = options.w || 148;
  const d = options.d || 72;
  const cx = options.cx || 158;
  const topY = options.topY || 154;
  const h = options.h || 46;
  currentHallGeometry = { cx, topY, w, d, h };
  let art = box(cx, topY, w, d, h, c);
  art += roof(cx, topY - 6, w + 16, d + 12, 8, c);
  if (options.windows !== false) {
    art += windowPanel('left', .16, .36) + windowPanel('left', .48, .68);
    art += windowPanel('right', .53, .76);
    art += wallPanel('right', .10, .32, .30, .98, darken(c.rightDark, .12), 2.5);
    const knob = facePoint('right', .285, .66);
    art += circle(knob[0], knob[1], 1.8, '#f1d58a', 0);
    art += wallPanel('left', .06, .94, .79, .86, c.accent, 1.7, 'opacity=".8"');
    art += wallPanel('right', .37, .93, .78, .85, c.accent, 1.7, 'opacity=".8"');
  }
  art += `<path d="M${cx - w * .38} ${topY + d * .24 + h * .73}l13 6M${cx + w * .2} ${topY + d * .18 + h * .66}l14-7" fill="none" stroke="${lighten(c.wall, .25)}" stroke-width="2" opacity=".55"/>`;
  return art;
}

function roofVent(x, y, c, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})">${box(0, 0, 32, 18, 11, c, 2.4)}
  ${poly(diamond(0, -3, 21, 10), '#65766f', 2)}
  ${line(-6, -3, 6, 3, '#b9c8bd', 1.7)}${line(-1, -6, 11, 0, '#b9c8bd', 1.7)}</g>`;
}

function pipe(d, color = '#aab5ad', width = 9) {
  return `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${width + 4}" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="${d}" fill="none" stroke="#f1f1e5" stroke-width="2" opacity=".65" stroke-linecap="round"/>`;
}

function beam(x1, y1, x2, y2, width, color) {
  return line(x1, y1, x2, y2, INK, width + 4) + line(x1, y1, x2, y2, color, width) +
    line(x1 - 1, y1 - 1, x2 - 1, y2 - 1, lighten(color, .28), Math.max(1.5, width * .22), 'opacity=".65"');
}

function chimney(x, baseY, h, c, width = 30, smoke = true) {
  const topY = baseY - h - 8;
  let art = box(x, topY, width, 17, h, c, 2.8);
  art += poly(diamond(x, topY - 2, width + 8, 23), darken(c.wall, .1), 2.8);
  art += ellipse(x, topY - 3, width * .29, 5.5, '#555a51', 2);
  art += `<path d="M${x - width / 2 + 3} ${topY + h * .36}l${width - 8} -15M${x - width / 2 + 3} ${topY + h * .55}l${width - 8} -15" fill="none" stroke="${lighten(c.wall, .35)}" stroke-width="4" opacity=".7"/>`;
  if (smoke) {
    art += `<path d="M${x - 3} ${topY - 15} C${x - 17} ${topY - 27} ${x + 12} ${topY - 31} ${x - 2} ${topY - 42} C${x - 9} ${topY - 50} ${x + 3} ${topY - 54} ${x + 8} ${topY - 58}" fill="none" stroke="#a9aaa0" stroke-width="7" opacity=".43" stroke-linecap="round"/>`;
  }
  return art;
}

function cylinder(cx, baseY, rx, ry, h, c, bands = true) {
  const topY = baseY - h;
  let art = `<path d="M${cx - rx} ${topY} L${cx - rx} ${baseY} Q${cx - rx} ${baseY + ry} ${cx} ${baseY + ry} Q${cx + rx} ${baseY + ry} ${cx + rx} ${baseY} L${cx + rx} ${topY}Z" fill="url(#${c.uid}-left)" stroke="${INK}" stroke-width="3"/>
  <path d="M${cx} ${topY} L${cx} ${baseY} Q${cx} ${baseY + ry} ${cx} ${baseY + ry} Q${cx + rx} ${baseY + ry} ${cx + rx} ${baseY} L${cx + rx} ${topY}Z" fill="url(#${c.uid}-right)" stroke="none"/>
  <path d="M${cx - rx + 6} ${topY + 8} L${cx - rx + 6} ${baseY - 5}" fill="none" stroke="${lighten(c.wall, .35)}" stroke-width="4" opacity=".6"/>`;
  if (bands) {
    for (const yy of [topY + h * .3, topY + h * .68]) {
      art += `<path d="M${cx - rx} ${yy} Q${cx} ${yy + ry * 1.5} ${cx + rx} ${yy}" fill="none" stroke="${c.accent}" stroke-width="4"/>`;
      art += `<path d="M${cx - rx} ${yy} Q${cx} ${yy + ry * 1.5} ${cx + rx} ${yy}" fill="none" stroke="${INK}" stroke-width="1.2" opacity=".65"/>`;
    }
  }
  art += ellipse(cx, topY, rx, ry, `url(#${c.uid}-top)`, 3);
  art += ellipse(cx, topY, rx * .68, ry * .62, darken(c.wall, .18), 2.2);
  art += ellipse(cx - rx * .12, topY - 1, rx * .42, ry * .28, lighten(c.wall, .28), 1.4, 'opacity=".75"');
  return art;
}

function gear(cx, cy, radius, fill, teeth = 10) {
  let art = '';
  for (let i = 0; i < teeth; i += 1) {
    const a = i * Math.PI * 2 / teeth;
    const x = cx + Math.cos(a) * (radius + 5);
    const y = cy + Math.sin(a) * (radius + 5) * .55;
    art += `<rect x="${n(x - 4)}" y="${n(y - 4)}" width="8" height="8" rx="1.5" transform="rotate(${i * 360 / teeth} ${n(x)} ${n(y)})" fill="${fill}" stroke="${INK}" stroke-width="2.1"/>`;
  }
  art += ellipse(cx, cy, radius, radius * .57, fill, 3);
  art += ellipse(cx, cy, radius * .42, radius * .245, '#65746e', 2.4);
  art += `<path d="M${cx - radius * .68} ${cy - radius * .14} Q${cx} ${cy - radius * .62} ${cx + radius * .64} ${cy - radius * .18}" fill="none" stroke="#f7f2df" stroke-width="2.4" opacity=".7"/>`;
  return art;
}

function ore(x, y, s, fill = '#807e72', extra = '') {
  return `<path d="M${x - s} ${y} L${x - s * .55} ${y - s * .72} L${x + s * .18} ${y - s} L${x + s * .82} ${y - s * .42} L${x + s} ${y + s * .22} L${x + s * .28} ${y + s * .62} L${x - s * .58} ${y + s * .48}Z" fill="${fill}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" ${extra}/>
  <path d="M${x - s * .42} ${y - s * .34}l${s * .42} -${s * .25}M${x + s * .22} ${y + s * .25}l${s * .35} -${s * .2}" fill="none" stroke="${lighten(fill, .42)}" stroke-width="2" opacity=".65"/>`;
}

function orePile(cx, baseY, colors, count = 8, spread = 42) {
  let art = ellipse(cx, baseY + 4, spread * 1.05, 13, '#625b4e', 0, 'opacity=".18"');
  for (let i = 0; i < count; i += 1) {
    const angle = i * 2.399;
    const radius = i === 0 ? 0 : (i / count) * spread;
    const x = cx + Math.cos(angle) * radius;
    const y = baseY + Math.sin(angle) * radius * .25 - (i < 3 ? 8 : 0);
    const s = 7 + (i % 3) * 2;
    art += ore(x, y, s, colors[i % colors.length]);
  }
  return art;
}

function ingot(x, y, s, fill = '#c88150') {
  return `<g transform="translate(${x} ${y}) scale(${s})">
  ${poly([[-17, 0], [0, -8], [18, 0], [0, 9]], lighten(fill, .3), 2.2)}
  ${poly([[-17, 0], [0, 9], [0, 16], [-17, 7]], darken(fill, .08), 2.2)}
  ${poly([[0, 9], [18, 0], [18, 7], [0, 16]], darken(fill, .22), 2.2)}
  <path d="M-10 0L0-4L10 0" fill="none" stroke="#fff0c7" stroke-width="1.5" opacity=".7"/>
  </g>`;
}

function ingotStack(cx, baseY, fill) {
  return `<g>${ingot(cx - 18, baseY - 5, .85, fill)}${ingot(cx + 15, baseY - 5, .85, fill)}${ingot(cx, baseY - 18, .85, fill)}</g>`;
}

function log(x, y, length = 55, scale = 1, fill = '#a77a4c') {
  return `<g transform="translate(${x} ${y}) rotate(-27) scale(${scale})">
  <path d="M0 -8 L${length} -8 Q${length + 7} 0 ${length} 8 L0 8 Q-7 0 0 -8Z" fill="${fill}" stroke="${INK}" stroke-width="2.5"/>
  <path d="M9 -4 L${length - 8} -4" stroke="${lighten(fill, .32)}" stroke-width="2" opacity=".65"/>
  <ellipse cx="0" cy="0" rx="6" ry="8" fill="#d9b783" stroke="${INK}" stroke-width="2.4"/>
  <ellipse cx="0" cy="0" rx="2.8" ry="4" fill="none" stroke="#9a7048" stroke-width="1.4"/>
  <path d="M0 0l3-2" stroke="#8d633e" stroke-width="1.2"/>
  </g>`;
}

function logStack(cx, baseY) {
  return `<g>${log(cx - 31, baseY, 57, .86)}${log(cx + 4, baseY + 3, 55, .86)}${log(cx - 16, baseY - 12, 55, .86)}${log(cx + 1, baseY - 24, 48, .78)}</g>`;
}

function plankStack(cx, baseY, c) {
  let art = '';
  for (let i = 0; i < 4; i += 1) {
    art += box(cx + (i % 2) * 2, baseY - i * 7, 62, 27, 6, c, 2.2);
    art += `<path d="M${cx - 22} ${baseY + 13 - i * 7}l20 10M${cx + 4} ${baseY + 15 - i * 7}l20-10" fill="none" stroke="#8c673f" stroke-width="1.3" opacity=".65"/>`;
  }
  return art;
}

function crate(cx, baseY, s = 1, fill = '#b58a58') {
  return `<g transform="translate(${cx} ${baseY}) scale(${s}) translate(0 -20)">${box(0, 0, 34, 20, 22, palette(fill, fill, '#72583d'), 2.5)}
  <path d="M-12 3L0 9V28M12 3L0 9M-12 15L0 21L12 15" fill="none" stroke="#76583b" stroke-width="2"/></g>`;
}

function railTrack() {
  return `<g>
  <path d="M119 246 L219 194 M132 255 L232 203" fill="none" stroke="#59625c" stroke-width="4"/>
  <path d="M126 241l13 8M143 232l13 8M160 223l13 8M177 214l13 8M194 205l13 8M211 196l13 8" fill="none" stroke="#806c51" stroke-width="4"/>
  </g>`;
}

function mineCart(cx, baseY, fill = '#777d73', oreFill = '#77766c') {
  const c = palette('#89918a', fill, '#555d57');
  return `<g>${box(cx, baseY - 27, 48, 25, 20, c, 2.7)}
  ${poly(diamond(cx, baseY - 28, 42, 20), '#4f5751', 2.4)}
  ${ore(cx - 9, baseY - 34, 8, oreFill)}${ore(cx + 7, baseY - 36, 9, oreFill)}
  ${circle(cx - 15, baseY - 2, 6, '#4d554f', 2.2)}${circle(cx + 17, baseY - 10, 6, '#4d554f', 2.2)}
  <path d="M${cx + 23} ${baseY - 18}l15-8" stroke="${INK}" stroke-width="3"/></g>`;
}

function headframe(cx, baseY, height, c, wheelY) {
  let art = '';
  art += beam(cx - 39, baseY, cx - 15, wheelY + 22, 8, '#80664a');
  art += beam(cx + 36, baseY - 17, cx + 13, wheelY + 22, 8, '#6f5a43');
  art += beam(cx - 15, baseY + 7, cx - 5, wheelY + 20, 7, '#927452');
  art += beam(cx + 17, baseY - 2, cx + 7, wheelY + 20, 7, '#755e45');
  art += beam(cx - 31, baseY - 36, cx + 24, baseY - 65, 5, '#8c704f');
  art += beam(cx + 28, baseY - 34, cx - 25, baseY - 65, 5, '#725c43');
  art += beam(cx - 20, wheelY + 29, cx + 19, wheelY + 10, 7, '#8b704f');
  art += poly([[cx - 23, wheelY + 20], [cx + 4, wheelY + 6], [cx + 27, wheelY + 18], [cx, wheelY + 32]], c.roofDark, 2.6);
  art += circle(cx + 1, wheelY, 19, '#b8b8aa', 3);
  art += circle(cx + 1, wheelY, 12, '#6f7c75', 2.3);
  art += circle(cx + 1, wheelY, 4, '#d8c7a2', 2);
  for (let i = 0; i < 6; i += 1) {
    const a = i * Math.PI / 3;
    art += line(cx + 1, wheelY, cx + 1 + Math.cos(a) * 12, wheelY + Math.sin(a) * 12, INK, 1.8);
  }
  art += `<path d="M${cx + 18} ${wheelY + 5} C${cx + 35} ${wheelY + 40} ${cx + 20} ${wheelY + 76} ${cx + 31} ${wheelY + 105}" fill="none" stroke="#4f5149" stroke-width="2.3"/>`;
  return art;
}

function sawBlade(cx, cy, radius, fill = '#c2cbc3') {
  let art = '';
  for (let i = 0; i < 14; i += 1) {
    const a = i * Math.PI * 2 / 14;
    const x = cx + Math.cos(a) * (radius + 3);
    const y = cy + Math.sin(a) * (radius + 3) * .72;
    art += `<path d="M${n(x - 4)} ${n(y)}l7-3-1 7Z" fill="${fill}" stroke="${INK}" stroke-width="1.7" transform="rotate(${i * 360 / 14} ${n(x)} ${n(y)})"/>`;
  }
  art += ellipse(cx, cy, radius, radius * .72, `url(#${currentUid}-metal)`, 2.8);
  art += ellipse(cx, cy, radius * .28, radius * .2, '#65736d', 2.2);
  art += `<path d="M${cx - radius * .6} ${cy - radius * .25}Q${cx} ${cy - radius * .7}${cx + radius * .55} ${cy - radius * .22}" fill="none" stroke="#fbf7e8" stroke-width="2.3" opacity=".8"/>`;
  return art;
}

function wafer(cx, cy, rx, ry) {
  const id = `${currentUid}-wafer`;
  return `<defs><clipPath id="${id}"><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/></clipPath></defs>
  ${ellipse(cx, cy, rx, ry, `url(#${currentUid}-glass)`, 3)}
  <g clip-path="url(#${id})" stroke="#438ea5" stroke-width="1.2" opacity=".75">
  ${[-18, -9, 0, 9, 18].map(v => `<path d="M${cx + v - 18} ${cy - ry}l${ry * 1.4} ${ry * 2}M${cx + v + 18} ${cy - ry}l-${ry * 1.4} ${ry * 2}"/>`).join('')}
  </g>
  ${ellipse(cx - rx * .18, cy - ry * .25, rx * .35, ry * .18, '#e8fffb', 0, 'opacity=".7"')}`;
}

function lightning(cx, cy, s = 1, fill = '#f3d467') {
  return `<path d="M${cx + 3 * s} ${cy - 28 * s} L${cx - 15 * s} ${cy + 3 * s} L${cx - 2 * s} ${cy + 3 * s} L${cx - 7 * s} ${cy + 28 * s} L${cx + 17 * s} ${cy - 6 * s} L${cx + 3 * s} ${cy - 6 * s}Z" fill="${fill}" stroke="${INK}" stroke-width="${2.7 * s}" stroke-linejoin="round"/>`;
}

function recycleGlyph(cx, cy, s = 1) {
  return `<g transform="translate(${cx} ${cy}) scale(${s})" fill="none" stroke="#39785e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
  <path d="M-14-10l8-13 9 1M5-22l8 13-6 2M15-3l8 13-8 8M15 18H1M-5 17l-10-12 5-4M-18-2l4-12"/>
  </g>`;
}

function coolingTower(cx, baseY, c) {
  const topY = baseY - 88;
  return `<g>
  <path d="M${cx - 24} ${topY} C${cx - 15} ${topY + 28} ${cx - 18} ${topY + 58} ${cx - 36} ${baseY} Q${cx} ${baseY + 19} ${cx + 36} ${baseY} C${cx + 18} ${topY + 58} ${cx + 15} ${topY + 28} ${cx + 24} ${topY}Z" fill="url(#${currentUid}-left)" stroke="${INK}" stroke-width="3"/>
  <path d="M${cx} ${topY + 4} C${cx + 8} ${topY + 32} ${cx + 8} ${topY + 61} ${cx + 36} ${baseY} Q${cx + 16} ${baseY + 10} ${cx} ${baseY + 9}Z" fill="${c.rightDark}" stroke="none" opacity=".65"/>
  ${ellipse(cx, topY, 25, 10, '#c9c8b9', 3)}
  ${ellipse(cx, topY - 1, 18, 6, '#626b64', 2)}
  <path d="M${cx - 29} ${baseY - 13} Q${cx} ${baseY + 1} ${cx + 29} ${baseY - 13}M${cx - 23} ${baseY - 25} Q${cx} ${baseY - 14} ${cx + 23} ${baseY - 25}" fill="none" stroke="#e7e0d0" stroke-width="3"/>
  <path d="M${cx - 12} ${topY - 17} C${cx - 25} ${topY - 30} ${cx + 11} ${topY - 35} ${cx - 2} ${topY - 48} M${cx + 11} ${topY - 15} C${cx + 1} ${topY - 28} ${cx + 25} ${topY - 31} ${cx + 17} ${topY - 43}" fill="none" stroke="#b6b4a8" stroke-width="7" opacity=".46" stroke-linecap="round"/>
  </g>`;
}

function tableSet(cx, baseY, c) {
  // Table and two chairs, deliberately oversized for miniature readability.
  const wood = '#bd8c57';
  let art = `<g transform="translate(${cx} ${baseY})">
  ${box(0, -35, 52, 28, 7, palette('#d4a469', wood, '#72583e'), 2.4)}
  ${beam(-20, -23, -20, 0, 4, '#856343')}${beam(20, -23, 20, 0, 4, '#725438')}
  <g transform="translate(-37 -7) scale(.72)">${box(0, -31, 27, 18, 6, c, 2.5)}${box(0, -48, 27, 10, 20, c, 2.5)}${beam(-10, -20, -10, 0, 3, '#725438')}${beam(10, -20, 10, 0, 3, '#725438')}</g>
  <g transform="translate(39 -15) scale(.72)">${box(0, -31, 27, 18, 6, c, 2.5)}${box(0, -48, 27, 10, 20, c, 2.5)}${beam(-10, -20, -10, 0, 3, '#725438')}${beam(10, -20, 10, 0, 3, '#725438')}</g>
  </g>`;
  return art;
}

function buildingScene(type) {
  const c = { ...PALETTES[type], uid: type };
  currentUid = type;
  currentGlass = c.glass;
  let art = ground(type);
  let extraDefs = ground.extraDefs;

  if (type === 'ironMine') {
    art += headframe(105, 220, 140, c, 82);
    art += hall(c, { cx: 207, topY: 179, w: 67, d: 36, h: 35 });
    art += `<path d="M177 181l25-13 25 13-25 14Z" fill="#555d55" stroke="${INK}" stroke-width="2.4"/>
    ${orePile(202, 181, ['#777a70', '#969080', '#626b65'], 5, 20)}`;
    art += pipe('M166 190 C148 199 142 211 132 220', '#858f87', 8);
    art += railTrack();
    art += mineCart(181, 232, '#727a72', '#77766b');
    art += orePile(77, 231, ['#858276', '#6f756e', '#a09682'], 6, 23);
  }

  if (type === 'lumberMill') {
    // Open timber shed: rear walls, posts and a broad green roof.
    art += box(155, 159, 139, 66, 36, c);
    art += `<path d="M91 178 L154 210 L154 237 L91 204Z" fill="#5d5141" stroke="${INK}" stroke-width="2.6"/>
    <path d="M103 184 L145 206 L145 226 L103 204Z" fill="#3f463d" stroke="${INK}" stroke-width="2"/>`;
    art += roof(155, 148, 164, 82, 9, c);
    art += beam(88, 166, 88, 213, 7, '#8a653f');
    art += beam(154, 201, 154, 246, 7, '#765638');
    art += beam(224, 165, 224, 211, 7, '#765638');
    art += logStack(213, 231);
    art += logStack(91, 239);
    art += `<g transform="translate(119 218)">${sawBlade(0, 0, 24)}<path d="M-31 16L26-13L35-5L-22 25Z" fill="#9b7449" stroke="${INK}" stroke-width="2.4"/></g>`;
    art += crate(183, 235, .8);
  }

  if (type === 'silicaMine') {
    art += cylinder(102, 211, 28, 13, 86, c);
    art += cylinder(145, 220, 25, 12, 66, c);
    art += pipe('M103 139 C105 122 139 126 143 151', '#a8bbb3', 8);
    art += box(211, 166, 61, 34, 49, c);
    art += roof(211, 158, 70, 43, 7, c);
    art += `<path d="M190 184l21 11v27l-21-11Z" fill="#596f6c" stroke="${INK}" stroke-width="2.3"/>
    <path d="M202 206l18-9 13 7-18 10Z" fill="#ead9aa" stroke="${INK}" stroke-width="2"/>`;
    art += pipe('M170 204 C187 197 183 180 194 176', '#a8bbb3', 8);
    art += `<path d="M159 238 Q174 207 195 218 L220 239 Q192 255 159 238Z" fill="#ead9b0" stroke="${INK}" stroke-width="2.7"/>
    <path d="M174 235l13-9 12 6M184 243l16-10" fill="none" stroke="#fff1c9" stroke-width="2.4"/>`;
    art += orePile(81, 236, ['#e5d8b5', '#cfc39f', '#f4e8c7'], 5, 19);
  }

  if (type === 'copperMine') {
    // Rocky adit and a compact winding headframe, plus fresh copper ingots.
    art += `<path d="M55 218 L66 177 L91 151 L125 145 L151 166 L164 211 L135 237 L84 235Z" fill="#9c896c" stroke="${INK}" stroke-width="3"/>
    <path d="M69 190l20-23 19 5 13-14 21 20M63 211l24-12 19 11 25-14 22 15" fill="none" stroke="#c0ae8e" stroke-width="3"/>
    <path d="M87 219 L87 190 Q88 169 108 168 Q128 170 130 190 L130 219Z" fill="#3f4842" stroke="${INK}" stroke-width="3"/>
    ${beam(83, 219, 83, 188, 7, '#80603e')}${beam(134, 219, 134, 188, 7, '#725538')}${beam(83, 187, 134, 187, 7, '#8b6843')}`;
    art += headframe(111, 188, 105, c, 91);
    art += mineCart(188, 230, '#687d72', '#b97549');
    art += ingotStack(221, 218, '#c67b4d');
    art += orePile(168, 241, ['#b97549', '#719a83', '#9d684b'], 6, 23);
    art += `<path d="M205 164l22-11 19 10-22 12Z" fill="${c.roof}" stroke="${INK}" stroke-width="2.3"/>
    <path d="M205 164v22l19 10v-21Z" fill="${c.leftDark}" stroke="${INK}" stroke-width="2.3"/>
    <path d="M224 175l22-12v21l-22 12Z" fill="${c.rightDark}" stroke="${INK}" stroke-width="2.3"/>`;
  }

  if (type === 'alloyFoundry') {
    art += hall(c, { cx: 166, topY: 163, w: 135, d: 65, h: 43 });
    art += chimney(231, 162, 91, c, 29, true);
    art += cylinder(96, 211, 29, 13, 72, c);
    art += `<path d="M74 190 Q96 202 119 190 L116 215 Q96 228 77 215Z" fill="#765c4e" stroke="${INK}" stroke-width="2.7"/>
    <path d="M83 195 Q96 202 110 195 L108 211 Q96 218 85 211Z" fill="url(#alloyFoundry-fire)" stroke="${INK}" stroke-width="2"/>
    ${ellipse(96, 199, 8, 4, '#ffe6a0', 0)}`;
    art += pipe('M122 166 C143 151 153 165 145 183', '#9ca79f', 10);
    art += pipe('M120 199 C141 202 145 217 161 218', '#9ca79f', 9);
    art += ingotStack(207, 237, '#d18a55');
    art += `<g transform="translate(173 143)">${gear(0, 0, 19, '#b9b8a8', 9)}</g>`;
  }

  if (type === 'sawmill') {
    art += hall(c, { cx: 162, topY: 158, w: 141, d: 69, h: 43 });
    // Three raised skylight strips make the sawtooth roof silhouette readable.
    for (let i = 0; i < 3; i += 1) {
      const x = 101 + i * 31;
      const y = 145 + i * 1.5;
      art += `<path d="M${x} ${y}l24-13 17 9-24 13Z" fill="${lighten(c.glass, .25)}" stroke="${INK}" stroke-width="2.2"/>
      <path d="M${x} ${y}v9l17 9v-9Z" fill="${c.accent}" stroke="${INK}" stroke-width="2"/>`;
    }
    art += `<g transform="translate(218 213)">${sawBlade(0, 0, 28)}</g>
    <path d="M184 232l58-30 12 7-58 31Z" fill="#9a7449" stroke="${INK}" stroke-width="2.5"/>`;
    art += plankStack(102, 225, c);
    art += logStack(218, 243);
  }

  if (type === 'chipPlant') {
    art += hall(c, { cx: 158, topY: 157, w: 154, d: 73, h: 43 });
    art += `<path d="M85 177 L157 214 L157 228 L85 191Z" fill="url(#chipPlant-glass)" stroke="${INK}" stroke-width="2.2"/>
    <path d="M171 211 L232 180 L232 194 L171 225Z" fill="url(#chipPlant-glass)" stroke="${INK}" stroke-width="2.2"/>`;
    for (let i = 0; i < 5; i += 1) {
      const u = .18 + i * .14;
      const p1 = facePoint('left', u, .28);
      const p2 = facePoint('left', u, .67);
      art += line(p1[0], p1[1], p2[0], p2[1], '#527d87', 1.5);
    }
    art += roofVent(126, 140, c, .9);
    art += roofVent(184, 151, c, .75);
    art += pipe('M231 181 C252 172 251 151 231 145', '#b7c6c3', 8);
    art += `<path d="M184 231 L211 217 L237 231 L210 246Z" fill="#9caca6" stroke="${INK}" stroke-width="2.5"/>
    <path d="M184 231v10l26 14v-9Z" fill="#758b85" stroke="${INK}" stroke-width="2.3"/>
    <path d="M210 246l27-15v10l-27 14Z" fill="#617a75" stroke="${INK}" stroke-width="2.3"/>`;
    art += wafer(211, 229, 23, 11);
    art += `<g transform="translate(157 143)">${poly([[-17, 0], [0, -9], [17, 0], [0, 9]], '#6bb7ce', 2.2)}
    <path d="M-23-3l-7-4M-23 4l-7 4M23-3l7-4M23 4l7 4M-7-11v-7M7-11v-7" stroke="${INK}" stroke-width="2.4"/></g>`;
  }

  if (type === 'machineryPlant') {
    art += hall(c, { cx: 158, topY: 157, w: 148, d: 72, h: 47 });
    art += `<g transform="translate(151 143)">${gear(0, 0, 28, '#b9b7c3', 11)}</g>`;
    art += beam(221, 183, 245, 111, 8, '#8c829b');
    art += beam(245, 111, 276, 126, 7, '#776d88');
    art += line(272, 125, 272, 153, INK, 2.2);
    art += `<path d="M267 153q5 10 11 0" fill="none" stroke="${INK}" stroke-width="3"/>`;
    art += `<g transform="translate(103 221)">${box(0, -22, 48, 27, 23, c, 2.6)}${ellipse(0, -22, 15, 8, '#65736e', 2.3)}<circle cx="0" cy="-22" r="4" fill="#d4c487" stroke="${INK}" stroke-width="2"/></g>`;
    art += crate(207, 237, .9, '#9a8b72');
    art += `<g transform="translate(222 226) scale(.7)">${gear(0, 0, 22, '#b6b4bd', 10)}</g>`;
  }

  if (type === 'furniturePlant') {
    art += hall(c, { cx: 158, topY: 156, w: 146, d: 72, h: 45 });
    // Striped awning and a warm display window.
    art += wallPanel('left', .10, .72, .20, .64, '#f2d7a5', 2.4);
    for (let i = 0; i < 4; i += 1) {
      const u0 = .11 + i * .15;
      art += wallPanel('left', u0, u0 + .065, .20, .29, i % 2 ? '#f6ead6' : c.accent, 1.2);
    }
    art += tableSet(202, 239, c);
    art += plankStack(91, 235, c);
    art += `<path d="M131 139l17-9 16 8-17 9Z" fill="#f4dfb4" stroke="${INK}" stroke-width="2"/>
    <path d="M136 139v-13l11-6 10 6v13" fill="none" stroke="${INK}" stroke-width="2.5"/>`;
  }

  if (type === 'electronicsPlant') {
    art += hall(c, { cx: 158, topY: 158, w: 150, d: 73, h: 44 });
    art += `<g clip-path="url(#electronicsPlant-plot-clip)" fill="none" stroke="#776da6" stroke-width="2.2" opacity=".8">
    <path d="M98 151l21-11 17 9 18-10M166 146l19 10 21-11M139 169l18-9 17 9 20-10"/>
    <circle cx="119" cy="140" r="3" fill="#776da6"/><circle cx="204" cy="145" r="3" fill="#776da6"/></g>`;
    art += roofVent(196, 143, c, .72);
    art += `<path d="M221 166 L221 105 M221 116l-17-9M221 126l17-9" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    <circle cx="221" cy="102" r="5" fill="#efcf72" stroke="${INK}" stroke-width="2"/>
    <path d="M207 96q14-15 28 0M201 89q20-22 40 0" fill="none" stroke="#7d78a5" stroke-width="2.3" opacity=".7"/>`;
    // Outdoor display terminal distinguishes this from the chip fab.
    art += `<path d="M91 207l31-16 27 14v29l-27 15-31-16Z" fill="#626777" stroke="${INK}" stroke-width="2.6"/>
    <path d="M98 207l24-12 20 10v20l-20 11-24-12Z" fill="url(#electronicsPlant-glass)" stroke="${INK}" stroke-width="2"/>
    <path d="M106 211l12-6 11 6-12 6ZM106 217l12 6 11-6" fill="none" stroke="#416f7b" stroke-width="1.8"/>
    <path d="M119 234v12M105 247l29-15" stroke="${INK}" stroke-width="4"/>`;
    art += crate(207, 237, .75, '#8d87a0');
  }

  if (type === 'power') {
    art += hall(c, { cx: 174, topY: 169, w: 126, d: 60, h: 40 });
    art += coolingTower(91, 211, c);
    art += chimney(235, 164, 90, c, 30, true);
    art += `<g transform="translate(178 202)">${box(0, -20, 47, 25, 22, c, 2.6)}${lightning(0, -20, .63)}</g>`;
    art += pipe('M124 195 C143 183 151 193 160 201', '#a3ada3', 9);
    art += `<path d="M250 238v-37M250 207l-17-9M250 207l17-9" fill="none" stroke="#6f6250" stroke-width="4" stroke-linecap="round"/>
    <path d="M233 198q9 8 17 0q8 8 17 0" fill="none" stroke="#5d665e" stroke-width="1.8"/>`;
  }

  if (type === 'recycler') {
    art += hall(c, { cx: 178, topY: 163, w: 112, d: 55, h: 38 });
    art += cylinder(98, 220, 31, 14, 58, c);
    art += recycleGlyph(98, 188, .75);
    art += `<path d="M186 207l28-14 27 15-28 15Z" fill="#d7c990" stroke="${INK}" stroke-width="2.5"/>
    <path d="M186 207v27l27 15v-26Z" fill="#9c9b69" stroke="${INK}" stroke-width="2.5"/>
    <path d="M213 223l28-15v26l-28 15Z" fill="#777f5d" stroke="${INK}" stroke-width="2.5"/>
    <path d="M193 208l21-10 18 10-21 11Z" fill="#596b5c" stroke="${INK}" stroke-width="2"/>
    <path d="M195 222l11 6M224 225l10-6" stroke="#e5dfc2" stroke-width="2.2"/>`;
    art += `<path d="M129 210 L184 181 L198 189 L143 219Z" fill="#66756d" stroke="${INK}" stroke-width="2.5"/>
    <path d="M134 204 L188 176" stroke="#c7b98f" stroke-width="4" stroke-dasharray="7 6"/>
    <circle cx="137" cy="218" r="7" fill="#a9b3a7" stroke="${INK}" stroke-width="2.2"/><circle cx="190" cy="190" r="6" fill="#a9b3a7" stroke="${INK}" stroke-width="2.2"/>`;
    art += `<path d="M151 241l13-7 12 7-13 8Z" fill="#83b99a" stroke="${INK}" stroke-width="2"/>
    <path d="M151 241v10l12 7v-9Z" fill="#5c9276" stroke="${INK}" stroke-width="2"/>
    <path d="M163 249l13-8v9l-13 8Z" fill="#477b64" stroke="${INK}" stroke-width="2"/>`;
  }

  art += closeGround();
  // Ground's clip path is specific to each building and must live in defs.
  return svgDocument(type, BUILDING_SIZE, BUILDING_SIZE, art, extraDefs);
}

function treePine(x, y, s, colors) {
  const [dark, mid, light] = colors;
  return `<g transform="translate(${x} ${y}) scale(${s})">
  <ellipse cx="2" cy="3" rx="28" ry="8" fill="#554b3e" opacity=".16" stroke="none"/>
  ${beam(0, 2, 0, -38, 7, '#795c3e')}
  <path d="M0-83 L-27-39 L-13-41 L-34-13 Q0 2 34-13 L13-41 L27-39Z" fill="${mid}" stroke="${INK}" stroke-width="2.5"/>
  <path d="M0-83 L0-7 Q18-7 34-13 L13-41 L27-39Z" fill="${dark}" stroke="none" opacity=".55"/>
  <path d="M0-66l-14 23 12-3M-3-35l-16 19 17-4" fill="none" stroke="${light}" stroke-width="2.5" opacity=".65"/>
  </g>`;
}

function treeLeaf(x, y, s, colors) {
  const [dark, mid, light] = colors;
  return `<g transform="translate(${x} ${y}) scale(${s})">
  <ellipse cx="2" cy="3" rx="29" ry="8" fill="#554b3e" opacity=".16" stroke="none"/>
  ${beam(0, 2, -2, -38, 7, '#7c5d3f')}
  <path d="M-2-77 C-20-88-35-70-29-55 C-47-43-35-20-18-23 C-12-7 12-7 19-22 C38-18 47-42 31-53 C35-72 16-87-2-77Z" fill="${mid}" stroke="${INK}" stroke-width="2.5"/>
  <path d="M2-75 C20-84 35-68 29-54 C45-42 34-22 18-23 C12-9 3-8 0-9 L0-70Z" fill="${dark}" stroke="none" opacity=".5"/>
  <path d="M-20-55q8-12 19-9M-18-34q7-7 14-5" fill="none" stroke="${light}" stroke-width="2.7" opacity=".65"/>
  </g>`;
}

function bush(x, y, s, fill = '#78966a') {
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-20 0 C-28-12-15-22-6-16 C-2-28 15-25 17-14 C29-16 32-2 22 4 Q0 12-20 0Z" fill="${fill}" stroke="${INK}" stroke-width="2.2"/>
  <path d="M-12-7q5-6 11-4" fill="none" stroke="#b8c99a" stroke-width="2"/></g>`;
}

function terrainRock(x, y, s, fill = '#9b9784') {
  return ore(x, y, s, fill);
}

function terrainBase(uid, variant) {
  const wilderness = variant === 'wilderness';
  const cleared = variant === 'cleared';
  const top = 'M24 103 Q27 96 37 92 L116 51 Q128 45 140 51 L224 95 Q237 102 226 109 L139 158 Q128 164 117 158 L31 113 Q19 109 24 103Z';
  const fill = cleared ? '#e7dece' : wilderness ? '#c9c8b4' : variant === 'forest-b' ? '#cbd7b5' : '#d7dfbd';
  return `<defs><clipPath id="${uid}-terrain-clip"><path d="${top}"/></clipPath></defs>
  <ellipse cx="128" cy="146" rx="96" ry="22" fill="#554b3e" opacity=".15" filter="url(#${uid}-shadow)" stroke="none"/>
  <g stroke="${INK}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
  <path d="M25 106 L118 155 L118 166 L29 119 Q20 114 25 106Z" fill="${wilderness ? '#999984' : '#a9ad8c'}"/>
  <path d="M118 155 L228 103 L227 114 L138 165 Q128 171 118 166Z" fill="${wilderness ? '#858775' : '#8f9878'}"/>
  <path d="${top}" fill="${fill}"/>
  <g clip-path="url(#${uid}-terrain-clip)" stroke="none" opacity=".23"><rect x="19" y="45" width="220" height="122" fill="url(#${uid}-grain)"/></g>
  <path d="M48 105l26-14M174 143l27-15M142 66l20 10" fill="none" stroke="${wilderness ? '#a6a48e' : '#b4c194'}" stroke-width="2.2"/>`;
}

function terrainScene(type) {
  // Terrain uses its own compact document; palette only supplies grain.
  const colors = type === 'wilderness'
    ? ['#4f6255', '#687665', '#92a084']
    : ['#4e7255', '#6f9564', '#a6bd83'];
  let art = terrainBase(type, type);
  if (type === 'forest-a') {
    art += treePine(66, 111, .68, colors);
    art += treeLeaf(111, 91, .67, colors);
    art += treePine(164, 94, .7, colors);
    art += treeLeaf(196, 119, .72, colors);
    art += treePine(126, 139, .57, colors);
    art += bush(85, 133, .62);
    art += terrainRock(166, 139, 8, '#a49d87');
    art += bush(207, 140, .45, '#8ca477');
  } else if (type === 'forest-b') {
    art += treeLeaf(61, 111, .76, colors);
    art += treePine(91, 91, .77, colors);
    art += treeLeaf(133, 81, .73, colors);
    art += treePine(177, 91, .8, colors);
    art += treeLeaf(207, 115, .72, colors);
    art += treePine(111, 132, .68, colors);
    art += treeLeaf(161, 137, .61, colors);
    art += bush(77, 139, .68);
    art += terrainRock(190, 143, 9, '#969580');
    art += terrainRock(51, 128, 6, '#aaa18b');
  } else if (type === 'wilderness') {
    const dry = ['#596157', '#737a65', '#a2a184'];
    art += treePine(65, 111, .66, dry);
    art += treePine(108, 94, .74, dry);
    art += treeLeaf(151, 91, .58, ['#686e5c', '#858873', '#aaa58a']);
    art += treePine(194, 116, .75, dry);
    art += treePine(130, 139, .55, dry);
    art += terrainRock(83, 137, 10, '#96917e');
    art += terrainRock(175, 139, 12, '#898976');
    art += `<path d="M48 123l-4-10M52 121l2-12M205 134l-3-10M210 132l4-11M145 151l-2-9" fill="none" stroke="#8f9275" stroke-width="2"/>`;
  } else {
    art += `<path d="M58 107 L128 70 L203 108 L129 149Z" fill="#eee5d5" stroke="none" opacity=".32"/>
    <path d="M83 125l17 9M170 128l18-10M120 91l14-7" fill="none" stroke="#c0b29c" stroke-width="2.2"/>`;
    art += `<g transform="translate(91 125) scale(.7)">${beam(0, 0, 0, -12, 5, '#8c6b47')}<ellipse cx="0" cy="-13" rx="9" ry="4" fill="#d2b17d" stroke="${INK}" stroke-width="2"/></g>`;
    art += `<g transform="translate(172 119) scale(.6)">${beam(0, 0, 0, -12, 5, '#8c6b47')}<ellipse cx="0" cy="-13" rx="9" ry="4" fill="#d2b17d" stroke="${INK}" stroke-width="2"/></g>`;
    art += terrainRock(143, 137, 6, '#aaa08c');
  }
  art += '</g>';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="180" viewBox="0 0 256 180" role="img" aria-label="${NAMES[type]}">
${defs(type, palette('#b8c5a0', '#a79b83', '#61766b'))}
${art}
</svg>
`;
}

function iconBackdrop(uid, content) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" role="img" aria-label="${NAMES[uid]}">
<defs>
  <linearGradient id="${uid}-top" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff8e9"/><stop offset="1" stop-color="#d9ceb8"/></linearGradient>
  <linearGradient id="${uid}-metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f2f0e4"/><stop offset=".55" stop-color="#b5beb6"/><stop offset="1" stop-color="#778780"/></linearGradient>
  <linearGradient id="${uid}-copper" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f2bd83"/><stop offset=".55" stop-color="#c87b4d"/><stop offset="1" stop-color="#925538"/></linearGradient>
  <linearGradient id="${uid}-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9f6f2"/><stop offset="1" stop-color="#72c5d3"/></linearGradient>
</defs>
<ellipse cx="32" cy="54" rx="21" ry="5.5" fill="#554b3e" opacity=".17"/>
<g stroke="${INK}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
${content}
</g>
</svg>
`;
}

function resourceScene(type) {
  currentUid = type;
  let art = '';
  if (type === 'iron') {
    art += ore(23, 40, 12, '#777d75');
    art += ore(40, 42, 13, '#8b8c80');
    art += ore(33, 29, 11, '#656f69');
    art += `<path d="M18 36l7-5M36 37l8-6M30 25l5-3" stroke="#c6c6b8" stroke-width="2"/>`;
  } else if (type === 'wood') {
    art += log(16, 43, 31, .72, '#9d7247');
    art += log(28, 46, 29, .68, '#ae8150');
    art += log(22, 31, 30, .68, '#bb8c56');
  } else if (type === 'silica') {
    art += `<path d="M12 47 Q20 25 32 20 Q45 27 53 47 Q33 57 12 47Z" fill="#e6d5a9" stroke="${INK}" stroke-width="2.3"/>
    <path d="M20 43q12-13 25-1M25 49l12-5" fill="none" stroke="#fff2ca" stroke-width="2.2"/>
    <path d="M39 23 L45 10 L51 23 L45 30Z" fill="#b9e1df" stroke="${INK}" stroke-width="2"/>
    <path d="M20 28 L24 18 L29 28 L24 34Z" fill="#d7efea" stroke="${INK}" stroke-width="1.9"/>`;
  } else if (type === 'copper') {
    art += ore(22, 41, 12, '#b97549');
    art += ore(40, 41, 12, '#c48150');
    art += ore(32, 29, 10, '#9c684c');
    art += `<path d="M17 36l6-4M36 35l7-5M29 25l5-3" stroke="#f0bb83" stroke-width="2"/>
    <circle cx="45" cy="46" r="3" fill="#70a58b" stroke="none"/><circle cx="19" cy="45" r="2.4" fill="#70a58b" stroke="none"/>`;
  } else if (type === 'alloy') {
    art += `<g transform="translate(32 35)">${ingot(-12, 5, .78, '#c88150')}${ingot(12, 5, .78, '#d18a55')}${ingot(0, -8, .78, '#bd754b')}</g>`;
  } else if (type === 'planks') {
    art += `<g transform="translate(32 34)">${box(0, 9, 38, 17, 5, palette('#d7ad6b', '#b7864e', '#72583e'), 2)}
    ${box(-2, 1, 38, 17, 5, palette('#e0b775', '#c19155', '#72583e'), 2)}
    ${box(1, -7, 38, 17, 5, palette('#e7c181', '#c99a5d', '#72583e'), 2)}
    <path d="M-12-4l11 6M6-3l10-5M-13 5l11 6" fill="none" stroke="#9b713f" stroke-width="1.4"/></g>`;
  } else if (type === 'chips') {
    art += `<g transform="translate(32 32)">
    <rect x="-15" y="-15" width="30" height="30" rx="4" fill="url(#chips-glass)" stroke="${INK}" stroke-width="2.4"/>
    <rect x="-8" y="-8" width="16" height="16" rx="2" fill="#4c879b" stroke="${INK}" stroke-width="1.8"/>
    ${[-10, -3, 4].map(v => `<path d="M${v}-15v-6M${v}15v6M-15${v}h-6M15${v}h6" stroke="${INK}" stroke-width="2.4"/>`).join('')}
    <path d="M-4-3h8v7h-8Z" fill="#a9e0df" stroke="none"/></g>`;
  } else if (type === 'machinery') {
    currentUid = 'machinery';
    // Reuse the large building gear geometry at icon scale.
    art += `<g transform="translate(32 32) scale(.64)">${gear(0, 0, 25, '#a9afa9', 10)}</g>`;
  } else if (type === 'furniture') {
    art += `<g>
    <path d="M17 34V19Q17 11 25 11H39Q47 11 47 19V34L41 31V21Q41 17 37 17H27Q23 17 23 21V31Z" fill="#c88f69" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M24 20Q32 15 40 20V29L32 34L24 29Z" fill="#e2ad80" stroke="${INK}" stroke-width="1.7"/>
    ${beam(20, 42, 20, 52, 3.2, '#82603e')}${beam(44, 42, 44, 52, 3.2, '#725438')}${beam(32, 47, 32, 55, 3.2, '#725438')}
    ${poly([[15, 34], [32, 25], [49, 34], [32, 43]], '#e0ae73', 2.2)}
    ${poly([[15, 34], [32, 43], [32, 49], [15, 40]], '#a87549', 2.2)}
    ${poly([[32, 43], [49, 34], [49, 40], [32, 49]], '#93643f', 2.2)}
    <path d="M11 30L18 26L23 29L16 34V43L11 40Z" fill="#c88f69" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M41 29L46 26L53 30V40L48 43V34Z" fill="#b87d5d" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    </g>`;
  } else if (type === 'electronics') {
    art += `<g transform="translate(32 33)">
    <rect x="-21" y="-18" width="42" height="31" rx="4" fill="#777f91" stroke="${INK}" stroke-width="2.4"/>
    <rect x="-15" y="-12" width="30" height="19" rx="2" fill="url(#electronics-glass)" stroke="${INK}" stroke-width="1.8"/>
    <path d="M-9-2l6-4 6 4 7-5M0 13v7M-11 21h22" fill="none" stroke="${INK}" stroke-width="2.4"/>
    <circle cx="16" cy="-15" r="1.5" fill="#efcf72" stroke="none"/></g>`;
  }
  return iconBackdrop(type, art);
}

const files = {};
const paletteReport = {};
for (const type of BUILDING_IDS) {
  const c = PALETTES[type];
  paletteReport[type] = { roof: c.roof, wall: c.wall, accent: c.accent, glass: c.glass };
  const svg = buildingScene(type);
  fs.writeFileSync(path.join(outDir, `${type}.svg`), svg);
  files[`${type}.svg`] = {
    width: BUILDING_SIZE, height: BUILDING_SIZE, viewBox: `0 0 ${BUILDING_SIZE} ${BUILDING_SIZE}`,
    anchor: BUILDING_ANCHOR, groundCenter: [160, 211], palette: paletteReport[type]
  };
}
for (const type of TERRAIN_IDS) {
  const svg = terrainScene(type);
  fs.writeFileSync(path.join(outDir, `${type}.svg`), svg);
  files[`${type}.svg`] = {
    width: TERRAIN_SIZE[0], height: TERRAIN_SIZE[1], viewBox: `0 0 ${TERRAIN_SIZE[0]} ${TERRAIN_SIZE[1]}`,
    anchor: TERRAIN_ANCHOR
  };
}
for (const type of RESOURCE_IDS) {
  const svg = resourceScene(type);
  fs.writeFileSync(path.join(resourceDir, `${type}.svg`), svg);
  files[`resources/${type}.svg`] = {
    width: ICON_SIZE, height: ICON_SIZE, viewBox: `0 0 ${ICON_SIZE} ${ICON_SIZE}`, anchor: ICON_ANCHOR
  };
}

const manifest = {
  schema: 'mini-factory.industrial-assets/v1',
  generator: 'node assets/source/generate-industrial.cjs',
  style: 'fixed dimetric 2.5D, warm ink, paper grain, hand-cut ground plots; transparent SVG background',
  placement: {
    scale: 'displayWidth / source width; screen position = target - anchor * scale',
    building: { sourceWidth: 320, anchor: BUILDING_ANCHOR, recommendedDisplayWidth: [104, 132] },
    terrain: { sourceWidth: 256, anchor: TERRAIN_ANCHOR },
    resources: { sourceWidth: 64, anchor: ICON_ANCHOR, recommendedDisplayWidth: [24, 32] }
  },
  buildings: Object.fromEntries(BUILDING_IDS.map(id => [id, {
    path: `assets/industrial/${id}.svg`, ...files[`${id}.svg`]
  }])),
  terrain: Object.fromEntries(TERRAIN_IDS.map(id => [id, {
    path: `assets/industrial/${id}.svg`, ...files[`${id}.svg`]
  }])),
  resources: Object.fromEntries(RESOURCE_IDS.map(id => [id, {
    path: `assets/industrial/resources/${id}.svg`, ...files[`resources/${id}.svg`]
  }]))
};
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

// Contact sheet for art review. It references the delivered SVGs and is not loaded by the game.
const cellW = 300;
const cellH = 292;
let overview = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1320" viewBox="0 0 1200 1320">
<rect width="1200" height="1320" fill="#f4efe4"/>
<g font-family="sans-serif" fill="#49443c">`;
BUILDING_IDS.forEach((id, i) => {
  const col = i % 4;
  const row = Math.floor(i / 4);
  const x = col * cellW;
  const y = row * cellH;
  overview += `<rect x="${x + 5}" y="${y + 5}" width="${cellW - 10}" height="${cellH - 10}" rx="18" fill="#fffaf0" stroke="#d6c9b4"/>
  <image href="${id}.svg" x="${x - 10}" y="${y - 12}" width="320" height="320"/>
  <text x="${x + 150}" y="${y + 283}" text-anchor="middle" font-size="16">${id} · ${NAMES[id]}</text>`;
});
const ty = 900;
TERRAIN_IDS.forEach((id, i) => {
  const x = i * 295;
  overview += `<image href="${id}.svg" x="${x + 12}" y="${ty + 12}" width="256" height="180"/>
  <text x="${x + 140}" y="${ty + 207}" text-anchor="middle" font-size="15">${id}</text>`;
});
const iy = 1120;
RESOURCE_IDS.forEach((id, i) => {
  const x = i * 120;
  overview += `<rect x="${x + 8}" y="${iy}" width="104" height="140" rx="15" fill="#fffaf0" stroke="#d6c9b4"/>
  <image href="resources/${id}.svg" x="${x + 28}" y="${iy + 12}" width="64" height="64"/>
  <text x="${x + 60}" y="${iy + 101}" text-anchor="middle" font-size="14">${id}</text>
  <text x="${x + 60}" y="${iy + 123}" text-anchor="middle" font-size="12" fill="#776e61">${NAMES[id]}</text>`;
});
overview += '</g></svg>';
fs.writeFileSync(path.join(outDir, 'overview.svg'), overview);

console.log(`Generated ${BUILDING_IDS.length} buildings, ${TERRAIN_IDS.length} terrain pieces, ${RESOURCE_IDS.length} resource icons, manifest and overview.`);
console.log(`Output: ${path.relative(process.cwd(), outDir)}`);
