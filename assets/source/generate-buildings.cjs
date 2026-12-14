'use strict';

// Editable procedural drawing source for the five Krita-exported factory PNGs.
// Run: node assets/source/generate-buildings.cjs
const fs = require('node:fs');
const path = require('node:path');

const out = __dirname;
const ink = '#49443c';
const sw = 3.4;

function defs(uid, light, mid, dark) {
  return `<defs>
  <linearGradient id="${uid}-roof" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${mid}"/></linearGradient>
  <linearGradient id="${uid}-left" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
  <linearGradient id="${uid}-right" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
  <linearGradient id="${uid}-metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e5e4d9"/><stop offset=".55" stop-color="#aeb8b2"/><stop offset="1" stop-color="#7e8d88"/></linearGradient>
  <filter id="${uid}-shadow" x="-30%" y="-40%" width="160%" height="190%"><feGaussianBlur stdDeviation="5"/></filter>
</defs>`;
}

function common(uid, colors, content) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320">
${defs(uid, colors[0], colors[1], colors[2])}
<ellipse cx="161" cy="263" rx="96" ry="25" fill="#554b3e" opacity=".17" filter="url(#${uid}-shadow)"/>
<g stroke="${ink}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">
  <!-- hand-cut concrete plot -->
  <path d="M55 213 Q57 207 65 204 L151 158 Q160 153 170 158 L262 207 Q268 211 262 216 L171 267 Q161 272 151 266 L58 219 Q52 216 55 213Z" fill="#d8d1c0"/>
  <path d="M66 211 L160 163 L252 211 L161 259Z" fill="#eee8db" stroke-width="2.2" stroke-dasharray="6 5"/>
  <path d="M75 222 l20 10 M229 224 l18-10 M146 254 l14 7" fill="none" stroke="#b4a893" stroke-width="2"/>
  ${content}
</g>
</svg>`;
}

function mainHall(uid, colors, options = {}) {
  const x = options.x || 0;
  const y = options.y || 0;
  return `<g transform="translate(${x} ${y})">
  <!-- left wall -->
  <path d="M77 157 L157 199 L157 244 L78 203 Q74 200 75 194 L77 157Z" fill="url(#${uid}-left)"/>
  <!-- right wall -->
  <path d="M157 199 L241 155 L242 201 L163 244 Q158 247 157 244Z" fill="url(#${uid}-right)"/>
  <!-- roof -->
  <path d="M73 155 L157 111 Q161 109 166 112 L245 154 Q250 157 244 160 L161 204 Q157 207 152 203 L75 162 Q69 158 73 155Z" fill="url(#${uid}-roof)"/>
  <path d="M83 157 L160 117 L234 156 L158 196Z" fill="none" stroke="${colors[3]}" stroke-width="2.2" opacity=".65"/>
  <path d="M89 176 l25 13 v20 l-25-13Z" fill="#596d68" stroke-width="2.4"/>
  <path d="M93 181 l17 9 M93 187 l17 9" fill="none" stroke="#b8d6cb" stroke-width="2"/>
  <path d="M177 202 l20-10 v27 l-20 10Z" fill="#5b655f" stroke-width="2.4"/>
  <path d="M207 187 l22-11 v18 l-22 11Z" fill="#f2d98b" stroke-width="2.3"/>
  <path d="M211 190 l14-7 M211 196 l14-7" fill="none" stroke="#8c7651" stroke-width="1.8"/>
  <path d="M82 202 l16 8 M135 230 l13 7 M172 235 l17-9" fill="none" stroke="${colors[3]}" stroke-width="2" opacity=".7"/>
  <circle cx="146" cy="218" r="2.3" fill="${ink}" stroke="none"/><circle cx="88" cy="190" r="2" fill="${ink}" stroke="none"/>
</g>`;
}

function pipe(d, color = '#aab5ad', width = 10) {
  return `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${width + 4}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#eef0e5" stroke-width="2" opacity=".65" stroke-linecap="round"/>`;
}

