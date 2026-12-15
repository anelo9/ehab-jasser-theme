// Small drawings of each fragrance note, used for the note buttons on the product stage.
// Hand-drawn SVG illustrations for each fragrance note (viewBox 0 0 100 100).
const f = (n: number) => +n.toFixed(2);
const wrap = (defs: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>${defs}</defs>${body}</svg>`;
const rg = (id: string, a: string, b: string, cx = 0.4, cy = 0.35) =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="0.75"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`;
const lg = (id: string, a: string, b: string, x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
const rot = (cx: number, cy: number, r: number, a: number) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];

function citrus(rind: string, rindHi: string, pulp: string, pulpHi: string) {
  const segs: string[] = [];
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2 + 0.06, a1 = ((i + 1) / n) * Math.PI * 2 - 0.06;
    const [x0, y0] = rot(50, 50, 36, a0), [x1, y1] = rot(50, 50, 36, a1);
    const [i0x, i0y] = rot(50, 50, 5, a0 + 0.2), [i1x, i1y] = rot(50, 50, 5, a1 - 0.2);
    segs.push(`<path d="M${f(i0x)} ${f(i0y)}L${f(x0)} ${f(y0)}A36 36 0 0 1 ${f(x1)} ${f(y1)}L${f(i1x)} ${f(i1y)}Z" fill="url(#p)"/>`);
    const [hx, hy] = rot(50, 50, 24, (a0 + a1) / 2);
    segs.push(`<ellipse cx="${f(hx)}" cy="${f(hy)}" rx="3" ry="1.4" transform="rotate(${f(((a0 + a1) / 2) * 57.3)} ${f(hx)} ${f(hy)})" fill="#fff" opacity=".45"/>`);
  }
  return wrap(rg('r', rindHi, rind) + rg('p', pulpHi, pulp, 0.5, 0.5),
    `<circle cx="50" cy="50" r="46" fill="url(#r)"/><circle cx="50" cy="50" r="40" fill="#fbf5e1"/>${segs.join('')}<circle cx="50" cy="50" r="3" fill="#fbf5e1"/>`);
}

function rose(edge: string, mid: string, core: string, leaf = true) {
  const petal = (r: number, a: number, g: string) => {
    const p = `M0 0C${-r * 0.75} ${-r * 0.15} ${-r * 0.8} ${-r * 1.05} 0 ${-r}C${r * 0.8} ${-r * 1.05} ${r * 0.75} ${-r * 0.15} 0 0Z`;
    return `<path d="${p}" fill="url(#${g})" stroke="${core}" stroke-opacity=".35" stroke-width=".8" transform="translate(50 52) rotate(${a})"/>`;
  };
  let b = '';
  if (leaf) b += `<path d="M50 70C30 72 14 84 8 96C26 94 40 86 50 70Z" fill="url(#l)"/><path d="M52 70C70 74 86 84 92 94C74 96 60 88 52 70Z" fill="url(#l)"/>`;
  for (let i = 0; i < 6; i++) b += petal(44, i * 60 + 10, 'o');
  for (let i = 0; i < 5; i++) b += petal(32, i * 72 + 40, 'm');
  for (let i = 0; i < 4; i++) b += petal(21, i * 90 + 15, 'i');
  b += `<path d="M50 52c-6-3-4-12 3-12s10 8 4 13c-4 3-11 1-10-5" fill="none" stroke="${core}" stroke-width="2" stroke-linecap="round" opacity=".7"/>`;
  return wrap(lg('o', edge, mid) + lg('m', edge, core) + lg('i', mid, core) + lg('l', '#6f9b4c', '#2f5a2a'), b);
}

function leafShape(len: number, wid: number, serr: number) {
  const pts: string[] = [];
  const n = 18;
  for (let s = 0; s < 2; s++) {
    for (let i = 0; i <= n; i++) {
      const t = s === 0 ? i / n : 1 - i / n;
      const w = Math.sin(Math.PI * t) ** 0.8 * wid * (1 - 0.25 * t);
      const tooth = serr && i % 2 ? serr : 0;
      const x = (s === 0 ? -1 : 1) * (w + tooth);
      pts.push(`${f(x)} ${f(-t * len)}`);
    }
  }
  return `M${pts.join('L')}Z`;
}

