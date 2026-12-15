// Realistic procedural 3D models for each fragrance note (three.js).
// Each builder returns a Group roughly 1 unit across; textures are drawn once.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
let seed = 7;
const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const C = (c: string) => new THREE.Color(c);

// ---------- textures ------------------------------------------------------
function canvas(w: number, h: number, draw: (x: CanvasRenderingContext2D, w: number, h: number) => void, color = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// value noise
function noiseField(n: number, cells: number) {
  const g = Array.from({ length: (cells + 1) * (cells + 1) }, rand);
  const at = (x: number, y: number) => g[(y % (cells + 1)) * (cells + 1) + (x % (cells + 1))];
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const fx = (x / n) * cells, fy = (y / n) * cells, ix = Math.floor(fx), iy = Math.floor(fy);
    const tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const a = at(ix, iy), b = at(ix + 1, iy), c = at(ix, iy + 1), d = at(ix + 1, iy + 1);
    out[y * n + x] = a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }
  return out;
}
function fbm(n: number, base = 4, oct = 4) {
  const out = new Float32Array(n * n); let amp = 1, sum = 0;
  for (let o = 0; o < oct; o++) { const f = noiseField(n, base << o); for (let i = 0; i < out.length; i++) out[i] += f[i] * amp; sum += amp; amp *= 0.5; }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}
const noiseTex = (n = 256, base = 6, oct = 4, contrast = 1) => canvas(n, n, (x) => {
  const f = fbm(n, base, oct), img = x.createImageData(n, n);
  for (let i = 0; i < f.length; i++) { const v = Math.max(0, Math.min(255, (0.5 + (f[i] - 0.5) * contrast) * 255)); img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
  x.putImageData(img, 0, 0);
}, false);

function woodTex(light: string, dark: string, rings = false, n = 512) {
  const f = fbm(n, 3, 4), fine = fbm(n, 24, 2);
  const a = C(light), b = C(dark);
  const map = canvas(n, n, (x) => {
    const img = x.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let xx = 0; xx < n; xx++) {
      const i = y * n + xx;
      let v: number;
      if (rings) { const dx = xx / n - 0.5, dy = y / n - 0.5; v = (Math.sin(Math.hypot(dx, dy) * 120 + f[i] * 9) * 0.5 + 0.5) * 0.45 + fine[i] * 0.3 + f[i] * 0.25; }
      else v = Math.sin((xx / n) * 60 + f[i] * 14 + fine[i] * 3) * 0.5 + 0.5;
      v = Math.pow(v, 2.2) * 0.75 + fine[i] * 0.25;
      const c = a.clone().lerp(b, v);
      img.data[i * 4] = c.r * 255; img.data[i * 4 + 1] = c.g * 255; img.data[i * 4 + 2] = c.b * 255; img.data[i * 4 + 3] = 255;
    }
    x.putImageData(img, 0, 0);
  });
  return map;
}

// ---------- geometry helpers ---------------------------------------------
function taperTube(points: THREE.Vector3[], radius: (t: number) => number, seg = 48, radial = 10, flat = 1) {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(seg, false);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, p = curve.getPointAt(t), N = frames.normals[i], B = frames.binormals[i], r = radius(t);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * TAU, cx = Math.cos(a), sy = Math.sin(a) * flat;
      const n = new THREE.Vector3().addScaledVector(N, cx).addScaledVector(B, sy).normalize();
      pos.push(p.x + r * (N.x * cx + B.x * sy), p.y + r * (N.y * cx + B.y * sy), p.z + r * (N.z * cx + B.z * sy));
      nor.push(n.x, n.y, n.z); uv.push(t, j / radial);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
// displace a geometry along its normals with 3D value noise
function displace(g: THREE.BufferGeometry, amp: number, freq: number, stretch = new THREE.Vector3(1, 1, 1)) {
  const p = g.attributes.position, n = g.attributes.normal;
  const h = (x: number, y: number, z: number) => Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453 % 1;
  const vn = (x: number, y: number, z: number) => {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
    const s = (t: number) => t * t * (3 - 2 * t);
    let v = 0;
    for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) for (let dz = 0; dz < 2; dz++) {
      const w = (dx ? s(fx) : 1 - s(fx)) * (dy ? s(fy) : 1 - s(fy)) * (dz ? s(fz) : 1 - s(fz));
      v += w * Math.abs(h(ix + dx, iy + dy, iz + dz));
    }
    return v;
  };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const d = (vn(x * freq * stretch.x, y * freq * stretch.y, z * freq * stretch.z) - 0.5) * amp + (vn(x * freq * 2.3, y * freq * 2.3, z * freq * 2.3) - 0.5) * amp * 0.4;
    p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d);
  }
  g.computeVertexNormals();
  return g;
}
// curved petal: base at origin, grows along +y
function petalGeo(w: number, h: number, cup: number, curl: number, bend: number, base = 0.18) {
  const g = new THREE.PlaneGeometry(1, 1, 9, 12);
  const p = g.attributes.position, col: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = p.getY(i) + 0.5;
    const prof = base + (1 - base) * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.92 + 0.04)), 0.55);
    const x = u * prof * w * 0.5, y = v * h;
    const z = cup * u * u * prof - curl * Math.pow(v, 3) * h + bend * v * v * h + 0.012 * Math.sin(u * 7 + v * 5);
    p.setXYZ(i, x, y, z);
    const k = 0.55 + 0.45 * Math.min(1, v * 1.4);
    col.push(k, k, k);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

