/**
 * Ehab Jasser — the 3D scene of the product stage (three.js, loaded only on
 * product pages that use the stage). Realistic note objects orbit the bottle
 * photo, the cap is a real 3D cylinder that unscrews when the bottle is tapped,
 * and a scent plume rises from the spray head while it is open.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { model } from './models';
import type { BottleData } from './bottle';
import type { StageNote } from './noteMatch';

type Item = { id: string; ring: number; phase: number; label: boolean; spin: number; bob: number; delay: number; tilt: number };
const rnd = (s: number) => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function buildItems(notes: StageNote[], mobile: boolean): Item[] {
  const ids = notes.map((n) => n.id);
  const rings: string[][] = [[], [], []];
  ids.forEach((n, i) => rings[Math.min(2, Math.floor((i * 3) / ids.length))].push(n));
  const pool = ids.length ? ids : ['spark'];
  const min = mobile ? [4, 5, 4] : [5, 6, 5];
  rings.forEach((r, i) => {
    let k = i;
    while (r.length < min[i]) r.push(pool[k++ % pool.length]);
  });
  const items: Item[] = [];
  rings.forEach((r, ri) => r.forEach((id, j) => {
    const n = items.length;
    items.push({
      id, ring: ri, phase: (j / r.length) * Math.PI * 2 + ri * 0.9, label: id !== 'spark',
      spin: (rnd(n) * 2 - 1) * 0.5, bob: rnd(n + 9) * 6.28, delay: 0.5 + n * 0.07, tilt: (rnd(n + 4) * 2 - 1) * 0.6,
    });
  }));
  return items;
}

// ---------- soft particles --------------------------------------------------
function pointsMat(color: THREE.Color) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color }, uScale: { value: 300 } },
    vertexShader: 'attribute float aSize;attribute float aAlpha;varying float vA;uniform float uScale;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=aSize*uScale/-mv.z;vA=aAlpha;gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'uniform vec3 uColor;varying float vA;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,0.,d);gl_FragColor=vec4(uColor,a*a*vA);}',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}
function cloud(n: number, color: THREE.Color) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(n), 1));
  const pts = new THREE.Points(g, pointsMat(color));
  pts.frustumCulled = false;
  return pts;
}

export interface EjStage3DProps {
  bottle: BottleData;
  notes: StageNote[];
  accent: string;
  hl: string | null;
  text: { open: string; close: string; scene: string };
}

export default function EjStage3D({ bottle: data, notes, accent, hl, text }: EjStage3DProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labels = useRef<(HTMLSpanElement | null)[]>([]);
  const hlRef = useRef<string | null>(hl);
  hlRef.current = hl;
  const toggleRef = useRef<() => void>(() => {});
  const [open, setOpen] = useState(false);
  const mobile = typeof window !== 'undefined' && window.innerWidth < 768;
  const items = useMemo(() => buildItems(notes, mobile), [notes, mobile]);
  const names = useMemo(() => Object.fromEntries(notes.map((n) => [n.id, n.label])), [notes]);
  const cap = data.cap ? { ...data.cap, w: data.w, h: data.h } : undefined;

  useEffect(() => {
    const stage = stageRef.current!, canvas = canvasRef.current!;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let dead = false;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.1;
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.fog = new THREE.Fog(0x0e0b09, 9, 17);
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
    const DIST = 11.5;
    const acc = new THREE.Color(accent);

    // lights: warm spot from above (matches the CSS beam), key from the front, accent rim from behind
    scene.add(new THREE.AmbientLight(0xffe9cf, 0.35));
    const spot = new THREE.SpotLight(0xffe2b8, 120, 30, 0.42, 0.6, 1.6);
    spot.position.set(0, 9, 3); scene.add(spot, spot.target);
    const key = new THREE.DirectionalLight(0xfff3e2, 1.4); key.position.set(3, 2.5, 7); scene.add(key);
    const rim = new THREE.DirectionalLight(acc, 3.2); rim.position.set(-4, 2, -6); scene.add(rim);
    const rim2 = new THREE.DirectionalLight(0xffd9a0, 1.6); rim2.position.set(5, -1, -5); scene.add(rim2);

    const world = new THREE.Group(); scene.add(world);
    const BH = mobile ? 2.6 : 3.45;

    // ---- bottle (photo body + 3D cap) ----
    const bottle = new THREE.Group(); world.add(bottle);
        const capGroup = new THREE.Group();
    let capR = 0.25, capH = 0.8, capBase = new THREE.Vector3(), nozzle = new THREE.Vector3();
    const disposables: { dispose: () => void }[] = [];
    let bottleW = BH * 0.45;
    {
      const s = BH / data.h; bottleW = data.w * s;
      const bodyTex = new THREE.CanvasTexture(data.body); bodyTex.colorSpace = THREE.SRGBColorSpace; bodyTex.anisotropy = 4;
      const body = new THREE.Mesh(new THREE.PlaneGeometry(bottleW, BH),
        new THREE.MeshBasicMaterial({ map: bodyTex, transparent: true, alphaTest: 0.02, toneMapped: false, fog: false }));
      body.renderOrder = 2; bottle.add(body);
      // soft reflection
      const grad = document.createElement('canvas'); grad.width = 2; grad.height = 128;
      const gx = grad.getContext('2d')!; const lg = gx.createLinearGradient(0, 128, 0, 0);
      lg.addColorStop(0, '#fff'); lg.addColorStop(0.3, '#000'); gx.fillStyle = lg; gx.fillRect(0, 0, 2, 128);
      const ref = new THREE.Mesh(body.geometry, new THREE.MeshBasicMaterial({ map: bodyTex, alphaMap: new THREE.CanvasTexture(grad), transparent: true, opacity: 0.2, toneMapped: false, fog: false, depthWrite: false }));
      ref.scale.y = -1; ref.position.y = -BH - 0.02; bottle.add(ref);
    }
    if (cap) {
      const s = BH / cap.h;
      // cap
      capR = (cap.cw / 2) * s; capH = (cap.bot - cap.top) * s;
      const cx = (cap.cx * cap.w - cap.w / 2) * s;
      const cy = BH / 2 - ((cap.top + cap.bot) / 2) * s;
      capBase.set(cx, BH / 2 - cap.bot * s, 0);
      const capTex = new THREE.CanvasTexture(cap.texture); capTex.colorSpace = THREE.SRGBColorSpace;
      capTex.wrapS = THREE.MirroredRepeatWrapping; capTex.repeat.set(2, 1); capTex.offset.set(0.5, 0); capTex.anisotropy = 4;
      const light = new THREE.Color(cap.color).getHSL({ h: 0, s: 0, l: 0 }).l > 0.7;
      const side = new THREE.MeshStandardMaterial({ map: capTex, metalness: light ? 0.05 : 0.45, roughness: light ? 0.45 : 0.34, envMapIntensity: 1.6, fog: false });
      const top = new THREE.MeshStandardMaterial({ color: cap.color, metalness: light ? 0.05 : 0.8, roughness: 0.28, envMapIntensity: 1.2, fog: false });
      const bottom = new THREE.MeshStandardMaterial({ color: 0x0c0a08, roughness: 0.8, fog: false });
      const capMesh = new THREE.Mesh(new THREE.CylinderGeometry(capR, capR, capH, 72, 1), [side, top, bottom]);
      capMesh.name = 'cap'; capGroup.add(capMesh);
      capGroup.position.set(cx, cy, 0); bottle.add(capGroup);
      // spray pump hidden under the cap: a gold crimp collar and a wide actuator with a nozzle
      const gold = new THREE.MeshStandardMaterial({ color: 0xcfa75e, metalness: 0.92, roughness: 0.26, envMapIntensity: 1.4, fog: false });
      // spray head matches the cap: black caps → black, white caps → satin silver, others → the cap's metal
      const capL = new THREE.Color(cap.color).getHSL({ h: 0, s: 0, l: 0 }).l;
      const black = capL < 0.12;
      const actColor = black ? 0x151515 : capL > 0.72 ? 0xd9d6d0 : new THREE.Color(cap.color).offsetHSL(0, 0.08, Math.max(0.12, 0.5 - capL)).getHex();
      const actMat = new THREE.MeshStandardMaterial({ color: actColor, metalness: black ? 0.5 : 0.85, roughness: 0.28, envMapIntensity: 1.4, fog: false });
      void gold;
      const crimpH = capH * 0.2;
      const crimp = new THREE.Mesh(new THREE.CylinderGeometry(capR * 0.86, capR * 0.9, crimpH, 64), gold);
      crimp.position.set(cx, capBase.y + crimpH / 2, 0);
      const ridges = new THREE.Mesh(new THREE.CylinderGeometry(capR * 0.875, capR * 0.875, crimpH * 0.5, 64, 1, true), new THREE.MeshStandardMaterial({ color: 0xb8924c, metalness: 0.9, roughness: 0.4, fog: false }));
      ridges.position.copy(crimp.position);
      const stemH = capH * 0.07;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(capR * 0.22, capR * 0.22, stemH, 32), gold);
      stem.position.set(cx, capBase.y + crimpH + stemH / 2, 0);
      const actH = capH * 0.42;
      const act = new THREE.Mesh(new THREE.CylinderGeometry(capR * 0.6, capR * 0.64, actH, 64), actMat);
      const actY = capBase.y + crimpH + stemH + actH / 2;
      act.position.set(cx, actY, 0);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(capR * 0.6, 48, 12, 0, Math.PI * 2, 0, Math.PI * 0.12), actMat);
      dome.position.set(cx, actY + actH / 2 - capR * 0.6 * Math.cos(Math.PI * 0.12), 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(capR * 0.065, capR * 0.02, 10, 24), gold);
      ring.position.set(cx, actY + actH * 0.18, capR * 0.6);
      const hole = new THREE.Mesh(new THREE.CircleGeometry(capR * 0.05, 20), new THREE.MeshBasicMaterial({ color: 0x0a0705, fog: false }));
      hole.position.set(cx, actY + actH * 0.18, capR * 0.601);
      bottle.add(crimp, ridges, stem, act, dome, ring, hole);
      nozzle.set(cx, capBase.y + crimpH + stemH + actH * 0.68, capR * 0.62);
    }


    // ---- notes ----
    const ringGroups = [0, 1, 2].map(() => { const g = new THREE.Group(); world.add(g); return g; });
    const RING = [
      { y: -0.32, r: 0.86, speed: 0.22, tilt: 0.34, size: 0.92 },
      { y: 0.03, r: 1.0, speed: -0.16, tilt: 0.24, size: 1.05 },
      { y: 0.35, r: 0.9, speed: 0.12, tilt: 0.4, size: 0.95 },
    ];
    RING.forEach((r, i) => { ringGroups[i].position.y = -r.y * BH; ringGroups[i].rotation.x = r.tilt; });
    const sparkTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!;
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.25, 'rgba(255,226,170,.9)'); g.addColorStop(1, 'rgba(255,200,120,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
    })();
    const nodes = items.map((it) => {
      const holder = new THREE.Group();
      const n = { holder, obj: new THREE.Object3D() as THREE.Object3D };
      if (it.id === 'spark') {
        n.obj = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
        n.obj.scale.setScalar(0.5); holder.add(n.obj);
      } else {
        holder.add(n.obj);
        n.obj.add(model(it.id));
      }
      holder.scale.setScalar(0.001); ringGroups[it.ring].add(holder);
      return n;
    });

    // ---- dust + scent plume ----
    const dust = cloud(mobile ? 160 : 300, new THREE.Color(0xffd7a0));
    const dP = dust.geometry.attributes.position.array as Float32Array, dS = dust.geometry.attributes.aSize.array as Float32Array, dA = dust.geometry.attributes.aAlpha.array as Float32Array;
    const dSeed = Array.from({ length: dS.length }, (_, i) => ({ x: (rnd(i + 1) - 0.5) * 13, y: (rnd(i + 2) - 0.5) * 8, z: -5 + rnd(i + 3) * 8, v: 0.05 + rnd(i + 4) * 0.12, ph: rnd(i + 5) * 6.28, s: 0.6 + rnd(i + 6) * 1.8 }));
    scene.add(dust);
    const PN = 260;
    const plume = cloud(PN, acc.clone().lerp(new THREE.Color(0xfff1d6), 0.55));
    const pP = plume.geometry.attributes.position.array as Float32Array, pS = plume.geometry.attributes.aSize.array as Float32Array, pA = plume.geometry.attributes.aAlpha.array as Float32Array;
    const parts = Array.from({ length: PN }, () => ({ life: 0, age: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ph: 0 }));
    let emitAcc = 0, pi = 0;
    bottle.add(plume);

    // ---- sizing ----
    let W = 0, H = 0, visH = 0, visW = 0, R = 2.4, itemSize = 0.62;
    const size = () => {
      const r = stage.getBoundingClientRect(); W = r.width; H = r.height;
      renderer.setSize(W, H, false);
      camera.aspect = W / H; camera.updateProjectionMatrix();
      visH = 2 * DIST * Math.tan(THREE.MathUtils.degToRad(16)); visW = visH * camera.aspect;
      R = mobile ? Math.min(visW * 0.47, 1.5) : Math.min(visW * 0.36, 2.7);
      itemSize = mobile ? 0.5 : 0.82;
      world.position.y = visH * (0.5 - (mobile ? 0.36 : 0.47));
      (dust.material as THREE.ShaderMaterial).uniforms.uScale.value = H * renderer.getPixelRatio() * 0.9;
      (plume.material as THREE.ShaderMaterial).uniforms.uScale.value = H * renderer.getPixelRatio() * 0.9;
      stage.style.setProperty('--cy', `${(mobile ? 0.36 : 0.47) * 100}%`);
      stage.style.setProperty('--bhp', `${(BH / visH) * H}px`);
    };
    size();

    // ---- interaction ----
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    let capT = 0, capTarget = 0;
    const toggle = () => { if (!cap) return; capTarget = capTarget ? 0 : 1; setOpen(!!capTarget); };
    toggleRef.current = toggle;
    const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
    const hitBottle = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      return ray.intersectObjects(bottle.children.filter((o) => o !== plume), true).length > 0;
    };
    let hover = -1;
    const hitNote = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(ringGroups, true)[0];
      if (!hit) return -1;
      let o: THREE.Object3D | null = hit.object;
      while (o && !nodes.some((n) => n.holder === o)) o = o.parent;
      return o ? nodes.findIndex((n) => n.holder === o) : -1;
    };
    let down: { x: number; y: number } | null = null;
    const onMove = (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      mouse.tx = ((e.clientX - r.left) / r.width) * 2 - 1; mouse.ty = ((e.clientY - r.top) / r.height) * 2 - 1;
      hover = hitNote(e);
      if (e.pointerType === 'mouse') canvas.style.cursor = hover >= 0 || (cap && hitBottle(e)) ? 'pointer' : '';
    };
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
    const onUp = (e: PointerEvent) => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8) {
        const n = hitNote(e);
        if (n >= 0 && e.pointerType !== 'mouse') hover = n === hover ? -1 : n; // tap shows the name on phones
        else if (n < 0 && hitBottle(e)) toggle();
      }
      down = null;
    };
    const onLeave = () => { mouse.tx = 0; mouse.ty = 0; hover = -1; };
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerup', onUp);
    stage.addEventListener('pointerleave', onLeave);

    // ---- loop ----
    const clock = new THREE.Clock();
    let t = 0, slow = 1, openAmt = 0;
    const v = new THREE.Vector3();
    const depths = new Float32Array(items.length), lx = new Float32Array(items.length), ly = new Float32Array(items.length);
    const frame = () => {
      const dt = Math.min(0.1, clock.getDelta());
      t += reduce ? 0 : dt;
      mouse.x += (mouse.tx - mouse.x) * 0.045; mouse.y += (mouse.ty - mouse.y) * 0.045;
      slow += ((hlRef.current || hover >= 0 ? 0.15 : 1) - slow) * 0.05;
      capT += THREE.MathUtils.clamp(capTarget - capT, -dt / (reduce ? 0.3 : 1.5), dt / (reduce ? 0.3 : 1.5));
      openAmt += ((capT > 0.85 ? 1 : 0) - openAmt) * 0.03;
      const sp = clamp01(-stage.getBoundingClientRect().top / H);

      camera.position.set(mouse.x * 1.1, -mouse.y * 0.7 + 0.25, DIST + sp * 3);
      camera.lookAt(0, world.position.y * 0.2, 0);

      // bottle rise + float
      const rise = reduce ? 1 : ease((t - 0.2) / 1.8);
      bottle.position.y = (1 - rise) * -1.2 + Math.sin(t * 1.05) * 0.05;
      bottle.scale.setScalar(0.94 + 0.06 * rise);

      // cap: unscrew (spin + thread lift), then lift away and tilt — reversed to screw back on
      if (cap) {
        const a = smooth(0, 0.5, capT), b = smooth(0.35, 1, capT);
        const cm = capGroup.children[0];
        cm.rotation.y = -a * Math.PI * 0.85;
        capGroup.position.y = BH / 2 - ((cap.top + cap.bot) / 2) * (BH / cap.h) + a * capH * 0.12 + b * capH * (mobile ? 0.62 : 0.8) + b * Math.sin(t * 1.3) * 0.025;
        capGroup.position.x = capBase.x + b * capR * (mobile ? 1.5 : 1.35);
        capGroup.position.z = b * capR * 0.6;
        capGroup.rotation.z = -b * 0.2;
        capGroup.rotation.x = b * 0.1;
      }

      // notes
      const hl = hlRef.current;
      items.forEach((it, i) => {
        const ring = RING[it.ring], n = nodes[i];
        const e = reduce ? 1 : ease((t - it.delay) / 2);
        const rr = R * ring.r * (1 + sp * 0.4) * (1 + (1 - e) * 2.2) * (1 + openAmt * 0.12);
        const a = it.phase + t * ring.speed * slow * (1 + openAmt * 0.6) + (1 - e) * 2.6 * Math.sign(ring.speed);
        n.holder.position.set(Math.sin(a) * rr, Math.sin(t * 1.1 + it.bob) * 0.08, Math.cos(a) * rr);
        const on = hl === it.id || hover === i;
        const sc = itemSize * ring.size * (on ? 1.5 : hl ? 0.78 : 1) * (0.2 + 0.8 * e);
        n.holder.scale.setScalar(THREE.MathUtils.lerp(n.holder.scale.x || sc, sc, 0.12));
        if (it.id !== 'spark') {
          n.obj.rotation.y = it.spin * t * 0.9 + Math.sin(t * 0.35 + it.bob) * 0.8;
          n.obj.rotation.x = it.tilt + Math.sin(t * 0.45 + it.bob) * 0.3 - ring.tilt;
          n.obj.rotation.z = Math.sin(t * 0.3 + it.bob) * 0.25;
        }
        // label position (shown only for the hovered note, or the front-most copy of a highlighted one)
        n.holder.getWorldPosition(v);
        depths[i] = v.z / (rr || 1);
        v.project(camera);
        lx[i] = (v.x * 0.5 + 0.5) * W; ly[i] = (-v.y * 0.5 + 0.5) * H + itemSize * ring.size * (H / visH) * 0.62;
      });

      let best = -1;
      if (hl) items.forEach((it, i) => { if (it.id === hl && (best < 0 || depths[i] > depths[best])) best = i; });
      items.forEach((_, i) => {
        const lab = labels.current[i];
        if (!lab) return;
        const show = i === hover || i === best;
        lab.style.transform = `translate3d(${lx[i].toFixed(1)}px,${ly[i].toFixed(1)}px,0) translateX(-50%)`;
        lab.classList.toggle('on', show);
      });

      // dust
      for (let i = 0; i < dSeed.length; i++) {
        const d = dSeed[i];
        const y = ((d.y + t * d.v + 4) % 8 + 8) % 8 - 4;
        dP[i * 3] = d.x + Math.sin(t * 0.4 + d.ph) * 0.15; dP[i * 3 + 1] = y; dP[i * 3 + 2] = d.z;
        dS[i] = d.s * 0.05; dA[i] = (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.7 + d.ph))) * 0.75;
      }
      dust.geometry.attributes.position.needsUpdate = true; dust.geometry.attributes.aAlpha.needsUpdate = true; dust.geometry.attributes.aSize.needsUpdate = true;

      // scent plume from the nozzle while open
      if (cap && !reduce) {
        emitAcc += capT > 0.8 ? dt * 70 : 0;
        while (emitAcc >= 1) {
          emitAcc -= 1; const q = parts[pi++ % PN];
          q.age = 0; q.life = 2.4 + Math.random() * 1.8; q.x = nozzle.x; q.y = nozzle.y; q.z = nozzle.z;
          q.vx = (Math.random() - 0.5) * 0.25; q.vy = 0.45 + Math.random() * 0.5; q.vz = 0.25 + Math.random() * 0.35; q.ph = Math.random() * 6.28;
        }
        for (let i = 0; i < PN; i++) {
          const q = parts[i];
          if (q.age < q.life) {
            q.age += dt; q.x += (q.vx + Math.sin(q.age * 2.2 + q.ph) * 0.22) * dt; q.y += q.vy * dt; q.z += q.vz * dt;
            const k = q.age / q.life;
            pP[i * 3] = q.x; pP[i * 3 + 1] = q.y; pP[i * 3 + 2] = q.z; pS[i] = 0.05 + k * 0.32; pA[i] = Math.sin(Math.PI * k) * 0.55;
          } else pA[i] = 0;
        }
        plume.geometry.attributes.position.needsUpdate = true; plume.geometry.attributes.aAlpha.needsUpdate = true; plume.geometry.attributes.aSize.needsUpdate = true;
      }

      renderer.render(scene, camera);
    };

    let running = false;
    const start = () => { if (!running) { running = true; clock.getDelta(); renderer.setAnimationLoop(frame); } };
    const stop = () => { running = false; renderer.setAnimationLoop(null); };
    const io = new IntersectionObserver(([en]) => (en.isIntersecting ? start() : stop()));
    io.observe(stage);
    start();
    const onResize = () => size();
    window.addEventListener('resize', onResize);

    return () => {
      dead = true; stop(); io.disconnect(); window.removeEventListener('resize', onResize);
      canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp); stage.removeEventListener('pointerleave', onLeave);
      disposables.forEach((d) => d.dispose());
      env.dispose(); pmrem.dispose(); renderer.dispose();
    };
  }, [items, mobile, data, accent]);

  return (
    <div className="ej-stage__scene" ref={stageRef}>
      <div className="ej-stage__halo" aria-hidden="true" />
      <canvas className="ej-stage__canvas" ref={canvasRef} aria-label={text.scene} role="img" />
      <div className="ej-stage__labels" aria-hidden="true">
        {items.map((it, i) => (it.label ? <span key={i} ref={(el) => { labels.current[i] = el; }}>{names[it.id]}</span> : null))}
      </div>
      {cap && (
        <button type="button" className={`ej-stage__hint${open ? ' is-open' : ''}`} onClick={() => toggleRef.current()}>
          <i aria-hidden="true" />{open ? text.close : text.open}
        </button>
      )}
    </div>
  );
}