function leaf(c1: string, c2: string, vein: string, serr = 2.2, big = false) {
  const L = big ? 80 : 62, Wd = big ? 26 : 19;
  const one = (tx: number, ty: number, r: number) => {
    let v = `<path d="M0 0L0 ${-L}" stroke="${vein}" stroke-width="1.4"/>`;
    for (let i = 1; i < 6; i++) {
      const y = -(i / 6.2) * L;
      v += `<path d="M0 ${f(y)}Q${f(Wd * 0.45)} ${f(y - 5)} ${f(Wd * 0.8)} ${f(y - 10)}M0 ${f(y)}Q${f(-Wd * 0.45)} ${f(y - 5)} ${f(-Wd * 0.8)} ${f(y - 10)}" stroke="${vein}" stroke-width=".9" fill="none" opacity=".8"/>`;
    }
    const id = `c${tx}`;
    return `<g transform="translate(${tx} ${ty}) rotate(${r})"><clipPath id="${id}"><path d="${leafShape(L, Wd, serr)}"/></clipPath><path d="${leafShape(L, Wd, serr)}" fill="url(#g)"/><g clip-path="url(#${id})">${v}</g></g>`;
  };
  return wrap(lg('g', c1, c2, 1, 1), big ? one(50, 94, 18) : one(40, 92, -22) + one(60, 94, 26));
}