const phys = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial({ envMapIntensity: 0.9, ...o });

// ---------- builders ------------------------------------------------------
function citrus(rind: string, rindHi: string, pulp: string, pulpHi: string) {
  const n = 512;
  const face = canvas(n, n, (x) => {
    const c = n / 2;
    x.fillStyle = rind; x.beginPath(); x.arc(c, c, c, 0, TAU); x.fill();
    const rg = x.createRadialGradient(c, c, c * 0.8, c, c, c); rg.addColorStop(0, rindHi); rg.addColorStop(1, rind);
    x.fillStyle = rg; x.beginPath(); x.arc(c, c, c * 0.985, 0, TAU); x.fill();
    x.fillStyle = '#f8f0d8'; x.beginPath(); x.arc(c, c, c * 0.9, 0, TAU); x.fill();
    const segs = 11;
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * TAU + 0.035, a1 = ((s + 1) / segs) * TAU - 0.035;
      x.save(); x.beginPath(); x.moveTo(c + Math.cos((a0 + a1) / 2) * c * 0.06, c + Math.sin((a0 + a1) / 2) * c * 0.06); x.arc(c, c, c * 0.84, a0, a1); x.closePath(); x.clip();
      const pg = x.createRadialGradient(c, c, c * 0.05, c, c, c * 0.84); pg.addColorStop(0, pulpHi); pg.addColorStop(0.6, pulp); pg.addColorStop(1, pulpHi);
      x.fillStyle = pg; x.fillRect(0, 0, n, n);
      for (let k = 0; k < 140; k++) {               // juice vesicles
        const a = a0 + rand() * (a1 - a0), r = c * (0.1 + rand() * 0.72), px = c + Math.cos(a) * r, py = c + Math.sin(a) * r;
        x.save(); x.translate(px, py); x.rotate(a); x.beginPath(); x.ellipse(0, 0, 9 + rand() * 9, 2.2 + rand() * 2, 0, 0, TAU);
        x.fillStyle = `rgba(255,255,255,${0.08 + rand() * 0.22})`; x.fill();
        x.strokeStyle = 'rgba(0,0,0,.06)'; x.lineWidth = 0.6; x.stroke(); x.restore();
      }
      x.restore();
    }
    x.fillStyle = '#fbf3df'; x.beginPath(); x.arc(c, c, c * 0.07, 0, TAU); x.fill();
  });
  const bump = noiseTex(256, 24, 2, 1.4);
  const faceMat = phys({ map: face, bumpMap: bump, bumpScale: 1.2, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.3, sheenColor: C(pulpHi) });
  const rindMat = phys({ color: C(rind), bumpMap: noiseTex(256, 40, 2, 1.6), bumpScale: 2, roughness: 0.55, clearcoat: 0.4 });
  const g = new THREE.CylinderGeometry(0.5, 0.5, 0.09, 72, 1);
  g.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, [rindMat, faceMat, faceMat]);
  return new THREE.Group().add(m);
}

function rose(edge: string, mid: string, core: string) {
  const grp = new THREE.Group();
  const mat = phys({ color: C(mid), vertexColors: true, roughness: 0.58, sheen: 1, sheenRoughness: 0.45, sheenColor: C(edge), side: THREE.DoubleSide, clearcoat: 0.15 });
  const inner = phys({ color: C(core), vertexColors: true, roughness: 0.6, sheen: 1, sheenRoughness: 0.5, sheenColor: C(mid), side: THREE.DoubleSide });
  const N = 22;
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1), a = i * 2.39996;
    const w = 0.26 + 0.4 * k, h = 0.26 + 0.3 * k;
    const geo = petalGeo(w, h, 0.07 + 0.05 * (1 - k), 0.05 + 0.25 * k * k, -0.1 + 0.05 * k);
    const m = new THREE.Mesh(geo, k < 0.35 ? inner : mat);
    const piv = new THREE.Group(); piv.rotation.y = a;
    m.position.z = 0.02 + 0.07 * k;
    m.rotation.x = -(0.05 + 1.15 * Math.pow(k, 1.3));
    piv.add(m); grp.add(piv);
  }
  const sepal = phys({ color: C('#3f6b2d'), roughness: 0.6, side: THREE.DoubleSide, sheen: 0.3, sheenColor: C('#7fae5a') });
  for (let i = 0; i < 5; i++) {
    const piv = new THREE.Group(); piv.rotation.y = (i / 5) * TAU + 0.3;
    const m = new THREE.Mesh(petalGeo(0.12, 0.42, 0.03, -0.15, 0, 0.1), sepal);
    m.position.z = 0.06; m.rotation.x = -1.9; piv.add(m); grp.add(piv);
  }
  grp.rotation.x = Math.PI / 2.4;
  return new THREE.Group().add(grp);
}