function chimney(x, y, scale = 1, smoke = true) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
  <path d="M0 0 L22-11 L23-65 L1-54Z" fill="#b9b4a7"/>
  <path d="M22-11 L36-19 L36-72 L23-65Z" fill="#8d938c"/>
  <path d="M-3-55 L22-68 L40-59 L15-46Z" fill="#d5d2c5"/>
  <ellipse cx="18" cy="-58" rx="12" ry="5" transform="rotate(26 18 -58)" fill="#555850" stroke-width="2.5"/>
  <path d="M5-35 l14-7 M5-24 l14-7" stroke="#e1d9c8" stroke-width="3"/>
  ${smoke ? `<path d="M16-76 C4-88 26-91 15-103 C8-112 21-116 27-121" fill="none" stroke="#a9aaa0" stroke-width="7" opacity=".55"/>` : ''}
</g>`;
}

function gear(cx, cy, radius, fill) {
  let teeth = '';
  for (let i = 0; i < 10; i += 1) {
    const a = i * Math.PI * 2 / 10;
    const x = cx + Math.cos(a) * (radius + 6);
    const y = cy + Math.sin(a) * (radius + 6) * .55;
    teeth += `<rect x="${x - 4}" y="${y - 4}" width="8" height="8" rx="1.5" transform="rotate(${i * 36} ${x} ${y})" fill="${fill}" stroke-width="2.2"/>`;
  }
  return `<g>${teeth}<ellipse cx="${cx}" cy="${cy}" rx="${radius}" ry="${radius * .57}" fill="${fill}" stroke-width="3"/><ellipse cx="${cx}" cy="${cy}" rx="${radius * .43}" ry="${radius * .24}" fill="#65746e" stroke-width="2.5"/><path d="M${cx - radius * .7} ${cy - radius * .15} Q${cx} ${cy - radius * .65} ${cx + radius * .65} ${cy - radius * .18}" fill="none" stroke="#f4f1df" stroke-width="2.5" opacity=".7"/></g>`;
}

function miner() {
  const colors = ['#f5d879', '#d6a94e', '#a87935', '#fff0ad'];
  const art = mainHall('miner', colors) + `
  ${chimney(205, 142, .72)}
  <!-- raised ore hopper and conveyor -->
  <path d="M61 142 L105 121 L133 137 L88 160Z" fill="#e9bd57"/>
  <path d="M61 142 L88 160 L88 190 L63 176Z" fill="#bd8c3d"/>
  <path d="M88 160 L133 137 L132 165 L88 190Z" fill="#d5a347"/>
  <path d="M70 143 L104 127 L123 138 L88 155Z" fill="#5d5a4d" stroke-width="2.5"/>
  <path d="M76 139 l8-10 10 5 7-8 11 10-20 10Z" fill="#8c8170" stroke-width="2"/>
  ${pipe('M104 184 C91 196 77 201 62 195', '#8d968c', 8)}
  <path d="M115 199 L194 158 L211 167 L130 210Z" fill="#6d746b"/>
  <path d="M119 192 L197 151 L211 158 L132 201Z" fill="#4e5751"/>
  <path d="M128 190 l9 5 M143 182 l9 5 M158 174 l9 5 M173 166 l9 5 M188 158 l9 5" stroke="#d7c69e" stroke-width="3"/>
  <circle cx="124" cy="203" r="8" fill="#c6b58e"/><circle cx="202" cy="162" r="7" fill="#c6b58e"/>
  <path d="M218 207 l17-9 15 8-17 10Z" fill="#a78351"/><path d="M218 207 v13 l15 8 v-12Z" fill="#806442"/><path d="M233 216 l17-10 v12 l-17 10Z" fill="#967449"/>
  <path d="M48 226 l10-5 9 5-10 6Z" fill="#9a8d77" stroke-width="2"/>`;
  return common('miner', colors, art);
}

function processor() {
  const colors = ['#a8d6e8', '#6ca9c5', '#477d9c', '#e0f3f6'];
  const art = mainHall('processor', colors) + `
  ${pipe('M222 181 C249 174 251 146 226 139', '#b6c2bd', 9)}
  <g>
    <path d="M110 139 L151 117 L190 138 L149 160Z" fill="#8ebbc9"/>
    <path d="M110 139 v22 l39 21 v-22Z" fill="#5b91ad"/>
    <path d="M149 160 l41-22 v21 l-41 23Z" fill="#477f9c"/>
    ${gear(150, 137, 25, '#d7d9cb')}
  </g>
  <!-- tall processing tank -->
  <path d="M195 122 L216 111 L235 121 L214 133Z" fill="#d5ded7"/>
  <path d="M195 122 v39 q1 7 19 10 l1-38Z" fill="#9caea8"/>
  <path d="M214 133 l21-12 v38 q-2 7-20 12Z" fill="#738b87"/>
  <ellipse cx="215" cy="122" rx="20" ry="10" transform="rotate(27 215 122)" fill="#c8d4cc"/>
  <path d="M201 137 l10 5 M201 146 l10 5" stroke="#e4eee7" stroke-width="3"/>
  ${pipe('M187 151 C177 164 184 176 199 178', '#879991', 8)}
  <path d="M91 202 l19 10 v14 l-19-10Z" fill="#d6c277" stroke-width="2.4"/>
  <circle cx="104" cy="211" r="4" fill="#58665f" stroke-width="2"/>
  <path d="M172 213 l13-7 M172 220 l13-7" stroke="#c8e4e8" stroke-width="2.5"/>`;
  return common('processor', colors, art);
}

function assembler() {
  const colors = ['#d2c0ec', '#a18ac8', '#76619e', '#f0e4fa'];
  const art = mainHall('assembler', colors) + `
  <!-- roof assembly line -->
  <path d="M102 145 L159 115 L211 143 L154 174Z" fill="#8875af"/>
  <path d="M111 145 L159 120 L201 143 L153 168Z" fill="#d8d4c9" stroke-width="2.5"/>
  <path d="M121 146 l31-16 M137 155 l31-16 M153 163 l31-16" stroke="#8d9188" stroke-width="5"/>
  <g transform="translate(160 132)">
    <path d="M0 24 L4 2 L18-5 L23 2 L12 10 L10 29Z" fill="#e1b85e"/>
    <circle cx="10" cy="4" r="8" fill="#f0cd76"/>
    <path d="M17 0 L34-13 L42-7 L26 8Z" fill="#d8a94d"/>
    <path d="M37-10 l10-4 4 7-10 6 M45-6 l5 12" fill="none" stroke="#4e5149" stroke-width="4"/>
  </g>
  <path d="M119 143 l14-7 13 7-14 8Z" fill="#c6a6df" stroke-width="2"/><path d="M119 143 v12 l13 7 v-12Z" fill="#9678b1" stroke-width="2"/><path d="M132 150 l14-8 v12 l-14 8Z" fill="#7d659b" stroke-width="2"/>
  <path d="M178 151 l12-6 11 6-12 7Z" fill="#e0c178" stroke-width="2"/><path d="M178 151 v10 l11 6 v-10Z" fill="#b29355" stroke-width="2"/><path d="M189 157 l12-7 v10 l-12 7Z" fill="#947948" stroke-width="2"/>
  ${pipe('M224 174 C246 170 247 194 226 199', '#a5aca4', 8)}
  <path d="M181 207 l20-10 v16 l-20 10Z" fill="#d6c6e8" stroke-width="2.3"/>
  <path d="M185 207 l12-6 M185 213 l12-6" stroke="#766889" stroke-width="2"/>
  <path d="M92 193 l20 10 v14 l-20-10Z" fill="#5e5c66" stroke-width="2.3"/>
  <circle cx="102" cy="205" r="5" fill="#8fd0b1" stroke-width="2"/>`;
  return common('assembler', colors, art);
}

function power() {
  const colors = ['#f2bd91', '#d98962', '#a85f49', '#ffe0b5'];
  const art = mainHall('power', colors, { x: 22, y: 20 }) + `
  ${chimney(218, 151, .86)}
  <!-- cooling tower -->
  <path d="M70 111 C76 139 72 166 58 188 Q86 207 119 190 C105 164 103 138 109 113Z" fill="#c7c5b6"/>
  <path d="M70 111 Q88 122 109 113 L108 128 Q88 137 72 126Z" fill="#969e96"/>
  <ellipse cx="90" cy="111" rx="21" ry="10" transform="rotate(8 90 111)" fill="#626b64"/>
  <path d="M66 177 Q89 190 113 178 M63 187 Q88 201 117 188" fill="none" stroke="#e4dfcf" stroke-width="3"/>
  <path d="M82 94 C67 82 88 75 77 62 M99 94 C88 80 111 76 102 62" fill="none" stroke="#b6b4a8" stroke-width="7" opacity=".55"/>
  <!-- generator and lightning sign -->
  <path d="M158 186 l31-16 26 14-31 17Z" fill="#b8b8a8"/>
  <path d="M158 186 v22 l26 14 v-21Z" fill="#858f86"/>
  <path d="M184 201 l31-17 v21 l-31 17Z" fill="#68776f"/>
  <path d="M177 183 l14-29 8 15 13-6-17 34-5-17Z" fill="#f4d45f" stroke-width="2.6"/>
  ${pipe('M122 180 C139 170 145 174 158 185', '#9da79e', 9)}
  <path d="M208 215 l18-9 v13 l-18 9Z" fill="#59645e" stroke-width="2.2"/>
  <path d="M91 218 l16 8" stroke="#f0d49a" stroke-width="4"/>`;
  return common('power', colors, art);
}

function recycler() {
  const colors = ['#a8dfc2', '#70b99a', '#47876f', '#e0f5df'];
  const art = mainHall('recycler', colors, { x: 8, y: 10 }) + `
  <!-- round treatment tank -->
  <path d="M100 127 Q101 116 116 111 L143 111 Q158 117 158 128 L157 177 Q154 190 129 192 Q104 189 101 177Z" fill="#9ccfb4"/>
  <ellipse cx="129" cy="127" rx="29" ry="14" fill="#d8ead8"/>
  <ellipse cx="129" cy="126" rx="19" ry="8" fill="#6cae91" stroke-width="2.5"/>
  <path d="M107 143 Q129 154 152 143 M106 163 Q129 174 153 163" fill="none" stroke="#e3f0dd" stroke-width="3"/>
  <path d="M124 151 C113 143 116 135 124 132 C127 139 135 141 134 149 C132 155 128 157 124 151Z" fill="#eaf1d7" stroke-width="2.2"/>
  ${pipe('M157 158 C177 151 184 163 177 177', '#91a398', 8)}
  ${pipe('M101 164 C83 158 74 169 79 183', '#91a398', 8)}
  <!-- sorting bins -->
  <path d="M190 177 l25-13 22 12-25 14Z" fill="#d8c887"/>
  <path d="M190 177 v25 l22 12 v-24Z" fill="#a69a63"/>
  <path d="M212 190 l25-14 v24 l-25 14Z" fill="#807e58"/>
  <path d="M196 177 l18-9 15 8-18 10Z" fill="#5e6a5b" stroke-width="2"/>
  <path d="M197 202 l9 5 M221 202 l10-6" stroke="#d9d5b9" stroke-width="2.5"/>
  <path d="M175 218 c-10-13 4-20 11-10 C190 196 202 204 195 216 C190 225 181 226 175 218Z" fill="#78bd91" stroke-width="2.3"/>`;
  return common('recycler', colors, art);
}

const buildings = { miner, processor, assembler, power, recycler };
for (const [name, draw] of Object.entries(buildings)) {
  fs.writeFileSync(path.join(out, name + '.svg'), draw());
}
console.log('Generated 5 editable SVG building sources.');