const ART: Record<string, string> = {
  bergamot: citrus('#8fae2e', '#c9d85a', '#d9df6a', '#fbf7c8'),
  grapefruit: citrus('#e0703f', '#f6a679', '#f07e7a', '#ffd6c8'),
  mandarin: citrus('#e8800f', '#fbb24a', '#f59a2a', '#ffe0a8'),
  centifolia: rose('#ffc0cf', '#f17b98', '#b8345a'),
  rose: rose('#ff9fae', '#e2465f', '#9d1b33'),
  bulgarian: rose('#f0607a', '#b81d3c', '#6d0b1f'),
  whiterose: rose('#ffffff', '#f3ece2', '#cdbfae'),
  jasmine: wrap(lg('w', '#ffffff', '#efe6d2') + rg('c', '#f7e27a', '#c9a42a', 0.5, 0.5) + lg('l', '#79a650', '#3a6a2c'),
    `<path d="M70 78C80 70 92 72 96 64C86 60 74 66 70 78Z" fill="url(#l)"/>` +
    [0, 72, 144, 216, 288].map((a) => `<path d="M50 50C42 40 40 22 50 12C60 22 58 40 50 50Z" fill="url(#w)" stroke="#d8ccb2" stroke-width=".7" transform="rotate(${a + 8} 50 50)"/>`).join('') +
    `<circle cx="50" cy="50" r="6" fill="url(#c)"/><ellipse cx="22" cy="80" rx="5" ry="10" fill="url(#w)" transform="rotate(-30 22 80)"/><ellipse cx="84" cy="30" rx="4" ry="8" fill="url(#w)" transform="rotate(35 84 30)"/>`),
  iris: wrap(lg('s', '#b9a2ec', '#5b3ca8') + lg('f', '#8f6ce0', '#3c2380') + lg('st', '#6f9b4c', '#2f5a2a'),
    `<path d="M49 60L51 98" stroke="url(#st)" stroke-width="4"/><path d="M51 92C62 80 70 78 78 66C66 70 56 78 51 92Z" fill="url(#st)"/>` +
    `<path d="M50 56C40 46 38 22 50 6C62 22 60 46 50 56Z" fill="url(#s)"/>` +
    `<path d="M50 56C40 52 26 50 20 38C30 30 44 40 50 56Z" fill="url(#s)" opacity=".92"/><path d="M50 56C60 52 74 50 80 38C70 30 56 40 50 56Z" fill="url(#s)" opacity=".92"/>` +
    `<path d="M50 56C38 58 20 64 12 78C26 84 44 72 50 56Z" fill="url(#f)"/><path d="M50 56C62 58 80 64 88 78C74 84 56 72 50 56Z" fill="url(#f)"/>` +
    `<path d="M50 56C46 66 44 78 50 88C56 78 54 66 50 56Z" fill="url(#f)"/><path d="M48 60Q32 66 22 76M52 60Q68 66 78 76" stroke="#f5d56a" stroke-width="2.2" stroke-linecap="round" fill="none"/>`),
  patchouli: leaf('#6fa24c', '#2c5a24', '#bfe09a'),
  tobacco: leaf('#d8a352', '#7c4a1c', '#f4d29a', 0.9, true),
  sandalwood: wrap(lg('a', '#e8c79c', '#b88553', 1, 0) + lg('b', '#d9b282', '#9c6b3c', 1, 0),
    [[-18, 30, 'a'], [8, 50, 'b'], [-4, 70, 'a']].map(([r, y, g]) =>
      `<g transform="translate(50 ${y}) rotate(${r})"><rect x="-40" y="-9" width="80" height="18" rx="4" fill="url(#${g})"/><path d="M-34 -3C-10 -6 10 0 34 -4M-30 3C-6 1 14 6 32 2" stroke="#8a5a2e" stroke-width=".9" fill="none" opacity=".6"/><ellipse cx="40" cy="0" rx="3" ry="9" fill="#c9965f"/></g>`).join('')),
  cedar: wrap(lg('c', '#a86b3a', '#5a3216'),
    `<path d="M50 96L50 84" stroke="#5a3216" stroke-width="4"/><ellipse cx="50" cy="48" rx="26" ry="38" fill="#5a3216"/>` +
    Array.from({ length: 7 }, (_, r) => {
      const y = 18 + r * 10, w = 22 * Math.sin(((r + 0.8) / 8) * Math.PI), k = Math.max(2, Math.round(w / 6));
      return Array.from({ length: k }, (_, i) => {
        const x = 50 - w + (i + 0.5) * ((2 * w) / k);
        return `<path d="M${f(x - 6)} ${y}Q${f(x)} ${y + 12} ${f(x + 6)} ${y}Q${f(x)} ${y + 4} ${f(x - 6)} ${y}Z" fill="url(#c)" stroke="#3e220d" stroke-width=".6"/>`;
      }).join('');
    }).join('')),
  berries: wrap(rg('b', '#9a4a8a', '#2b0f2e') + lg('l', '#79a650', '#3a6a2c'),
    `<path d="M48 22C56 8 74 6 84 12C74 22 60 24 48 22Z" fill="url(#l)"/>` +
    [[36, 54, 20], [64, 48, 18], [52, 76, 17]].map(([x, y, r]) =>
      `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#b)"/><circle cx="${x - r * 0.35}" cy="${y - r * 0.4}" r="${r * 0.18}" fill="#fff" opacity=".55"/>` +
      Array.from({ length: 9 }, (_, i) => { const [px, py] = rot(x, y, r * (0.35 + (i % 3) * 0.2), i * 2.1); return `<circle cx="${f(px)}" cy="${f(py)}" r="1.1" fill="#eef6ff" opacity=".8"/>`; }).join('')).join('')),
  musk: wrap(rg('m', '#ffffff', '#f2d9df', 0.45, 0.4) + `<radialGradient id="h" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff7f2" stop-opacity=".55"/><stop offset="1" stop-color="#fff0eb" stop-opacity="0"/></radialGradient>`,
    `<circle cx="50" cy="50" r="48" fill="url(#h)"/><circle cx="50" cy="50" r="30" fill="url(#m)"/>` +
    `<path d="M28 52C30 34 52 26 66 36M34 64C50 72 66 64 72 50M40 44C48 38 58 40 60 48" stroke="#e2b9c4" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"/>`),
  amber: wrap(lg('a', '#ffd27a', '#c2560c', 1, 1) + lg('b', '#ffe6a8', '#e4891d', 1, 1),
    `<path d="M22 40L44 14L78 24L90 56L68 86L30 80L12 60Z" fill="url(#a)"/><path d="M44 14L50 44L78 24M50 44L90 56M50 44L68 86M50 44L30 80M50 44L22 40" stroke="#fff3d0" stroke-width="1" opacity=".55" fill="none"/>` +
    `<path d="M44 14L50 44L22 40Z" fill="url(#b)" opacity=".7"/><path d="M30 30L36 24" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/>`),
  spices: wrap(lg('s', '#b06a35', '#4a2410'),
    Array.from({ length: 8 }, (_, i) => `<g transform="rotate(${i * 45} 50 50)"><path d="M50 50C44 40 44 22 50 10C56 22 56 40 50 50Z" fill="url(#s)" stroke="#2e1608" stroke-width=".8"/><ellipse cx="50" cy="28" rx="2.6" ry="4" fill="#d9a066"/></g>`).join('') +
    `<circle cx="50" cy="50" r="5" fill="#3a1c0a"/>`),
  oud: wrap(lg('o', '#5b3a22', '#1c0f07', 1, 1),
    `<path d="M14 36L40 18L86 30L92 54L70 82L24 76L8 56Z" fill="url(#o)"/>` +
    `<path d="M16 46C36 40 60 48 88 42M14 58C40 52 62 62 84 58M26 70C44 64 60 72 74 70" stroke="#c48b4c" stroke-width="1.4" fill="none" opacity=".75"/>` +
    `<path d="M40 18L50 30L86 30" stroke="#7a5233" stroke-width="1" fill="none"/>`),
  powder: wrap(rg('p', '#fff6f2', '#e8c9c0', 0.45, 0.4) + `<radialGradient id="d" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`,
    Array.from({ length: 14 }, (_, i) => { const [x, y] = rot(50, 54, 38 + (i % 3) * 5, i * 0.45 - 1.2); return `<circle cx="${f(x)}" cy="${f(y)}" r="${(i % 3) + 1.5}" fill="url(#d)"/>`; }).join('') +
    `<ellipse cx="50" cy="56" rx="34" ry="28" fill="url(#p)"/><ellipse cx="50" cy="56" rx="29" ry="23" fill="none" stroke="#d8b2a6" stroke-dasharray="2 3"/><path d="M38 36Q50 22 62 36" stroke="#c99b8c" stroke-width="5" fill="none" stroke-linecap="round"/>`),
  lavender: wrap(rg('b', '#c2a8f0', '#6a47b8', 0.4, 0.3) + lg('st', '#86a86a', '#4b6e3a'),
    [[36, -10], [56, 4], [70, 16]].map(([x, r]) =>
      `<g transform="rotate(${r} ${x} 96)"><path d="M${x} 96L${x} 22" stroke="url(#st)" stroke-width="2.2"/>` +
      Array.from({ length: 8 }, (_, i) => `<ellipse cx="${x + (i % 2 ? 3 : -3)}" cy="${22 + i * 5.5}" rx="3.6" ry="5" fill="url(#b)"/>`).join('') + `</g>`).join('')),
  cinnamon: wrap(lg('c', '#b4693a', '#5e2c12'),
    [[30, -14], [50, -4], [70, 8]].map(([x, r]) =>
      `<g transform="rotate(${r} ${x} 50)"><rect x="${x - 7}" y="10" width="14" height="80" rx="6" fill="url(#c)"/><path d="M${x - 5} 20L${x - 5} 84" stroke="#3e1a08" stroke-width=".8" opacity=".6"/><ellipse cx="${x}" cy="12" rx="7" ry="3.5" fill="#d08a55"/><path d="M${x - 4} 12a4 2 0 1 0 6 0" stroke="#5e2c12" fill="none"/></g>`).join('')),
  ghada: wrap(lg('w', '#a8906c', '#5e4a32', 1, 1),
    `<path d="M50 96C48 76 54 64 46 50C40 38 44 24 52 12" stroke="url(#w)" stroke-width="7" fill="none" stroke-linecap="round"/>` +
    `<path d="M48 64C36 58 26 50 20 36M50 44C60 36 72 34 82 24M47 78C60 74 70 70 80 60" stroke="url(#w)" stroke-width="4" fill="none" stroke-linecap="round"/>` +
    [[20, 36], [82, 24], [80, 60], [52, 12], [30, 48], [70, 32]].map(([x, y]) =>
      Array.from({ length: 7 }, (_, i) => { const [ex, ey] = rot(x, y, 8, i * 0.9 - 2.8); return `<path d="M${x} ${y}L${f(ex)} ${f(ey)}" stroke="#7fa05a" stroke-width="1.4" stroke-linecap="round"/>`; }).join('')).join('')),
  vanilla: wrap(lg('v', '#4a2c1a', '#140a05') + lg('o', '#fff7d6', '#e9d58a'),
    `<path d="M14 88C30 60 56 30 84 14" stroke="url(#v)" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M26 92C42 66 64 40 90 28" stroke="url(#v)" stroke-width="6" fill="none" stroke-linecap="round"/>` +
    `<path d="M20 82C34 60 56 34 80 18" stroke="#8a5a3a" stroke-width="1" fill="none" opacity=".7"/>` +
    [0, 72, 144, 216, 288].map((a) => `<ellipse cx="30" cy="22" rx="5" ry="12" fill="url(#o)" transform="rotate(${a} 30 32)"/>`).join('') + `<circle cx="30" cy="32" r="4" fill="#e3b94a"/>`),
  saffron: wrap(lg('s', '#ff7a3a', '#a3120e'),
    Array.from({ length: 11 }, (_, i) => {
      const a = -1.2 + i * 0.24, [x, y] = rot(50, 86, 66, a - Math.PI / 2), [cx, cy] = rot(50, 86, 34, a - Math.PI / 2 + 0.25);
      return `<path d="M50 86Q${f(cx)} ${f(cy)} ${f(x)} ${f(y)}" stroke="url(#s)" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M${f(x - 3)} ${f(y)}L${f(x)} ${f(y - 6)}L${f(x + 3)} ${f(y)}Z" fill="#d22a14"/>`;
    }).join('')),
  incense: wrap(lg('k', '#5a3a26', '#24140a') + '',
    `<path d="M30 86L44 78L68 82L74 92L36 94Z" fill="url(#k)"/><circle cx="54" cy="80" r="3" fill="#ff8a3a"/>` +
    `<path d="M54 78C44 66 64 58 54 46C44 34 64 26 56 10" stroke="#f1ece6" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/><path d="M56 70C70 62 60 50 72 40C82 32 74 22 80 14" stroke="#e5ddd4" stroke-width="2" fill="none" stroke-linecap="round" opacity=".6"/><path d="M52 66C38 58 46 44 34 36" stroke="#e5ddd4" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".5"/>`),
  frankincense: wrap(rg('t', '#fffbe8', '#e3c66e', 0.4, 0.35),
    [[38, 40, 16, 13], [62, 36, 13, 11], [52, 62, 18, 14], [28, 66, 11, 9], [74, 62, 10, 9]].map(([x, y, rx, ry]) =>
      `<path d="M${x - rx} ${y}C${x - rx} ${y - ry * 1.2} ${x + rx * 0.4} ${y - ry * 1.3} ${x + rx} ${y - ry * 0.2}C${x + rx * 1.1} ${y + ry} ${x - rx * 0.2} ${y + ry * 1.2} ${x - rx} ${y}Z" fill="url(#t)" stroke="#caa850" stroke-width=".6"/><ellipse cx="${x - rx * 0.3}" cy="${y - ry * 0.4}" rx="${rx * 0.25}" ry="${ry * 0.18}" fill="#fff" opacity=".8"/>`).join('')),
  tonka: wrap(lg('t', '#5a3626', '#1e100a', 1, 1),
    [[34, 40, -30], [62, 52, 20], [44, 70, -8]].map(([x, y, r]) =>
      `<g transform="rotate(${r} ${x} ${y})"><ellipse cx="${x}" cy="${y}" rx="22" ry="9" fill="url(#t)"/><path d="M${x - 16} ${y - 2}Q${x - 8} ${y + 3} ${x} ${y - 2}T${x + 16} ${y - 1}M${x - 12} ${y + 4}Q${x} ${y + 1} ${x + 12} ${y + 4}" stroke="#7a4f38" stroke-width=".9" fill="none"/><ellipse cx="${x - 8}" cy="${y - 4}" rx="6" ry="1.6" fill="#a87a5a" opacity=".5"/></g>`).join('')),
  rosewood: wrap(rg('w', '#d27b62', '#7a2f22', 0.5, 0.5),
    `<circle cx="50" cy="50" r="44" fill="#3e1a10"/><circle cx="50" cy="50" r="38" fill="url(#w)"/>` +
    [30, 23, 16, 9].map((r, i) => `<path d="M${50 - r} 50C${50 - r} ${50 - r * 1.05} ${50 + r} ${50 - r * 0.95} ${50 + r} 50C${50 + r} ${50 + r * 1.05} ${50 - r} ${50 + r * 0.98} ${50 - r} 50Z" fill="none" stroke="#5a2216" stroke-width="${1.4 - i * 0.2}" opacity=".7"/>`).join('') +
    `<path d="M50 50L82 36" stroke="#3e1a10" stroke-width="1.4"/>`),
  oudoil: wrap(lg('d', '#c58a3a', '#3a1c06', 1, 1),
    `<path d="M50 6C50 6 22 46 22 64A28 28 0 0 0 78 64C78 46 50 6 50 6Z" fill="url(#d)"/><path d="M36 60C36 50 42 40 46 34" stroke="#ffe4b0" stroke-width="4" stroke-linecap="round" fill="none" opacity=".7"/><ellipse cx="60" cy="76" rx="6" ry="3" fill="#ffd28a" opacity=".35"/>`),
};