function jasmine() {
  const grp = new THREE.Group();
  const white = phys({ color: C('#fbf8f0'), vertexColors: true, roughness: 0.5, sheen: 1, sheenColor: C('#fff6dc'), sheenRoughness: 0.4, side: THREE.DoubleSide, transmission: 0.1, thickness: 0.05 });
  for (let i = 0; i < 5; i++) {
    const piv = new THREE.Group(); piv.rotation.y = (i / 5) * TAU;
    const m = new THREE.Mesh(petalGeo(0.24, 0.5, 0.04, 0.06, 0, 0.22), white);
    m.position.z = 0.03; m.rotation.x = -1.45; piv.add(m); grp.add(piv);
  }
  const tube = new THREE.Mesh(taperTube([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.2, 0.02), new THREE.Vector3(0, -0.42, 0.06)], (t) => 0.035 - t * 0.012), phys({ color: C('#efe2c4'), roughness: 0.5, sheen: 0.6, sheenColor: C('#fff') }));
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), phys({ color: C('#d9b84a'), roughness: 0.4 }));
  grp.add(tube, eye);
  const bud = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 14).scale(1, 2.6, 1), phys({ color: C('#f6dfe0'), roughness: 0.45, sheen: 0.8, sheenColor: C('#fff') }));
  bud.position.set(0.33, -0.12, -0.05); bud.rotation.z = -0.7; grp.add(bud);
  grp.rotation.x = Math.PI / 2.3;
  return new THREE.Group().add(grp);
}

function iris() {
  const grp = new THREE.Group();
  const fall = phys({ color: C('#6b46c1'), vertexColors: true, roughness: 0.5, sheen: 1, sheenColor: C('#b9a2ec'), side: THREE.DoubleSide });
  const std = phys({ color: C('#8f6fe0'), vertexColors: true, roughness: 0.5, sheen: 1, sheenColor: C('#d8ccff'), side: THREE.DoubleSide });
  const beard = phys({ color: C('#f2c94c'), roughness: 0.8, sheen: 1, sheenColor: C('#fff1a8') });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    const pf = new THREE.Group(); pf.rotation.y = a;
    const f = new THREE.Mesh(petalGeo(0.36, 0.62, 0.06, 0.32, 0.05, 0.2), fall); f.rotation.x = -1.75; f.position.z = 0.04; pf.add(f);
    const b = new THREE.Mesh(taperTube([new THREE.Vector3(0, 0.02, 0.06), new THREE.Vector3(0, -0.12, 0.2), new THREE.Vector3(0, -0.2, 0.3)], () => 0.018, 16, 6), beard); pf.add(b);
    grp.add(pf);
    const ps = new THREE.Group(); ps.rotation.y = a + Math.PI / 3;
    const s = new THREE.Mesh(petalGeo(0.3, 0.55, 0.08, -0.05, -0.12, 0.25), std); s.rotation.x = -0.25; s.position.z = 0.02; ps.add(s);
    grp.add(ps);
  }
  const stem = new THREE.Mesh(taperTube([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.02, -0.3, 0), new THREE.Vector3(0.05, -0.6, 0)], () => 0.025), phys({ color: C('#4d7a3a'), roughness: 0.5 }));
  grp.add(stem);
  return new THREE.Group().add(grp);
}