export type NoteId = keyof typeof ART;
export const NOTE_NAMES: Record<string, [string, string]> = {
  bergamot: ['برغموت', 'Bergamot'], grapefruit: ['جريب فروت', 'Grapefruit'], mandarin: ['يوسفي', 'Mandarin'],
  centifolia: ['ورد سنتيفوليا', 'Centifolia rose'], rose: ['ورد', 'Rose'], bulgarian: ['ورد بلغاري', 'Bulgarian rose'], whiterose: ['ورود بيضاء', 'White roses'],
  jasmine: ['ياسمين', 'Jasmine'], iris: ['سوسن', 'Orris'], patchouli: ['باتشولي', 'Patchouli'], sandalwood: ['خشب الصندل', 'Sandalwood'],
  cedar: ['خشب الأرز', 'Cedarwood'], berries: ['توت مثلّج', 'Frozen berries'], musk: ['مسك', 'Musk'], rummusk: ['مسك الروم', 'Rum musk'],
  amber: ['عنبر', 'Amber'], spices: ['توابل', 'Spices'], oud: ['عود', 'Oud'], powder: ['بودر', 'Powder'], lavender: ['لافندر', 'Lavender'],
  khuzama: ['خزامى', 'Lavender'], cinnamon: ['قرفة', 'Cinnamon'], ghada: ['الغضا', 'Ghada wood'], tobacco: ['توباكو', 'Tobacco'],
  vanilla: ['فانيليا', 'Vanilla'], saffron: ['زعفران', 'Saffron'], incense: ['بخور', 'Incense'], frankincense: ['لبان', 'Frankincense'],
  tonka: ['تونكا', 'Tonka'], rosewood: ['خشب الورد البرازيلي', 'Brazilian rosewood'], oudoil: ['دهن عود هندي', 'Indian oud oil'],
  indianoud: ['العود الهندي', 'Indian oud'],
};
const ALIAS: Record<string, string> = { rummusk: 'musk', khuzama: 'lavender', indianoud: 'oud' };
const cache: Record<string, string> = {};
export const noteArt = (id: string) => {
  const k = ALIAS[id] || id;
  return (cache[k] ||= `data:image/svg+xml;charset=utf-8,${encodeURIComponent(ART[k] || ART.amber)}`);
};
export const ALL_ART = Object.keys(ART);
export const rawArt = (id: string) => ART[ALIAS[id] || id] || ART.amber;