function leafTex(base: string, edge: string, vein: string, serrate: boolean, spots = false) {
  const n = 512;
  const map = canvas(n, n, (x) => {
    x.clearRect(0, 0, n, n);
    const g = x.createLinearGradient(0, 0, n, 0); g.addColorStop(0, edge); g.addColorStop(0.5, base); g.addColorStop(1, edge);
    x.fillStyle = g; x.fillRect(0, 0, n, n);
    x.strokeStyle = vein; x.lineCap = 'round';
    x.lineWidth = 7; x.beginPath(); x.moveTo(n / 2, n); x.lineTo(n / 2, 0); x.stroke();
    for (let i = 1; i < 12; i++) {
      const y = n - (i / 12) * n; x.lineWidth = 2.5;
      x.beginPath(); x.moveTo(n / 2, y); x.quadraticCurveTo(n * 0.7, y - n * 0.05, n * 0.95, y - n * 0.12); x.stroke();
      x.beginPath(); x.moveTo(n / 2, y); x.quadraticCurveTo(n * 0.3, y - n * 0.05, n * 0.05, y - n * 0.12); x.stroke();
    }
    if (spots) for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(70,35,10,${rand() * 0.25})`; x.beginPath(); x.arc(rand() * n, rand() * n, 2 + rand() * 9, 0, TAU); x.fill(); }
  });
  const alpha = canvas(n, n, (x) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, n, n); x.fillStyle = '#fff'; x.beginPath();
    const pts: [number, number][] = [];
    for (let s = 0; s < 2; s++) for (let i = 0; i <= 40; i++) {
      const t = s === 0 ? i / 40 : 1 - i / 40;
      const w = Math.pow(Math.sin(Math.PI * t), 0.8) * (1 - 0.3 * t) * 0.46;
      const tooth = serrate && i % 2 ? 0.025 : 0;
      pts.push([0.5 + (s === 0 ? -1 : 1) * (w + tooth), 1 - t]);
    }
    pts.forEach(([u, v], i) => (i ? x.lineTo(u * n, v * n) : x.moveTo(u * n, v * n)));
    x.closePath(); x.fill();
  }, false);
  return { map, alpha };
}
function leafMesh(t: { map: THREE.Texture; alpha: THREE.Texture }, w: number, h: number, fold: number, curl: number, wrinkle: number, sheen: string) {
  const g = new THREE.PlaneGeometry(w, h, 24, 32);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / (w / 2), v = p.getY(i) / h + 0.5;
    p.setZ(i, Math.abs(u) * fold * w + curl * v * v * h + wrinkle * Math.sin(u * 9 + v * 13) * Math.sin(v * 21));
    p.setY(i, v * h);
  }
  g.computeVertexNormals();
  const m = phys({ map: t.map, alphaMap: t.alpha, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4, sheen: 0.5, sheenColor: C(sheen), bumpMap: t.map, bumpScale: 0.6 });
  return new THREE.Mesh(g, m);
}
function patchouli() {
  const t = leafTex('#5e9440', '#3d6a2a', 'rgba(200,235,160,.75)', true);
  const g = new THREE.Group();
  const a = leafMesh(t, 0.5, 0.85, 0.12, 0.1, 0.01, '#a8d47a'); a.rotation.z = 0.35; a.position.x = -0.12;
  const b = leafMesh(t, 0.45, 0.78, 0.12, -0.08, 0.01, '#a8d47a'); b.rotation.z = -0.4; b.position.x = 0.12; b.position.z = 0.05;
  g.add(a, b);
  return g;
}
function tobacco() {
  const t = leafTex('#c98a3e', '#7a4518', 'rgba(250,215,150,.7)', false, true);
  const m = leafMesh(t, 0.62, 1, 0.08, 0.15, 0.025, '#f2c27a'); m.rotation.z = 0.25;
  return new THREE.Group().add(m);
}

function sticks(light: string, dark: string) {
  const map = woodTex(light, dark), bump = noiseTex(256, 30, 2, 1.5);
  const mat = phys({ map, bumpMap: bump, bumpScale: 1.5, roughness: 0.72, clearcoat: 0.1 });
  const g = new THREE.Group();
  [[-0.2, 0.22, 0.25], [0.15, 0, -0.1], [-0.05, -0.22, 0.05]].forEach(([r, y, z]) => {
    const b = new THREE.Mesh(new RoundedBoxGeometry(1, 0.16, 0.16, 3, 0.03), mat);
    b.rotation.z = r; b.position.set(0, y, z); g.add(b);
  });
  return g;
}

function logSlice() {
  const top = woodTex('#c06a4c', '#6e2a1a', true), bark = woodTex('#4a2a1a', '#1e0f08');
  const bump = noiseTex(256, 18, 3, 1.6);
  const g = new THREE.CylinderGeometry(0.5, 0.5, 0.22, 64, 1); g.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, [phys({ map: bark, bumpMap: bump, bumpScale: 3, roughness: 0.9 }), phys({ map: top, bumpMap: bump, bumpScale: 0.8, roughness: 0.55, clearcoat: 0.3 }), phys({ map: top, roughness: 0.6 })]);
  return new THREE.Group().add(m);
}

function oudChip(scale = 1) {
  const map = woodTex('#5b3a22', '#120905'), rough = noiseTex(256, 8, 3, 2);
  const g = displace(new THREE.IcosahedronGeometry(0.5, 4), 0.35, 2.2);
  g.scale(1, 0.42, 0.68);
  const m = new THREE.Mesh(g, phys({ map, roughnessMap: rough, roughness: 0.75, clearcoat: 0.6, clearcoatRoughness: 0.2, bumpMap: rough, bumpScale: 2 }));
  m.scale.setScalar(scale);
  return new THREE.Group().add(m);
}

function cedarCone() {
  const g = new THREE.Group();
  const scaleGeo = new THREE.SphereGeometry(0.09, 12, 8, 0, TAU, 0, Math.PI / 2).scale(1, 0.35, 0.8);
  const mat = phys({ color: C('#8a5530'), roughness: 0.7, vertexColors: false, bumpMap: noiseTex(128, 20, 2, 1.5), bumpScale: 1 });
  const count = 150;
  const im = new THREE.InstancedMesh(scaleGeo, mat, count);
  const d = new THREE.Object3D(), col = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const k = i / count, a = i * 2.39996, y = -0.42 + k * 0.84, r = Math.sin(Math.PI * (0.08 + k * 0.84)) * 0.27;
    d.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    d.lookAt(Math.cos(a) * r * 3, y + 0.25, Math.sin(a) * r * 3);
    d.scale.setScalar(0.65 + Math.sin(Math.PI * k) * 0.55);
    d.updateMatrix(); im.setMatrixAt(i, d.matrix);
    im.setColorAt(i, col.set('#6b3b1c').lerp(C('#b9824e'), rand() * 0.6));
  }
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 16).scale(1, 2, 1), phys({ color: C('#3a1f0e'), roughness: 0.9 }));
  g.add(core, im);
  g.rotation.z = 0.5;
  return new THREE.Group().add(g);
}

function berries() {
  const g = new THREE.Group();
  const mat = phys({ color: C('#3b1036'), roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.15, sheen: 0.9, sheenRoughness: 0.8, sheenColor: C('#d9e8ff'), bumpMap: noiseTex(128, 30, 2, 1.5), bumpScale: 0.6 });
  [[-0.17, 0.05, 0, 0.27], [0.18, 0.1, -0.05, 0.24], [0.02, -0.2, 0.08, 0.23]].forEach(([x, y, z, r]) => {
    const s = new THREE.Mesh(displace(new THREE.SphereGeometry(r, 40, 30), 0.03, 6), mat); s.position.set(x, y, z); g.add(s);
  });
  const leaf = leafMesh(leafTex('#4f8a38', '#335f25', 'rgba(190,230,150,.6)', true), 0.22, 0.38, 0.1, 0.05, 0.005, '#a8d47a');
  leaf.position.set(0.05, 0.25, -0.05); leaf.rotation.z = -0.8; g.add(leaf);
  return g;
}

function pearls(color = '#f5efe6') {
  const g = new THREE.Group();
  const mat = phys({ color: C(color), roughness: 0.18, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, iridescence: 0.9, iridescenceIOR: 1.35, iridescenceThicknessRange: [180, 520], sheen: 0.6, sheenColor: C('#fff') });
  for (let i = 0; i < 9; i++) {
    const r = 0.1 + rand() * 0.12, a = rand() * TAU, d = rand() * 0.28;
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 24), mat); s.position.set(Math.cos(a) * d, Math.sin(a) * d, (rand() - 0.5) * 0.25); g.add(s);
  }
  return g;
}

function amber() {
  const g = displace(new THREE.DodecahedronGeometry(0.45, 0), 0.06, 3);
  g.scale(1, 0.8, 0.85);
  const m = new THREE.Mesh(g, phys({ color: C('#f39a2a'), emissive: C('#c45a08'), emissiveIntensity: 0.55, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04, specularIntensity: 1, flatShading: true, transparent: true, opacity: 0.94 }));
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 2), new THREE.MeshBasicMaterial({ color: C('#ffcf7a'), transparent: true, opacity: 0.45 }));
  return new THREE.Group().add(core, m);
}

function tears(color: string, att: string, rough: number, n = 5) {
  const g = new THREE.Group();
  const mat = phys({ color: C(color), emissive: C(att), emissiveIntensity: 0.22, roughness: rough, clearcoat: 0.5, clearcoatRoughness: 0.3, sheen: 0.6, sheenColor: C('#fff6d8'), bumpMap: noiseTex(128, 16, 2, 1.3), bumpScale: 1 });
  for (let i = 0; i < n; i++) {
    const r = 0.12 + rand() * 0.1;
    const s = new THREE.Mesh(displace(new THREE.SphereGeometry(r, 28, 20), r * 0.5, 3.5), mat);
    s.position.set((rand() - 0.5) * 0.55, (rand() - 0.5) * 0.45, (rand() - 0.5) * 0.25); g.add(s);
  }
  return g;
}

function smokeTex() {
  return canvas(128, 256, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      const t = i / 60, y = h - t * h, xx = w / 2 + Math.sin(t * 9) * w * 0.22 * t;
      const g = x.createRadialGradient(xx, y, 0, xx, y, 10 + t * 26);
      g.addColorStop(0, `rgba(255,248,240,${0.16 * (1 - t)})`); g.addColorStop(1, 'rgba(255,248,240,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    }
  });
}
function incense() {
  const g = new THREE.Group();
  const chips = oudChip(0.45); chips.position.set(0, -0.3, 0); g.add(chips);
  const c2 = oudChip(0.32); c2.position.set(0.22, -0.34, 0.1); c2.rotation.set(0.4, 1, 0.2); g.add(c2);
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshBasicMaterial({ color: '#ff8a3a' }));
  ember.position.set(0.02, -0.2, 0.05); g.add(ember);
  const st = smokeTex();
  for (let i = 0; i < 2; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, transparent: true, depthWrite: false, opacity: 0.85 }));
    s.scale.set(0.45, 0.9, 1); s.position.set(i * 0.08 - 0.02, 0.22, 0.02); g.add(s);
  }
  return g;
}

function starAnise() {
  const g = new THREE.Group();
  const mat = phys({ color: C('#7a3d1c'), roughness: 0.75, bumpMap: noiseTex(128, 26, 2, 1.6), bumpScale: 2, side: THREE.DoubleSide });
  const seedMat = phys({ color: C('#b07a48'), roughness: 0.3, clearcoat: 0.8 });
  for (let i = 0; i < 8; i++) {
    const piv = new THREE.Group(); piv.rotation.z = (i / 8) * TAU;
    const pod = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 12, 0, TAU, 0, Math.PI / 2).scale(0.75, 2.4, 0.9), mat);
    pod.rotation.x = -Math.PI / 2; pod.position.y = 0.24; piv.add(pod);
    const sd = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8).scale(1, 1.4, 0.8), seedMat); sd.position.set(0, 0.22, 0.05); piv.add(sd);
    g.add(piv);
  }
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), mat));
  return g;
}

function puff() {
  const g = new THREE.Group();
  const velvet = phys({ color: C('#f3e4d9'), roughness: 0.95, sheen: 1, sheenRoughness: 0.35, sheenColor: C('#fff4ee') });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.45, 48, 24).scale(1, 0.3, 1), velvet);
  const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 12, 32, Math.PI), phys({ color: C('#d4af6a'), metalness: 0.6, roughness: 0.3, clearcoat: 1 }));
  ribbon.position.y = 0.13;
  const stitch = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.008, 6, 80), phys({ color: C('#d9b3a6'), roughness: 0.9 }));
  stitch.rotation.x = Math.PI / 2; stitch.position.y = 0.06;
  const dust = new THREE.Group();
  const dm = phys({ color: C('#f7e6de'), roughness: 1 });
  for (let i = 0; i < 26; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.012 + rand() * 0.02, 8, 6), dm); const a = rand() * TAU, r = 0.48 + rand() * 0.2; s.position.set(Math.cos(a) * r, (rand() - 0.3) * 0.25, Math.sin(a) * r); dust.add(s); }
  g.add(body, ribbon, stitch, dust); g.rotation.x = 0.9;
  return new THREE.Group().add(g);
}

function lavender() {
  const g = new THREE.Group();
  const stemMat = phys({ color: C('#7f9a6a'), roughness: 0.7 });
  const bud = new THREE.SphereGeometry(0.03, 10, 8).scale(1, 1.5, 1);
  const budMat = phys({ color: C('#7b5cc4'), roughness: 0.55, sheen: 1, sheenColor: C('#c9b5f5') });
  [-0.16, 0, 0.17].forEach((x0, s) => {
    const top = new THREE.Vector3(x0 * 1.6, 0.5, s * 0.03);
    g.add(new THREE.Mesh(taperTube([new THREE.Vector3(x0 * 0.3, -0.5, 0), new THREE.Vector3(x0, 0, 0), top], () => 0.012, 24, 6), stemMat));
    const im = new THREE.InstancedMesh(bud, budMat, 44);
    const d = new THREE.Object3D(), col = new THREE.Color();
    for (let i = 0; i < 44; i++) {
      const k = i / 44, a = i * 2.39996, y = 0.12 + k * 0.4;
      const cx = x0 + (x0 * 1.6 - x0) * ((y) / 0.5);
      d.position.set(cx + Math.cos(a) * 0.035, y, s * 0.03 + Math.sin(a) * 0.035);
      d.lookAt(cx + Math.cos(a) * 0.2, y + 0.12, Math.sin(a) * 0.2); d.updateMatrix(); im.setMatrixAt(i, d.matrix);
      im.setColorAt(i, col.set('#6a48b0').lerp(C('#a98be6'), rand()));
    }
    g.add(im);
  });
  return g;
}

function cinnamon() {
  const sh = new THREE.Shape(); const turns = 1.7, outer: THREE.Vector2[] = [], inner: THREE.Vector2[] = [];
  for (let i = 0; i <= 60; i++) { const t = (i / 60) * turns * TAU, r = 0.03 + (t / (turns * TAU)) * 0.07; outer.push(new THREE.Vector2(Math.cos(t) * r, Math.sin(t) * r)); inner.push(new THREE.Vector2(Math.cos(t) * (r - 0.012), Math.sin(t) * (r - 0.012))); }
  sh.setFromPoints([...outer, ...inner.reverse()]);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.95, bevelEnabled: false, curveSegments: 4 });
  geo.translate(0, 0, -0.475);
  const map = woodTex('#a65a2c', '#5a2a10'), bump = noiseTex(256, 30, 2, 1.6);
  const mat = phys({ map, bumpMap: bump, bumpScale: 2, roughness: 0.82, side: THREE.DoubleSide });
  const g = new THREE.Group();
  [[-0.12, 0.08, 0.1], [0.1, -0.05, -0.05], [0.0, 0.15, -0.2]].forEach(([x, y, r]) => {
    const m = new THREE.Mesh(geo, mat); m.rotation.set(Math.PI / 2, 0, r); m.rotation.y = 0; m.position.set(x, y, 0);
    m.rotation.x = 0; m.rotation.y = Math.PI / 2; m.rotation.z = r + 0.2; g.add(m);
  });
  return g;
}

function ghada() {
  const g = new THREE.Group();
  const bark = phys({ map: woodTex('#9c8462', '#4e3e2a'), bumpMap: noiseTex(128, 20, 3, 1.8), bumpScale: 2, roughness: 0.9 });
  const main = [new THREE.Vector3(0, -0.5, 0), new THREE.Vector3(-0.05, -0.15, 0.05), new THREE.Vector3(0.06, 0.15, -0.03), new THREE.Vector3(0, 0.5, 0.02)];
  g.add(new THREE.Mesh(taperTube(main, (t) => 0.055 - t * 0.035, 40, 8), bark));
  const tips: THREE.Vector3[] = [new THREE.Vector3(0, 0.5, 0.02)];
  [[-0.1, 0.1, -0.4, 0.3], [0.05, -0.05, 0.42, 0.28], [-0.02, 0.3, 0.3, 0.42]].forEach(([x, y, dx, dy]) => {
    const end = new THREE.Vector3(x + dx, y + dy, (rand() - 0.5) * 0.2); tips.push(end);
    g.add(new THREE.Mesh(taperTube([new THREE.Vector3(x, y, 0), new THREE.Vector3(x + dx * 0.5, y + dy * 0.6, 0.03), end], (t) => 0.03 - t * 0.02, 24, 6), bark));
  });
  const needle = new THREE.CylinderGeometry(0.004, 0.006, 0.09, 4); needle.translate(0, 0.045, 0);
  const im = new THREE.InstancedMesh(needle, phys({ color: C('#7d9a5a'), roughness: 0.6 }), tips.length * 40);
  const d = new THREE.Object3D(); let k = 0;
  tips.forEach((tp) => { for (let i = 0; i < 40; i++) { d.position.copy(tp); d.rotation.set(rand() * TAU, rand() * TAU, rand() * TAU); d.updateMatrix(); im.setMatrixAt(k++, d.matrix); } });
  g.add(im);
  return g;
}

function vanilla() {
  const g = new THREE.Group();
  const mat = phys({ color: C('#2a150b'), roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.3, bumpMap: noiseTex(256, 40, 2, 1.7), bumpScale: 2.5 });
  [0, 0.12].forEach((o, i) => {
    const pts = [new THREE.Vector3(-0.5, -0.35 + o, 0), new THREE.Vector3(-0.1, -0.05 + o, 0.05 * i), new THREE.Vector3(0.25, 0.2 + o, 0), new THREE.Vector3(0.5, 0.45 + o * 0.5, -0.03)];
    g.add(new THREE.Mesh(taperTube(pts, (t) => 0.06 * Math.pow(Math.sin(Math.PI * (0.04 + t * 0.92)), 0.35), 60, 10, 0.7), mat));
  });
  const fl = new THREE.Group();
  const petal = phys({ color: C('#f3ecc4'), vertexColors: true, roughness: 0.5, sheen: 1, sheenColor: C('#fffbe0'), side: THREE.DoubleSide });
  for (let i = 0; i < 5; i++) { const piv = new THREE.Group(); piv.rotation.y = (i / 5) * TAU; const m = new THREE.Mesh(petalGeo(0.12, 0.2, 0.03, 0.05, 0), petal); m.rotation.x = -1.3; piv.add(m); fl.add(piv); }
  fl.add(new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), phys({ color: C('#e0b84a'), roughness: 0.4 })));
  fl.rotation.x = 1.2; fl.position.set(-0.3, 0.2, 0.08); g.add(fl);
  return g;
}

function saffron() {
  const g = new THREE.Group();
  const mat = phys({ color: C('#c4160c'), roughness: 0.4, clearcoat: 0.4, sheen: 0.6, sheenColor: C('#ff7a3a') });
  for (let i = 0; i < 16; i++) {
    const a = -1.1 + (i / 15) * 2.2 + (rand() - 0.5) * 0.15, L = 0.75 + rand() * 0.2, zz = (rand() - 0.5) * 0.3;
    const end = new THREE.Vector3(Math.sin(a) * L * 0.6, -0.4 + Math.cos(a) * L, zz);
    const mid = new THREE.Vector3(Math.sin(a) * L * 0.2, -0.4 + Math.cos(a) * L * 0.5, zz * 0.5);
    g.add(new THREE.Mesh(taperTube([new THREE.Vector3(0, -0.45, 0), mid, end], (t) => 0.006 + Math.pow(t, 4) * 0.028, 30, 6), mat));
  }
  return g;
}

function tonka() {
  const g = new THREE.Group();
  const mat = phys({ color: C('#2a160d'), roughness: 0.5, sheen: 0.4, sheenColor: C('#7a5038'), clearcoat: 0.2 });
  [[-0.1, 0.18, 0.4], [0.12, -0.02, -0.3], [-0.04, -0.22, 0.1]].forEach(([x, y, r]) => {
    const geo = displace(new THREE.SphereGeometry(0.2, 48, 24).scale(2.1, 0.75, 0.8), 0.035, 9, new THREE.Vector3(0.4, 2, 2));
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, 0); m.rotation.z = r; g.add(m);
  });
  return g;
}

function drop() {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 48; i++) {
    const th = (i / 48) * Math.PI;
    pts.push(new THREE.Vector2(Math.max(0.0001, 0.34 * Math.sin(th) * Math.pow(Math.sin(th / 2), 1.3)), 0.5 * Math.cos(th)));
  }
  const g = new THREE.LatheGeometry(pts, 64);
  const m = new THREE.Mesh(g, phys({ color: C('#b8661a'), emissive: C('#7a3a06'), emissiveIntensity: 0.6, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, specularIntensity: 1, transparent: true, opacity: 0.93 }));
  const glow = new THREE.Mesh(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p.x * 0.55, p.y * 0.55 - 0.12)), 32), new THREE.MeshBasicMaterial({ color: C('#ffbf5a'), transparent: true, opacity: 0.55 }));
  return new THREE.Group().add(glow, m);
}

// ---------- registry ------------------------------------------------------
const BUILD: Record<string, () => THREE.Group> = {
  bergamot: () => citrus('#7a9a26', '#b9cf55', '#d8dc6a', '#fbf6c4'),
  grapefruit: () => citrus('#d9663a', '#f29a6c', '#e8645e', '#ffc9b8'),
  mandarin: () => citrus('#e2780c', '#f8a838', '#f39222', '#ffd89a'),
  centifolia: () => rose('#ffd3dd', '#f08aa3', '#b8345a'),
  rose: () => rose('#ff9fae', '#d93a55', '#8d1430'),
  bulgarian: () => rose('#f26a84', '#b0173a', '#5e0819'),
  whiterose: () => rose('#ffffff', '#f4eee4', '#d7c8b4'),
  jasmine, iris, patchouli, tobacco,
  sandalwood: () => sticks('#e3c39a', '#b38552'),
  rosewood: logSlice,
  oud: () => oudChip(), indianoud: () => oudChip(),
  cedar: cedarCone, berries,
  musk: () => pearls(), rummusk: () => pearls('#f3e7d6'),
  amber, frankincense: () => tears('#f6e2a0', '#d39d3c', 0.42),
  incense, spices: starAnise, powder: puff, lavender, khuzama: lavender, cinnamon, ghada, vanilla, saffron, tonka,
  oudoil: drop,
};

// Merge the plain meshes of a model that share a material, so each note costs a
// few draw calls instead of dozens (petals, sticks, pearls…).
function merge(root: THREE.Group) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[] }>();
  const drop: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material)) return;
    let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const key = m.material.uuid + '|' + Object.keys(g.attributes).sort().join(',');
    if (!groups.has(key)) groups.set(key, { mat: m.material as THREE.Material, geos: [] });
    groups.get(key)!.geos.push(g);
    drop.push(m);
    g = g as THREE.BufferGeometry;
  });
  drop.forEach((m) => m.parent?.remove(m));
  groups.forEach(({ mat, geos }) => {
    const g = geos.length > 1 ? mergeGeometries(geos, false) : geos[0];
    if (g) root.add(new THREE.Mesh(g, mat));
  });
  return root;
}

const cache = new Map<string, THREE.Group>();
export function model(id: string): THREE.Group {
  if (!cache.has(id)) {
    seed = [...id].reduce((s, ch) => s + ch.charCodeAt(0) * 31, 7);
    const g = merge((BUILD[id] || BUILD.amber)());
    const box = new THREE.Box3().setFromObject(g);
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const wrap = new THREE.Group();
    g.position.sub(c.multiplyScalar(1));
    wrap.add(g);
    wrap.scale.setScalar(1 / Math.max(size.x, size.y, size.z * 0.8));
    cache.set(id, wrap);
  }
  return cache.get(id)!.clone();
}
export const MODEL_IDS = Object.keys(BUILD);
