import * as THREE from 'three';
import { M, std } from '../core/materials.js';
import { DEG, V3, lerp } from '../core/utils.js';
import {
  FONT_D,
  FONT_M,
  FONT_S,
  box,
  canvasTex,
  cyl,
  dotTex,
  face,
  mergedBoxes,
  mergedCyl,
  mesh,
  rbox,
  silk,
  tube,
  txt,
} from '../core/helpers.js';

/* ============================== COMPONENT MODELS (mm units) ============================== */
const BAND = {
  k: '#141414',
  n: '#6b3a1e',
  r: '#c62a1f',
  o: '#e46b14',
  y: '#e9c61a',
  g: '#2c8a3b',
  b: '#2050b5',
  v: '#7a3fb0',
  a: '#8a8a8a',
  w: '#eeeeee',
  G: '#c9a04a',
  S: '#c0c4c8',
};
const bandMats = {};
const bandMat = (k) =>
  bandMats[k] ||
  (bandMats[k] = std(
    new THREE.Color(BAND[k]).getHex(),
    k === 'G' || k === 'S' ? 0.3 : 0.5,
    k === 'G' || k === 'S' ? 0.9 : 0,
  ));
function G(name) {
  const g = new THREE.Group();
  g.name = name || '';
  g.userData = { anchors: {}, terms: [], fx: {} };
  return g;
}
function term(g, name, x, y, z) {
  g.userData.terms.push([name, V3(x, y, z)]);
}

/* ---------- pin rows ---------- */
function headerMale(n, pitch = 2.54, up = 6, down = 3, parent, x0 = 0, y0 = 0, z0 = 0, axis = 'x') {
  const L = n * pitch;
  const strip =
    axis === 'x'
      ? box(L, 2.5, 2.5, M.black, x0, y0 + 1.25, z0, parent)
      : box(2.5, 2.5, L, M.black, x0, y0 + 1.25, z0, parent);
  const pins = [];
  for (let i = 0; i < n; i++) {
    const o = -L / 2 + pitch / 2 + i * pitch;
    const px = axis === 'x' ? x0 + o : x0,
      pz = axis === 'x' ? z0 : z0 + o;
    pins.push([0.64, up + down + 2.5, 0.64, px, y0 + (up - down + 2.5) / 2, pz]);
  }
  mergedBoxes(pins, M.gold, parent);
  return strip;
}
function headerFemale(n, parent, x0, y0, z0, h = 8.5) {
  const L = n * 2.54;
  const b = box(L, h, 2.54, M.black, x0, y0 + h / 2, z0, parent);
  const holes = silk(
    L,
    2.54,
    y0 + h + 0.02,
    (g, s, X, Z) => {
      for (let i = 0; i < n; i++) {
        g.fillStyle = '#050505';
        const cx = X(-L / 2 + 1.27 + i * 2.54);
        g.fillRect(cx - 0.5 * s, Z(-0.5), s, s);
      }
    },
    { ppm: 20 },
  );
  parent.add(holes);
  return b;
}
/* generic legs going down from points */
function legs(list, parent, mat = M.tin) {
  return mergedBoxes(
    list.map(([x, y0, y1, z, t = 0.5]) => [t, y1 - y0, t, x, (y0 + y1) / 2, z]),
    mat,
    parent,
  );
}

/* ---------- 18650 LiFePO4 cell (lying along z, + at +z) ---------- */
let _cellTex;
function cellTex() {
  if (_cellTex) return _cellTex;
  _cellTex = canvasTex(512, 1024, (g, W, H) => {
    const gr = g.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0, '#2389c7');
    gr.addColorStop(0.5, '#2f9fd8');
    gr.addColorStop(1, '#2389c7');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.18)';
    g.fillRect(0, 0, W, 26);
    g.fillRect(0, H - 26, W, 26);
    for (const off of [0, 0.5]) {
      g.save();
      g.translate(W * (0.25 + off), H / 2);
      g.rotate(Math.PI / 2);
      txt(g, 'IFR18650', -250, -40, 64, '#ffffff', 'left', FONT_D, 800);
      txt(g, 'LiFePO4  3.2 V  1500 mAh', -250, 26, 34, '#e6f4ff', 'left', FONT_M, 500);
      txt(g, '+', 330, -8, 90, '#ffffff', 'center', FONT_S, 600);
      txt(g, 'RECHARGEABLE · DO NOT SHORT', -250, 74, 20, 'rgba(255,255,255,.7)', 'left', FONT_M, 400);
      g.restore();
    }
  });
  return _cellTex;
}
function buildCell(flip = false) {
  const g = G('cell');
  const R = 9,
    L = 65;
  const wrapMat = new THREE.MeshPhysicalMaterial({
    map: cellTex(),
    roughness: 0.32,
    clearcoat: 0.7,
    clearcoatRoughness: 0.25,
  });
  const body = new THREE.Group();
  g.add(body);
  const wrap = mesh(new THREE.CylinderGeometry(R, R, L - 1.6, 40, 1, true), wrapMat, 0, 0, 0, body);
  wrap.rotation.x = Math.PI / 2;
  const capN = cyl(R - 0.3, R - 0.3, 0.8, M.steel, 0, 0, -L / 2 + 0.4, body, 40);
  capN.rotation.x = Math.PI / 2;
  const capP = cyl(R - 0.3, R - 0.3, 0.8, M.steel, 0, 0, L / 2 - 0.4, body, 40);
  capP.rotation.x = Math.PI / 2;
  const ring = mesh(new THREE.RingGeometry(3.8, R - 0.5, 40), M.ivory, 0, 0, L / 2 + 0.02, body);
  const nub = cyl(3.3, 3.3, 1.2, M.steel, 0, 0, L / 2 + 0.6, body, 28);
  nub.rotation.x = Math.PI / 2;
  // inner charge core used by demos
  const core = mesh(
    new THREE.CylinderGeometry(R * 0.55, R * 0.55, L - 6, 24),
    new THREE.MeshBasicMaterial({ color: 0x3ddc84, transparent: true, opacity: 0 }),
    0,
    0,
    0,
    body,
  );
  core.rotation.x = Math.PI / 2;
  core.castShadow = false;
  g.userData.fx.core = core;
  g.userData.fx.wrap = wrapMat;
  body.position.y = R;
  if (flip) body.rotation.y = Math.PI;
  const pz = flip ? -1 : 1;
  g.userData.anchors = {
    pos: V3(0, R, pz * (L / 2 + 1)),
    neg: V3(0, R, (-pz * L) / 2),
    top: V3(0, 2 * R, 0),
  };
  term(g, '+ (positive)', 0, R, pz * (L / 2 + 1.2));
  term(g, '− (negative)', 0, R, -pz * (L / 2 + 0.2));
  return g;
}

/* ---------- 4S holder (one piece), cells along z, pitch 20 ---------- */
function buildHolder(withCells = false) {
  const g = G('holder');
  const W = 82,
    D = 78;
  box(W, 2, D, M.black, 0, 1, 0, g);
  for (const x of [-41, -21, -1, 19, 39].map((v) => v + 1)) box(1.6, 8, D - 6, M.black, x, 5, 0, g);
  box(W, 16, 2.4, M.black, 0, 8, -D / 2 + 1.2, g);
  box(W, 16, 2.4, M.black, 0, 8, D / 2 - 1.2, g);
  const xs = [-30, -10, 10, 30];
  xs.forEach((x, i) => {
    const flip = i % 2 === 1;
    const springZ = flip ? D / 2 - 3.2 : -D / 2 + 3.2;
    const plateZ = -springZ;
    for (let k = 0; k < 4; k++) {
      const t = mesh(
        new THREE.TorusGeometry(3.6 - k * 0.5, 0.45, 6, 18),
        M.steel,
        x,
        11,
        springZ + (flip ? -k * 0.9 : k * 0.9),
        g,
      );
    }
    const pl = box(8, 8, 0.6, M.steel, x, 11, plateZ + (flip ? 1 : -1) * 0.6, g);
  });
  // series straps on the outside of the end walls
  box(22, 3, 0.6, M.tin, -20, 15, D / 2 + 0.3, g);
  box(22, 3, 0.6, M.tin, 0, 15, -D / 2 - 0.3, g);
  box(22, 3, 0.6, M.tin, 20, 15, D / 2 + 0.3, g);
  if (withCells)
    xs.forEach((x, i) => {
      const c = buildCell(i % 2 === 1);
      c.position.set(x, 2, 0);
      g.add(c);
    });
  g.userData.cellX = xs;
  g.userData.cellY = 2;
  term(g, 'B− / pack − (cell 1 −)', -30, 14, -D / 2);
  term(g, 'B+ / pack + (cell 4 +)', 30, 14, -D / 2);
  term(g, 'B1 node', -20, 16, D / 2);
  term(g, 'B2 node', 0, 16, -D / 2);
  term(g, 'B3 node', 20, 16, D / 2);
  g.userData.anchors = { a: V3(-30, 14, -D / 2), b: V3(30, 14, -D / 2) };
  return g;
}

/* ---------- axial resistor ---------- */
function buildResistor(o = {}) {
  const { L = 6.3, r = 1.2, body = 0xd8c39a, bands = 'nkoG', raise = 1.5, span = 10.16, upright = false } = o;
  const g = G('res');
  const mat = std(body, 0.55);
  const grp = new THREE.Group();
  g.add(grp);
  const cap = mesh(new THREE.CapsuleGeometry(r, L - 2 * r, 6, 18), mat, 0, 0, 0, grp);
  cap.scale.set(1, 1, 0.98);
  const n = bands.length;
  bands.split('').forEach((k, i) => {
    const t = n === 1 ? 0 : i / (n - 1);
    const y = lerp(-L * 0.3, L * 0.3, t) + (i === n - 1 ? L * 0.06 : 0);
    cyl(r * 1.03, r * 1.03, L * 0.07, bandMat(k), 0, y, 0, grp, 18);
  });
  const lr = 0.3;
  if (!upright) {
    grp.rotation.z = Math.PI / 2;
    grp.position.y = raise + r;
    const yy = raise + r;
    mergedCyl(
      [
        [lr, span / 2 - L / 2, -(span / 2 + L / 2) / 2, yy, 0, 0, Math.PI / 2],
        [lr, span / 2 - L / 2, (span / 2 + L / 2) / 2, yy, 0, 0, Math.PI / 2],
        [lr, yy + 2.5, -span / 2, (yy - 2.5) / 2, 0],
        [lr, yy + 2.5, span / 2, (yy - 2.5) / 2, 0],
      ],
      M.tin,
      g,
      8,
    );
    g.userData.anchors = { a: V3(-span / 2, yy, 0), b: V3(span / 2, yy, 0), mid: V3(0, yy + r, 0) };
    term(g, 'lead 1', -span / 2, yy, 0);
    term(g, 'lead 2', span / 2, yy, 0);
  } else {
    grp.position.y = raise + L / 2;
    const top = raise + L + 1.2;
    mergedCyl(
      [
        [lr, raise + 2.5, 0, (raise - 2.5) / 2, 0],
        [lr, 1.2, 0, raise + L + 0.6, 0],
        [lr, 2.54, 1.27, top, 0, 0, Math.PI / 2],
        [lr, top + 2.5, 2.54, (top - 2.5) / 2, 0],
      ],
      M.tin,
      g,
      8,
    );
    g.userData.anchors = { a: V3(0, raise, 0), b: V3(2.54, top, 0), mid: V3(0, raise + L / 2, r) };
  }
  g.userData.fx.body = mat;
  return g;
}

/* ---------- capacitors ---------- */
function buildCeramic(code = '104') {
  const g = G('mlcc');
  const b = mesh(new THREE.SphereGeometry(1, 20, 14), M.ceramic, 0, 4.2, 0, g);
  b.scale.set(2.5, 2.3, 1.25);
  const f = face(
    3.2,
    1.6,
    (c, s, W, H) => txt(c, code, W / 2, H / 2, H * 0.8, '#3a2a08', 'center', FONT_M, 600),
    { ppm: 30 },
  );
  f.position.set(0, 4.4, 1.27);
  g.add(f);
  legs(
    [
      [-1.27, -3, 2.2, 0, 0.45],
      [1.27, -3, 2.2, 0, 0.45],
    ],
    g,
  );
  g.userData.anchors = { a: V3(-1.27, 1, 0), b: V3(1.27, 1, 0), mid: V3(0, 4.2, 1.4) };
  term(g, 'lead (non-polar)', -1.27, 0, 0);
  term(g, 'lead (non-polar)', 1.27, 0, 0);
  g.userData.fx.body = M.ceramic;
  return g;
}
function buildElectrolytic(r = 5, h = 16, text = '470µF 25V', sleeve = '#1f2b44') {
  const g = G('ecap');
  const tex = canvasTex(256, 256, (c, W, H) => {
    c.fillStyle = sleeve;
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#b9c2cc';
    c.fillRect(0, 0, W * 0.2, H);
    for (let i = 0; i < 6; i++) txt(c, '−', W * 0.1, 30 + i * 40, 34, '#1f2b44', 'center', FONT_S, 700);
    c.save();
    c.translate(W * 0.6, H / 2);
    c.rotate(-Math.PI / 2);
    txt(c, text, 0, 0, 30, '#e8edf3', 'center', FONT_M, 600);
    c.restore();
  });
  const mat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.35, clearcoat: 0.6 });
  const bodyM = mesh(new THREE.CylinderGeometry(r, r, h - 0.8, 32, 1, true), mat, 0, h / 2 + 0.4, 0, g);
  bodyM.rotation.y = -Math.PI / 2;
  cyl(r * 0.96, r, 0.8, M.alu, 0, h - 0.0, 0, g, 32);
  const top = silk(
    r * 2,
    r * 2,
    h + 0.41,
    (c, s, X, Z) => {
      c.strokeStyle = '#6c7177';
      c.lineWidth = s * 0.35;
      c.beginPath();
      c.moveTo(X(-r * 0.6), Z(0));
      c.lineTo(X(r * 0.6), Z(0));
      c.moveTo(X(0), Z(-r * 0.6));
      c.lineTo(X(0), Z(r * 0.6));
      c.stroke();
    },
    { ppm: 30 },
  );
  g.add(top);
  cyl(r * 0.95, r * 0.95, 0.8, M.black, 0, 0.4, 0, g, 32);
  const sp = r > 3 ? 5 : 2;
  legs(
    [
      [-sp / 2, -3, 0.1, 0, 0.55],
      [sp / 2, -3, 0.1, 0, 0.55],
    ],
    g,
  );
  g.userData.anchors = { a: V3(-sp / 2, 0, 0), b: V3(sp / 2, 0, 0), mid: V3(0, h + 0.6, 0) };
  term(g, '+ (long lead)', sp / 2, 0, 0);
  term(g, '− (stripe side)', -sp / 2, 0, 0);
  g.userData.fx.top = top;
  return g;
}

/* ---------- TO-92 ---------- */
function buildTO92(text = '2N7000', pins = ['S', 'G', 'D'], legLen = 12) {
  const g = G('to92');
  const b = mesh(
    new THREE.CylinderGeometry(2.4, 2.4, 4.8, 24, 1, false, Math.PI / 2, Math.PI),
    M.ic,
    0,
    2.4,
    0,
    g,
  );
  const f = face(
    4.8,
    4.8,
    (c, s, W, H) => {
      c.fillStyle = '#1b1b1e';
      c.fillRect(0, 0, W, H);
      const lines = text.split('\n');
      lines.forEach((l, i) =>
        txt(c, l, W / 2, H * (0.4 + i * 0.26), H * 0.17, '#cfcfcf', 'center', FONT_M, 500),
      );
    },
    { ppm: 40 },
  );
  f.position.set(0, 2.4, 0.01);
  g.add(f);
  legs(
    [
      [-1.27, -legLen, 0, 0, 0.45],
      [0, -legLen, 0, 0, 0.45],
      [1.27, -legLen, 0, 0, 0.45],
    ],
    g,
  );
  pins.forEach((p, i) => term(g, p, -1.27 + i * 1.27, -3, 0));
  g.userData.anchors = {
    p0: V3(-1.27, -2, 0),
    p1: V3(0, -2, 0),
    p2: V3(1.27, -2, 0),
    body: V3(0, 2.4, 0),
    top: V3(0, 4.8, -1),
  };
  g.userData.fx.bodyMat = b.material;
  return g;
}

/* ---------- TO-220 (standing, face +z) ---------- */
function buildTO220(text = 'IRLZ44N', pins = ['G', 'D', 'S']) {
  const g = G('to220');
  const bodyMat = M.ic.clone();
  const b = box(10.2, 9, 4.4, bodyMat, 0, 4.5, 0, g);
  const tab = box(10.2, 7.2, 1.3, M.tin, 0, 9 + 3.6 - 0.4, -2.2 + 0.65, g);
  const hole = cyl(1.8, 1.8, 1.5, M.black, 0, 12.6, -1.55, g, 18);
  hole.rotation.x = Math.PI / 2;
  const f = face(
    10.2,
    9,
    (c, s, W, H) => {
      c.fillStyle = '#1b1b1e';
      c.fillRect(0, 0, W, H);
      const l = text.split('\n');
      l.forEach((t, i) => txt(c, t, W / 2, H * (0.36 + i * 0.2), H * 0.14, '#d2d2d2', 'center', FONT_M, 600));
    },
    { ppm: 30 },
  );
  f.position.set(0, 4.5, 2.21);
  g.add(f);
  legs(
    [
      [-2.54, -13, 0, 0, 0.8],
      [0, -13, 0, 0, 0.8],
      [2.54, -13, 0, 0, 0.8],
    ],
    g,
  );
  pins.forEach((p, i) => term(g, p, -2.54 + i * 2.54, -4, 0));
  g.userData.anchors = {
    g: V3(-2.54, -3, 0),
    d: V3(0, -3, 0),
    s: V3(2.54, -3, 0),
    body: V3(0, 4.5, 2.4),
    top: V3(0, 13, 0),
  };
  g.userData.fx.bodyMat = bodyMat;
  return g;
}
function buildHeatsink() {
  const g = G('heatsink');
  box(20, 25, 1.6, M.alu, 0, 12.5, -0.8, g);
  const fins = [];
  for (let i = 0; i < 5; i++) fins.push([1.2, 25, 11, -8.8 + i * 4.4, 12.5, -6.6]);
  mergedBoxes(fins, M.alu, g);
  box(20, 2, 3, M.aluDark, 0, 24, 0.6, g); // clip
  g.userData.anchors = { top: V3(0, 26, -6), body: V3(0, 12, -6) };
  g.userData.fx.mat = M.alu;
  return g;
}

/* ---------- PC817 DIP-4 ---------- */
function buildPC817() {
  const g = G('pc817');
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xf2f2ee,
    roughness: 0.45,
    transparent: true,
    opacity: 1,
  });
  const b = box(4.6, 3.5, 6.5, bodyMat, 0, 2.15, 0, g);
  const top = silk(
    4.6,
    6.5,
    3.91,
    (c, s, X, Z, W, H) => {
      c.fillStyle = '#7b7b7b';
      c.beginPath();
      c.arc(X(-1.4), Z(-2.4), s * 0.45, 0, 7);
      c.fill();
      c.save();
      c.translate(W / 2, H / 2);
      c.rotate(Math.PI / 2);
      txt(c, 'PC817', 0, 0, s * 1.25, '#333', 'center', FONT_M, 600);
      c.restore();
    },
    { ppm: 40 },
  );
  g.add(top);
  const pins = [];
  for (const x of [-1.27, 1.27])
    for (const zs of [-1, 1]) {
      pins.push([0.5, 0.3, 1.2, x, 1.6, zs * 3.8]);
      pins.push([0.5, 4.6, 0.3, x, -0.7, zs * 4.4]);
    }
  mergedBoxes(pins, M.tin, g);
  // internals (visible during demo)
  const led = mesh(
    new THREE.SphereGeometry(0.7, 14, 10),
    new THREE.MeshBasicMaterial({ color: 0xff3a1a, transparent: true, opacity: 0 }),
    0,
    2.2,
    -1.6,
    g,
  );
  const pt = box(
    1.4,
    0.6,
    1.4,
    new THREE.MeshBasicMaterial({ color: 0x333333, transparent: true, opacity: 0 }),
    0,
    2.2,
    1.6,
    g,
  );
  const beam = mesh(
    new THREE.CylinderGeometry(0.35, 0.6, 2.4, 10),
    new THREE.MeshBasicMaterial({
      color: 0xff7a40,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    0,
    2.2,
    0,
    g,
  );
  beam.rotation.x = Math.PI / 2;
  Object.assign(g.userData.fx, { bodyMat, led, pt, beam, top });
  term(g, '1 anode (LED +)', -1.27, 0, -4.4);
  term(g, '2 cathode (LED −)', 1.27, 0, -4.4);
  term(g, '3 emitter', 1.27, 0, 4.4);
  term(g, '4 collector', -1.27, 0, 4.4);
  g.userData.anchors = {
    inA: V3(-1.27, 1, -4.6),
    inB: V3(1.27, 1, -4.6),
    outC: V3(-1.27, 1, 4.6),
    outE: V3(1.27, 1, 4.6),
    body: V3(0, 4.2, 0),
  };
  return g;
}

/* ---------- small module bits ---------- */
function smdChip(w, d, h, parent, x, y, z, legsN = 4, text) {
  box(w, h, d, M.ic, x, y + h / 2, z, parent);
  const L = [];
  for (let i = 0; i < legsN; i++) {
    const o = -w / 2 + (w / legsN) * (i + 0.5);
    L.push(
      [(w / legsN) * 0.45, 0.2, 0.9, x + o, y + 0.1, z - d / 2 - 0.3],
      [(w / legsN) * 0.45, 0.2, 0.9, x + o, y + 0.1, z + d / 2 + 0.3],
    );
  }
  mergedBoxes(L, M.tin, parent);
  if (text) {
    const t = silk(
      w,
      d,
      y + h + 0.01,
      (c, s, X, Z, W, H) =>
        txt(c, text, W / 2, H / 2, Math.min(H * 0.32, (W / text.length) * 1.3), '#a8a8a8'),
      { ppm: 40 },
    );
    parent.add(t);
  }
}
function smdPassives(parent, list, y) {
  const r = [],
    c = [];
  list.forEach(([x, z, t]) => (t === 'r' ? r : c).push([1.6, 0.5, 0.8, x, y + 0.25, z]));
  if (r.length) mergedBoxes(r, M.ic, parent);
  if (c.length) mergedBoxes(c, std(0x9a7a52, 0.5), parent);
}
function pads(parent, list, y, mat = M.tin) {
  mergedCyl(
    list.map(([x, z, r = 0.9]) => [r, 0.08, x, y + 0.04, z]),
    mat,
    parent,
    16,
  );
}

/* ---------- ESP32 DevKit V1 (30 pin) ---------- */
const ESP_L = [
  'EN',
  'VP',
  'VN',
  'D34',
  'D35',
  'D32',
  'D33',
  'D25',
  'D26',
  'D27',
  'D14',
  'D12',
  'D13',
  'GND',
  'VIN',
];
const ESP_R = [
  'D23',
  'D22',
  'TX0',
  'RX0',
  'D21',
  'D19',
  'D18',
  'D5',
  'TX2',
  'RX2',
  'D4',
  'D2',
  'D15',
  'GND',
  '3V3',
];
function buildESP32() {
  const g = G('esp32');
  const L = 51.5,
    W = 28.3,
    T = 1.6;
  box(L, T, W, M.pcbBlack, 0, T / 2, 0, g);
  const s = silk(
    L,
    W,
    T + 0.01,
    (c, s, X, Z, Wp, Hp) => {
      for (let i = 0; i < 15; i++) {
        const x = X(-17.78 + i * 2.54);
        c.fillStyle = '#d9ad57';
        c.beginPath();
        c.arc(x, Z(12.7), s * 0.75, 0, 7);
        c.fill();
        c.beginPath();
        c.arc(x, Z(-12.7), s * 0.75, 0, 7);
        c.fill();
        c.save();
        c.translate(x, Z(10.3));
        c.rotate(-Math.PI / 2);
        txt(c, ESP_L[i], 0, 0, s * 0.95, '#f2f2f2', 'center', FONT_M, 500);
        c.restore();
        c.save();
        c.translate(x, Z(-10.3));
        c.rotate(-Math.PI / 2);
        txt(c, ESP_R[i], 0, 0, s * 0.95, '#f2f2f2', 'center', FONT_M, 500);
        c.restore();
      }
      txt(c, 'ESP32 DEVKIT V1', X(12), Z(4.6), s * 1.5, '#f2f2f2', 'center', FONT_M, 600);
      txt(c, 'EN', X(19), Z(-7.6), s * 1, '#f2f2f2');
      txt(c, 'BOOT', X(19), Z(7.6), s * 1, '#f2f2f2');
    },
    { ppm: 24 },
  );
  g.add(s);
  // WROOM-32 module (antenna toward -x)
  const mx = -14.5;
  box(25.5, 0.8, 18, M.modBlack, mx, T + 0.4, 0, g);
  const ant = silk(
    6.5,
    18,
    T + 0.81,
    (c, s, X, Z) => {
      c.strokeStyle = '#d9ad57';
      c.lineWidth = s * 0.45;
      c.beginPath();
      let x = X(2.6),
        z = Z(-7.5);
      c.moveTo(x, z);
      for (let i = 0; i < 6; i++) {
        const zz = Z(-7.5 + i * 2.6);
        c.lineTo(X(-2.6), zz);
        c.lineTo(X(-2.6), zz + s * 1.3);
        c.lineTo(X(2.6), zz + s * 1.3);
        c.lineTo(X(2.6), zz + s * 2.6);
      }
      c.stroke();
    },
    { ppm: 30 },
  );
  ant.position.x = mx - 25.5 / 2 + 3.4;
  g.add(ant);
  const shieldMat = M.steel.clone();
  shieldMat.roughness = 0.38;
  box(17.6, 2.6, 16, shieldMat, mx + 3.3, T + 0.8 + 1.3, 0, g);
  const sl = silk(
    17.6,
    16,
    T + 0.8 + 2.61,
    (c, s, X, Z, Wp, Hp) => {
      txt(c, 'ESP32-WROOM-32', Wp / 2, Hp * 0.3, s * 1.45, '#3a3d42', 'center', FONT_M, 600);
      txt(c, 'ESPRESSIF', Wp / 2, Hp * 0.5, s * 1.1, '#3a3d42');
      txt(c, 'FCC ID: 2AC7Z-ESPWROOM32', Wp / 2, Hp * 0.68, s * 0.8, '#4a4d52');
    },
    { ppm: 26, rough: 0.4, metal: 0.8 },
  );
  sl.position.x = mx + 3.3;
  g.add(sl);
  // micro USB
  box(5.8, 2.6, 7.6, M.steel, L / 2 - 2.6, T + 1.3, 0, g);
  box(1, 1.4, 5.4, M.black, L / 2 + 0.25, T + 1.3, 0, g);
  // buttons
  for (const z of [-7.6, 7.6]) {
    box(3.6, 1.2, 6, M.steel, 19, T + 0.6, z, g);
    cyl(1.1, 1.1, 1, M.black, 19, T + 1.6, z, g, 12);
  }
  smdChip(6.5, 3.5, 1.6, g, 6, T, -9, 3, 'AMS1117');
  smdChip(5, 5, 0.9, g, 12, T, 3, 5, 'CP2102');
  smdPassives(
    g,
    [
      [2, 4, 'r'],
      [2, 6, 'c'],
      [4, 8, 'r'],
      [9, 9, 'c'],
      [15, -3, 'r'],
      [16, -1, 'c'],
      [-1, -6, 'c'],
      [24, 11, 'r'],
    ],
    T,
  );
  const led = box(
    1.6,
    0.7,
    0.8,
    new THREE.MeshStandardMaterial({ color: 0x661111, emissive: 0xff2a2a, emissiveIntensity: 1.5 }),
    22,
    T + 0.35,
    10.5,
    g,
  );
  const led2 = box(
    1.6,
    0.7,
    0.8,
    new THREE.MeshStandardMaterial({ color: 0x111a44, emissive: 0x2a6bff, emissiveIntensity: 0 }),
    22,
    T + 0.35,
    -10.5,
    g,
  );
  // pins (male, downward)
  const pinList = [];
  for (const z of [-12.7, 12.7]) {
    box(38.1, 2.5, 2.5, M.black, 0, -1.25, z, g);
    for (let i = 0; i < 15; i++) pinList.push([0.64, 8.6, 0.64, -17.78 + i * 2.54, -8.6 / 2 + 2, z]);
  }
  mergedBoxes(pinList, M.gold, g);
  Object.assign(g.userData.fx, { led, led2, shieldMat });
  const pinX = (i) => -17.78 + i * 2.54;
  const want = {
    VIN: 'VIN (5 V in)',
    GND: 'GND',
    D25: 'GPIO25 → charge FET opto',
    D26: 'GPIO26 → discharge FET opto',
    D27: 'GPIO27 → balance 1',
    D14: 'GPIO14 → balance 2',
    D32: 'GPIO32 → balance 3',
    D33: 'GPIO33 → balance 4',
    D34: 'GPIO34 ← reset button',
  };
  ESP_L.forEach((n, i) => {
    if (want[n] && !(n === 'GND')) term(g, want[n], pinX(i), -1, 12.7);
  });
  const wantR = {
    D21: 'GPIO21 SDA (I²C)',
    D22: 'GPIO22 SCL (I²C)',
    D4: 'GPIO4 1-Wire (DS18B20)',
    D18: 'GPIO18 → charger PWM',
    TX2: 'GPIO17 → charger enable',
    RX2: 'GPIO16 → buzzer',
    '3V3': '3V3 (+100 µF)',
  };
  ESP_R.forEach((n, i) => {
    if (wantR[n]) term(g, wantR[n], pinX(i), -1, -12.7);
  });
  term(g, 'Micro-USB (programming)', L / 2, T + 1.3, 0);
  term(g, 'PCB antenna (WiFi)', -24, T + 1, 0);
  g.userData.anchors = {
    ant: V3(-23, T + 2, 0),
    usb: V3(L / 2 + 0.5, T + 1.3, 0),
    chip: V3(mx + 3.3, T + 4, 0),
    sda: V3(pinX(4), -1, -12.7),
    scl: V3(pinX(1), -1, -12.7),
    vin: V3(pinX(14), -1, 12.7),
  };
  return g;
}

/* ---------- ADS1115 ---------- */
function buildADS1115() {
  const g = G('ads1115');
  const L = 28,
    W = 18;
  box(L, 1.6, W, M.pcbBlue, 0, 0.8, 0, g);
  const names = ['VDD', 'GND', 'SCL', 'SDA', 'ADDR', 'ALRT', 'A0', 'A1', 'A2', 'A3'];
  g.add(
    silk(
      L,
      W,
      1.61,
      (c, s, X, Z, Wp, Hp) => {
        names.forEach((n, i) => {
          const x = X(-11.43 + i * 2.54);
          c.fillStyle = '#d9ad57';
          c.beginPath();
          c.arc(x, Z(7.2), s * 0.8, 0, 7);
          c.fill();
          txt(c, n, x, Z(4.6), s * 0.8, '#fff');
        });
        txt(c, 'ADS1115', Wp / 2, Z(-6.5), s * 1.9, '#fff', 'center', FONT_M, 600);
        txt(c, '16-BIT ADC', Wp / 2, Z(-3.8), s * 1, '#cfe0ff');
        c.strokeStyle = '#fff';
        c.lineWidth = 2;
        c.beginPath();
        c.arc(X(-11), Z(-5.5), s * 1.6, 0, 7);
        c.stroke();
        c.beginPath();
        c.arc(X(11), Z(-5.5), s * 1.6, 0, 7);
        c.stroke();
      },
      { ppm: 22 },
    ),
  );
  smdChip(3, 3, 1, g, 0, 1.6, 0, 5, 'ADS');
  smdPassives(
    g,
    [
      [-5, 0, 'r'],
      [-5, 2, 'r'],
      [5, 0, 'c'],
      [5, -1.8, 'r'],
      [7, 1, 'r'],
    ],
    1.6,
  );
  headerMale(10, 2.54, 1, 6, g, 0, -2.5, 7.2);
  names.forEach((n, i) => {
    if (['SCL', 'SDA', 'A0', 'A1', 'A2', 'A3', 'ADDR', 'VDD'].includes(n))
      term(
        g,
        n +
          (n === 'ADDR'
            ? ' → GND (0x48)'
            : n === 'VDD'
              ? ' 3.3 V'
              : n[0] === 'A'
                ? ' ← node ' + (+n[1] + 1)
                : ''),
        -11.43 + i * 2.54,
        -2,
        7.2,
      );
  });
  g.userData.anchors = {
    a0: V3(3.81, 1.6, 7.2),
    a3: V3(11.43, 1.6, 7.2),
    i2c: V3(-5.08, 1.6, 7.2),
    chip: V3(0, 3, 0),
  };
  for (let i = 0; i < 4; i++) g.userData.anchors['a' + i] = V3(3.81 + i * 2.54, 1.7, 7.2);
  return g;
}

/* ---------- INA226 + R010 shunt ---------- */
function buildINA226() {
  const g = G('ina226');
  const L = 23,
    W = 23;
  box(L, 1.6, W, M.pcbPurple, 0, 0.8, 0, g);
  const names = ['VCC', 'GND', 'SCL', 'SDA', 'ALE', 'VBS', 'IN−', 'IN+'];
  g.add(
    silk(
      L,
      W,
      1.61,
      (c, s, X, Z, Wp, Hp) => {
        names.forEach((n, i) => {
          const x = X(-8.89 + i * 2.54);
          c.fillStyle = '#d9ad57';
          c.beginPath();
          c.arc(x, Z(9.2), s * 0.8, 0, 7);
          c.fill();
          txt(c, n, x, Z(6.8), s * 0.75, '#fff');
        });
        txt(c, 'INA226', X(-4), Z(-8), s * 1.8, '#fff', 'center', FONT_M, 600);
        txt(c, 'IN+', X(8.5), Z(-1.5), s * 0.9, '#fff');
        txt(c, 'IN−', X(-0.8), Z(-1.5), s * 0.9, '#fff');
      },
      { ppm: 22 },
    ),
  );
  smdChip(3, 3, 1, g, -4, 1.6, -3, 5, '226');
  // shunt 2512
  box(6.3, 0.7, 3.2, M.ic, 4, 1.6 + 0.35, -5.5, g);
  box(1.1, 0.75, 3.2, M.tin, 4 - 2.6, 1.6 + 0.37, -5.5, g);
  box(1.1, 0.75, 3.2, M.tin, 4 + 2.6, 1.6 + 0.37, -5.5, g);
  g.add(
    (() => {
      const t = silk(
        4,
        3.2,
        2.32,
        (c, s, X, Z, Wp, Hp) => txt(c, 'R010', Wp / 2, Hp / 2, Hp * 0.55, '#e6e6e6', 'center', FONT_M, 600),
        { ppm: 40 },
      );
      t.position.set(4, 0, -5.5);
      return t;
    })(),
  );
  pads(
    g,
    [
      [-1.5, 1, 1.2],
      [9, 1, 1.2],
    ],
    1.6,
  );
  smdPassives(
    g,
    [
      [-8, -2, 'c'],
      [-8, 0, 'r'],
      [0, 2.4, 'r'],
    ],
    1.6,
  );
  headerMale(8, 2.54, 1, 6, g, 0, -2.5, 9.2);
  names.forEach((n, i) => {
    if (['SCL', 'SDA', 'IN−', 'IN+', 'VCC', 'VBS'].includes(n))
      term(
        g,
        n === 'IN+' ? 'IN+ (from fuse)' : n === 'IN−' ? 'IN− (to load P+)' : n,
        -8.89 + i * 2.54,
        -2,
        9.2,
      );
  });
  term(g, 'R010 shunt (10 mΩ)', 4, 2.6, -5.5);
  g.userData.anchors = {
    shA: V3(0.4, 2.2, -5.5),
    shB: V3(7.6, 2.2, -5.5),
    i2c: V3(-3.81, 1.6, 9.2),
    chip: V3(-4, 3, -3),
  };
  return g;
}

/* ---------- stand-alone 10 mΩ shunt (metal strip, 2 W) ---------- */
function buildShunt() {
  const g = G('shunt');
  const shape = new THREE.Shape();
  shape.moveTo(-8, 0);
  shape.lineTo(-8, 6);
  shape.lineTo(8, 6);
  shape.lineTo(8, 0);
  shape.lineTo(6.6, 0);
  shape.lineTo(6.6, 4.6);
  shape.lineTo(-6.6, 4.6);
  shape.lineTo(-6.6, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 2.5, bevelEnabled: false });
  geo.translate(0, 0, -1.25);
  const strip = mesh(geo, M.copper, 0, 0, 0, g);
  const alloy = box(8, 1.45, 2.6, std(0x9b9a92, 0.35, 0.9), 0, 5.3, 0, g);
  const f = face(
    8,
    1.3,
    (c, s, W, H) => txt(c, 'R010 2W', W / 2, H / 2, H * 0.7, '#222', 'center', FONT_M, 600),
    { ppm: 40 },
  );
  f.position.set(0, 5.3, 1.32);
  g.add(f);
  legs(
    [
      [-7.3, -4, 0, 0, 1.3],
      [7.3, -4, 0, 0, 1.3],
    ],
    g,
    M.copper,
  );
  g.userData.anchors = { a: V3(-7.3, 3, 0), b: V3(7.3, 3, 0), mid: V3(0, 6.5, 0) };
  term(g, 'IN+ (current in)', -7.3, -1, 0);
  term(g, 'IN− (current out)', 7.3, -1, 0);
  term(g, 'Kelvin sense pads', 0, 6.2, 0);
  g.userData.fx.alloy = alloy;
  return g;
}

/* ---------- DS18B20 (TO-92) ---------- */
const buildDS18B20 = () => {
  const g = buildTO92('DALLAS\n18B20', ['GND', 'DQ', 'VDD'], 10);
  g.name = 'ds18b20';
  return g;
};

/* ---------- XL4015 CC-CV module ---------- */
let _toroidTex;
function buildXL4015() {
  const g = G('xl4015');
  const L = 54,
    W = 23.5;
  box(L, 1.6, W, M.pcbBlue, 0, 0.8, 0, g);
  g.add(
    silk(
      L,
      W,
      1.61,
      (c, s, X, Z, Wp, Hp) => {
        txt(c, 'IN+', X(-23.5), Z(-7.5), s * 1.1, '#fff');
        txt(c, 'IN−', X(-23.5), Z(7.5), s * 1.1, '#fff');
        txt(c, 'OUT+', X(23), Z(-7.5), s * 1.1, '#fff');
        txt(c, 'OUT−', X(23), Z(7.5), s * 1.1, '#fff');
        txt(c, 'XL4015', X(-16), Z(9.6), s * 1.3, '#fff', 'center', FONT_M, 600);
        txt(c, 'CV', X(17.5), Z(-10.4), s * 0.9, '#fff');
        txt(c, 'CC', X(17.5), Z(10.4), s * 0.9, '#fff');
      },
      { ppm: 18 },
    ),
  );
  pads(
    g,
    [
      [-24.5, -4.5, 1.5],
      [-24.5, 4.5, 1.5],
      [24.5, -4.5, 1.5],
      [24.5, 4.5, 1.5],
    ],
    1.6,
  );
  _toroidTex =
    _toroidTex ||
    canvasTex(512, 32, (c, W, H) => {
      c.fillStyle = '#e6c449';
      c.fillRect(0, 0, W, H);
      for (let i = 0; i < 64; i++) {
        c.fillStyle = i % 2 ? '#b8672e' : '#d58542';
        c.fillRect(i * 8, 0, 6, H);
      }
    });
  _toroidTex.wrapS = THREE.RepeatWrapping;
  const tor = mesh(
    new THREE.TorusGeometry(6.4, 3, 18, 64),
    new THREE.MeshStandardMaterial({ map: _toroidTex, roughness: 0.35, metalness: 0.6 }),
    -3,
    4.8,
    0,
    g,
  );
  tor.rotation.x = Math.PI / 2;
  cyl(3.5, 3.5, 5.6, M.cream, -3, 4.4, 0, g, 24);
  const c1 = buildElectrolytic(4, 9, '220µF 35V', '#2a2d33');
  c1.position.set(-17, 1.6, -4);
  g.add(c1);
  const c2 = buildElectrolytic(4, 9, '220µF 35V', '#2a2d33');
  c2.position.set(11, 1.6, -5);
  g.add(c2);
  // XL4015 IC (TO-263) + heatsink tab
  box(9, 1.6, 8, M.ic, 11, 2.4, 6, g);
  box(9, 0.3, 3, M.tin, 11, 1.75, 10.5, g);
  const ict = silk(9, 8, 3.21, (c, s, X, Z, Wp, Hp) => txt(c, 'XL4015E1', Wp / 2, Hp / 2, s * 1.5, '#bbb'), {
    ppm: 30,
  });
  ict.position.set(11, 0, 6);
  g.add(ict);
  // two blue multi-turn trimpots
  const pots = [];
  for (const z of [-7.5, 7.5]) {
    box(9.5, 4.8, 4.8, M.blueTrim, 20, 1.6 + 2.4, z, g);
    const scr = cyl(1.2, 1.2, 1.2, M.brass, 15, 1.6 + 3.4, z, g, 14);
    scr.rotation.z = Math.PI / 2;
    pots.push(scr);
  }
  // schottky SMD + LEDs
  box(5, 2, 4, M.ic, -11, 2.6, 7, g);
  const ledR = box(
    1.6,
    0.7,
    0.8,
    new THREE.MeshStandardMaterial({ color: 0x441111, emissive: 0xff3333, emissiveIntensity: 0 }),
    4,
    1.95,
    -10,
    g,
  );
  const ledB = box(
    1.6,
    0.7,
    0.8,
    new THREE.MeshStandardMaterial({ color: 0x112244, emissive: 0x3388ff, emissiveIntensity: 0 }),
    7,
    1.95,
    -10,
    g,
  );
  smdPassives(
    g,
    [
      [-11, 0, 'r'],
      [-12, -2, 'c'],
      [2, 8, 'r'],
      [5, 8, 'r'],
      [0, -9, 'c'],
    ],
    1.6,
  );
  Object.assign(g.userData.fx, { tor, pots, ledR, ledB });
  term(g, 'IN+ (from Q3, ~19 V)', -24.5, 2, -4.5);
  term(g, 'IN−', -24.5, 2, 4.5);
  term(g, 'OUT+ (→ D1 → pack)', 24.5, 2, -4.5);
  term(g, 'OUT−', 24.5, 2, 4.5);
  term(g, 'CV trimpot (14.40 V)', 20, 7, -7.5);
  term(g, 'CC trimpot (0.75 A)', 20, 7, 7.5);
  g.userData.anchors = {
    inP: V3(-24.5, 2.2, -4.5),
    inN: V3(-24.5, 2.2, 4.5),
    outP: V3(24.5, 2.2, -4.5),
    outN: V3(24.5, 2.2, 4.5),
    ind: V3(-3, 9, 0),
    fb: V3(0, 3, 8),
  };
  return g;
}

/* ---------- MP1584 buck ---------- */
function buildMP1584() {
  const g = G('mp1584');
  const L = 22,
    W = 17;
  box(L, 1.4, W, M.pcbGreen, 0, 0.7, 0, g);
  g.add(
    silk(
      L,
      W,
      1.41,
      (c, s, X, Z, Wp, Hp) => {
        txt(c, 'IN+', X(-8), Z(-6.3), s * 0.9, '#fff');
        txt(c, 'GND', X(-8), Z(6.3), s * 0.9, '#fff');
        txt(c, 'OUT+', X(7.6), Z(-6.3), s * 0.9, '#fff');
        txt(c, 'GND', X(7.6), Z(6.3), s * 0.9, '#fff');
        txt(c, 'MP1584', Wp / 2, Z(7.4), s * 0.9, '#fff');
      },
      { ppm: 22 },
    ),
  );
  pads(
    g,
    [
      [-9.5, -6.5, 1.1],
      [-9.5, 6.5, 1.1],
      [9.5, -6.5, 1.1],
      [9.5, 6.5, 1.1],
    ],
    1.4,
  );
  rbox(6, 4.5, 6, 0.8, M.ic, -2.2, 1.4 + 2.25, 0.5, g);
  const lt = silk(
    5.6,
    5.6,
    1.4 + 4.51,
    (c, s, X, Z, Wp, Hp) => txt(c, '220', Wp / 2, Hp / 2, s * 1.6, '#888'),
    { ppm: 30 },
  );
  lt.position.set(-2.2, 0, 0.5);
  g.add(lt);
  smdChip(4, 3, 1.4, g, 5, 1.4, -2, 4, '1584');
  box(3, 1.6, 3, std(0x2a5ad6, 0.45), 5.5, 1.4 + 0.8, 4, g);
  cyl(0.9, 0.9, 0.4, M.white, 5.5, 1.4 + 1.8, 4, g, 12);
  smdPassives(
    g,
    [
      [-8, 0, 'c'],
      [-8, 2.2, 'c'],
      [8, 0, 'c'],
      [8, 2.2, 'c'],
      [1, 5, 'r'],
    ],
    1.4,
  );
  term(g, 'IN+ (pack after shunt, via rocker)', -9.5, 1.5, -6.5);
  term(g, 'GND (star point)', -9.5, 1.5, 6.5);
  term(g, 'OUT+ 5.0 V → ESP32 VIN', 9.5, 1.5, -6.5);
  g.userData.anchors = { inP: V3(-9.5, 1.6, -6.5), outP: V3(9.5, 1.6, -6.5), ind: V3(-2.2, 6, 0.5) };
  return g;
}

/* ---------- SSD1306 OLED (lying flat, display +y, header at -z) ---------- */
function buildOLED(screenTex) {
  const g = G('oled');
  const L = 27.3,
    W = 27.8;
  box(L, 1.2, W, M.pcbBlue, 0, 0.6, 0, g);
  g.add(
    silk(
      L,
      W,
      1.21,
      (c, s, X, Z) => {
        ['GND', 'VCC', 'SCL', 'SDA'].forEach((n, i) => {
          const x = X(-3.81 + i * 2.54);
          c.fillStyle = '#d9ad57';
          c.beginPath();
          c.arc(x, Z(-12), s * 0.8, 0, 7);
          c.fill();
          txt(c, n, x, Z(-9.8), s * 0.8, '#fff');
        });
      },
      { ppm: 22 },
    ),
  );
  box(
    26.7,
    1.3,
    19.3,
    new THREE.MeshPhysicalMaterial({ color: 0x050607, roughness: 0.05, clearcoat: 1 }),
    0,
    1.2 + 0.65,
    1.6,
    g,
  );
  box(12, 0.2, 3.5, std(0xb06a1a, 0.5), 0, 1.25, 12.6, g);
  const scr = new THREE.Mesh(
    new THREE.PlaneGeometry(21.7, 10.9),
    new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }),
  );
  scr.rotation.x = -Math.PI / 2;
  scr.position.set(0, 2.52, 0.6);
  g.add(scr);
  headerMale(4, 2.54, 1, 6, g, 0, -2.5, -12);
  ['GND', 'VCC (3.3 V)', 'SCL', 'SDA'].forEach((n, i) => term(g, n, -3.81 + i * 2.54, -2, -12));
  g.userData.anchors = { pins: V3(0, -1, -12), screen: V3(0, 2.6, 0.6) };
  g.userData.fx.screen = scr;
  return g;
}

/* ---------- panel LEDs with chrome bezel (facing +z, origin at panel face) ---------- */
function ledMat(color) {
  return new THREE.MeshPhysicalMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0,
    roughness: 0.15,
    transmission: 0,
    transparent: true,
    opacity: 0.92,
    clearcoat: 1,
  });
}
function buildPanelLED(color) {
  const g = G('led');
  const bez = cyl(4, 4, 2.2, M.chrome, 0, 0, 1.1, g, 28);
  bez.rotation.x = Math.PI / 2;
  const ring = mesh(new THREE.TorusGeometry(3.1, 0.7, 10, 28), M.chrome, 0, 0, 2.2, g);
  const body = cyl(3.6, 3.6, 9, M.steel, 0, 0, -4.5, g, 20);
  body.rotation.x = Math.PI / 2;
  const nut = mesh(new THREE.CylinderGeometry(5.2, 5.2, 1.6, 6), M.steel, 0, 0, -3.8, g);
  nut.rotation.x = Math.PI / 2;
  const mat = ledMat(color);
  const lens = cyl(2.5, 2.5, 3.2, mat, 0, 0, 1.6, g, 20);
  lens.rotation.x = Math.PI / 2;
  const dome = mesh(new THREE.SphereGeometry(2.5, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat, 0, 0, 3.2, g);
  dome.rotation.x = Math.PI / 2;
  mergedBoxes(
    [
      [0.5, 0.5, 10, -1.27, 0, -13],
      [0.5, 0.5, 10, 1.27, 0, -13],
    ],
    M.tin,
    g,
  );
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: dotTex,
      color,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  glow.scale.set(16, 16, 16);
  glow.position.set(0, 0, 4.5);
  g.add(glow);
  g.userData.fx = { mat, glow, color };
  term(g, 'anode (+, long lead)', 1.27, 0, -16);
  term(g, 'cathode (−) → 330 Ω', -1.27, 0, -16);
  g.userData.anchors = { front: V3(0, 0, 5) };
  return g;
}
function setLED(led, on, k = 1) {
  const f = led.userData.fx;
  f.mat.emissiveIntensity = on ? 2.6 * k : 0;
  f.glow.material.opacity = on ? 0.85 * k : 0;
  f.glow.visible = on && led.userData.part?.look !== 'ghost';
  f.mat.color.set(on ? f.color : new THREE.Color(f.color).multiplyScalar(0.45));
}

/* ---------- active buzzer ---------- */
function buildBuzzer() {
  const g = G('buzzer');
  cyl(6, 6, 9.5, M.black, 0, 4.75, 0, g, 32);
  g.add(
    silk(
      12,
      12,
      9.51,
      (c, s, X, Z) => {
        c.fillStyle = '#050505';
        c.beginPath();
        c.arc(X(0), Z(0), s * 1.1, 0, 7);
        c.fill();
        txt(c, '+', X(-3.6), Z(0), s * 2.2, '#bbb', 'center', FONT_S, 600);
      },
      { ppm: 30 },
    ),
  );
  legs(
    [
      [-3.8, -4, 0, 0, 0.6],
      [3.8, -4, 0, 0, 0.6],
    ],
    g,
  );
  term(g, '+ (to 5 V)', -3.8, -1, 0);
  term(g, '− (to BC547 collector)', 3.8, -1, 0);
  g.userData.anchors = { top: V3(0, 10, 0) };
  return g;
}

/* ---------- rocker switch KCD1 (origin at panel face, +z out) ---------- */
function buildRocker() {
  const g = G('rocker');
  rbox(21, 15, 2.4, 0.8, M.black, 0, 0, 1.2, g);
  box(17, 11, 0.4, M.rubber, 0, 0, 2.2, g);
  const pad = new THREE.Group();
  pad.position.set(0, 0, 2.4);
  g.add(pad);
  rbox(16, 10, 3, 0.6, M.black, 0, 0, 1, pad);
  const pf = face(
    16,
    10,
    (c, s, W, H) => {
      c.fillStyle = '#16171a';
      c.fillRect(0, 0, W, H);
      c.fillStyle = '#e8e8e8';
      c.fillRect(W * 0.24 - s * 0.5, H * 0.25, s * 1, H * 0.5);
      c.strokeStyle = '#e8e8e8';
      c.lineWidth = s * 0.9;
      c.beginPath();
      c.arc(W * 0.74, H / 2, H * 0.22, 0, 7);
      c.stroke();
      c.fillStyle = '#2b2c30';
      c.fillRect(W / 2 - 1, 0, 2, H);
    },
    { ppm: 30 },
  );
  pf.position.z = 2.52;
  pad.add(pf);
  pad.rotation.y = 8 * DEG;
  box(19, 13, 18, M.black, 0, 0, -9, g);
  mergedBoxes(
    [
      [4.8, 0.8, 6, -4, 0, -21],
      [4.8, 0.8, 6, 4, 0, -21],
    ],
    M.tin,
    g,
  );
  g.userData.fx.pad = pad;
  term(g, 'COM (from P+)', -4, 0, -23);
  term(g, 'OUT (→ MP1584 IN+)', 4, 0, -23);
  g.userData.anchors = { front: V3(0, 0, 6), back: V3(0, 0, -22) };
  return g;
}

/* ---------- 12 mm push button ---------- */
function buildButton() {
  const g = G('button');
  const ring = cyl(7, 7, 1.6, M.chrome, 0, 0, 0.8, g, 32);
  ring.rotation.x = Math.PI / 2;
  const capG = new THREE.Group();
  g.add(capG);
  const cap = cyl(5, 5, 4, M.redCap, 0, 0, 2.2, capG, 32);
  cap.rotation.x = Math.PI / 2;
  const capT = mesh(new THREE.SphereGeometry(5, 28, 10, 0, Math.PI * 2, 0, 0.45), M.redCap, 0, 0, 2.6, capG);
  capT.rotation.x = Math.PI / 2;
  const body = cyl(6, 6, 16, M.steel, 0, 0, -8, g, 24);
  body.rotation.x = Math.PI / 2;
  const nut = mesh(new THREE.CylinderGeometry(8.3, 8.3, 2, 6), M.steel, 0, 0, -3.2, g);
  nut.rotation.x = Math.PI / 2;
  mergedBoxes(
    [
      [2.8, 0.5, 5, -2.2, 0, -18.5],
      [2.8, 0.5, 5, 2.2, 0, -18.5],
    ],
    M.tin,
    g,
  );
  g.userData.fx.cap = capG;
  term(g, 'to GPIO34 (10 kΩ pull-up)', -2.2, 0, -21);
  term(g, 'to GND', 2.2, 0, -21);
  g.userData.anchors = { front: V3(0, 0, 6) };
  return g;
}

/* ---------- XT60 female, panel mount (origin panel face) ---------- */
function buildXT60Panel(labelTxt) {
  const g = G('xt60');
  rbox(30, 11.5, 2.2, 0.8, M.xt60, 0, 0, 1.1, g);
  for (const x of [-12, 12]) {
    const s = cyl(1.8, 1.8, 0.8, M.chrome, x, 0, 2.5, g, 16);
    s.rotation.x = Math.PI / 2;
  }
  rbox(15.6, 8.2, 3.4, 0.9, M.xt60, 0, 0, 3.6, g);
  const holes = face(
    15.6,
    8.2,
    (c, s, W, H) => {
      for (const [x, sg] of [
        [W * 0.27, '−'],
        [W * 0.73, '+'],
      ]) {
        c.fillStyle = '#0a0a0a';
        c.beginPath();
        c.arc(x, H * 0.5, s * 2.2, 0, 7);
        c.fill();
        c.strokeStyle = '#d9ad57';
        c.lineWidth = s * 0.55;
        c.beginPath();
        c.arc(x, H * 0.5, s * 1.75, 0, 7);
        c.stroke();
      }
      // polarisation chamfer marks
      c.fillStyle = '#c08a10';
      c.beginPath();
      c.moveTo(W, 0);
      c.lineTo(W - s * 2.2, 0);
      c.lineTo(W, s * 2.2);
      c.fill();
      c.beginPath();
      c.moveTo(W, H);
      c.lineTo(W - s * 2.2, H);
      c.lineTo(W, H - s * 2.2);
      c.fill();
    },
    { ppm: 26, rough: 0.4 },
  );
  holes.position.z = 5.31;
  g.add(holes);
  rbox(15.6, 8.2, 15, 0.8, M.xt60, 0, 0, -7.5, g);
  mergedCyl(
    [
      [1.9, 5, -4, 0, -17, Math.PI / 2],
      [1.9, 5, 4, 0, -17, Math.PI / 2],
    ],
    M.gold,
    g,
    14,
  );
  term(g, '− socket', -4, 0, 5.5);
  term(g, '+ socket', 4, 0, 5.5);
  term(g, 'solder cups (inside)', 0, 0, -18);
  g.userData.anchors = { p: V3(4, 0, 6), n: V3(-4, 0, 6), bp: V3(4, 0, -19), bn: V3(-4, 0, -19) };
  return g;
}
/* XT60 male plug, mating face toward +z */
function buildXT60Male() {
  const g = G('xt60m');
  rbox(15.6, 8.2, 16, 0.9, M.xt60, 0, 0, -8, g);
  for (let i = 0; i < 4; i++) box(15.8, 8.4, 0.6, std(0xd99f12, 0.45), 0, 0, -12 - i * 1.4, g);
  mergedCyl(
    [
      [1.75, 6, -4, 0, 3, Math.PI / 2],
      [1.75, 6, 4, 0, 3, Math.PI / 2],
    ],
    M.gold,
    g,
    14,
  );
  return g;
}

/* ---------- fuse holder (panel) + glass fuse ---------- */
function buildFuseHolder(withFuse = false) {
  const g = G('fuse');
  const cap = mesh(new THREE.CylinderGeometry(6.2, 6.2, 9, 16), M.black, 0, 0, 4.5, g);
  cap.rotation.x = Math.PI / 2;
  const capT = cyl(5.6, 5.6, 0.4, M.blackMatte, 0, 0, 9.1, g);
  capT.rotation.x = Math.PI / 2;
  const fl = cyl(7.4, 7.4, 1.2, M.black, 0, 0, 0.6, g, 32);
  fl.rotation.x = Math.PI / 2;
  const body = cyl(5.6, 5.6, 26, M.black, 0, 0, -13, g);
  body.rotation.x = Math.PI / 2;
  const nut = mesh(new THREE.CylinderGeometry(8.2, 8.2, 2.4, 6), M.black, 0, 0, -3.2, g);
  nut.rotation.x = Math.PI / 2;
  mergedBoxes(
    [
      [3, 0.6, 6, 0, 0, -29],
      [3, 6, 0.6, 0, -4, -25],
    ],
    M.tin,
    g,
  );
  if (withFuse) {
    const f = new THREE.Group();
    f.position.set(0, -14, 0);
    g.add(f);
    const tubeM = cyl(2.5, 2.5, 15, M.glassFuse, 0, 0, 0, f, 20);
    tubeM.rotation.z = Math.PI / 2;
    for (const x of [-8.5, 8.5]) {
      const e = cyl(2.6, 2.6, 4.4, M.tin, x, 0, 0, f, 20);
      e.rotation.z = Math.PI / 2;
    }
    const wireM = new THREE.MeshStandardMaterial({
      color: 0xd0d0d0,
      emissive: 0xff8a2a,
      emissiveIntensity: 0,
      metalness: 0.8,
      roughness: 0.3,
    });
    const w = cyl(0.18, 0.18, 15, wireM, 0, 0, 0, f, 6);
    w.rotation.z = Math.PI / 2;
    g.userData.fx.fuse = f;
    g.userData.fx.wire = w;
    g.userData.fx.wireMat = wireM;
    g.userData.anchors = { a: V3(-10.5, -14, 0), b: V3(10.5, -14, 0) };
  } else g.userData.anchors = { a: V3(0, 0, -30), b: V3(0, -4, -27) };
  term(g, 'terminal 1 (from cell 4 +)', 0, 0, -31);
  term(g, 'terminal 2 (to INA226 IN+)', 0, -6, -25);
  return g;
}

/* ---------- screw terminal 2-pin 5.08 ---------- */
function buildScrewTerminal(n = 2) {
  const g = G('term');
  const L = n * 5.08;
  rbox(L, 10, 8, 0.5, std(0x2563c9, 0.45), 0, 5, 0, g);
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + 2.54 + i * 5.08;
    const s = cyl(1.7, 1.7, 1, M.steel, x, 10.1, -0.6, g, 18);
    box(3.2, 0.3, 0.5, M.black, x, 10.62, -0.6, g);
    box(3.6, 3.4, 0.4, M.black, x, 4, 4.01, g);
  }
  legs(
    Array.from({ length: n }, (_, i) => [-L / 2 + 2.54 + i * 5.08, -3.5, 0, 0, 1]),
    g,
  );
  for (let i = 0; i < n; i++) term(g, i === 0 ? '+' : '−', -L / 2 + 2.54 + i * 5.08, 4, 4.5);
  g.userData.anchors = { a: V3(-L / 2 + 2.54, 4, 4.5), b: V3(L / 2 - 2.54, 4, 4.5) };
  return g;
}

/* ---------- JST-XH ---------- */
function buildJSTHeader(n = 5) {
  const g = G('jsth');
  const L = 2.5 * (n - 1) + 4.9;
  const b = box(L, 7, 5.75, M.white, 0, 3.5, 0, g);
  box(L - 1.4, 5, 0.6, std(0xd8d8d0, 0.5), 0, 4, 2.6, g);
  mergedBoxes(
    Array.from({ length: n }, (_, i) => [0.64, 9, 0.64, (-2.5 * (n - 1)) / 2 + i * 2.5, 2.5, 0]),
    M.tin,
    g,
  );
  return g;
}
function buildJSTLead(n = 5, colors = [M.wireBlack, M.wireRed, M.wireYel, M.wireBlu, M.wireOrg], len = 40) {
  const g = G('jst');
  const L = 2.5 * (n - 1) + 4.9;
  rbox(L, 6, 5.75, 0.4, M.white, 0, 3, 0, g);
  for (let i = 0; i < n; i++) {
    const x = (-2.5 * (n - 1)) / 2 + i * 2.5;
    box(0.9, 0.9, 0.3, M.tin, x, 2.5, 2.9, g);
    tube(
      [V3(x, 3, -2.8), V3(x, 3.5, -10), V3(x * 1.6, 4, -len * 0.6), V3(x * 2.6, 3, -len)],
      0.55,
      colors[i % colors.length],
      g,
      24,
    );
  }
  ['B0 = pack −', 'B1', 'B2', 'B3', 'B4 = pack +']
    .slice(0, n)
    .forEach((t, i) => term(g, t, (-2.5 * (n - 1)) / 2 + i * 2.5, 6.5, 0));
  g.userData.anchors = { a: V3(0, 3, -len), b: V3(0, 3, 0) };
  return g;
}

/* ---------- backup 4S LiFePO4 BMS board ---------- */
function buildBackupBMS() {
  const g = G('backupbms');
  const L = 44,
    W = 30;
  box(L, 1.6, W, std(0x173f8a, 0.5), 0, 0.8, 0, g);
  g.add(
    silk(
      L,
      W,
      1.61,
      (c, s, X, Z, Wp, Hp) => {
        const lab = ['B−', 'B1', 'B2', 'B3', 'B+'];
        lab.forEach((t, i) => {
          c.fillStyle = '#d9ad57';
          c.fillRect(X(-16 + i * 6) - s * 1.6, Z(-12.5) - s * 1.1, s * 3.2, s * 2.2);
          txt(c, t, X(-16 + i * 6), Z(-9.6), s * 1.2, '#fff');
        });
        c.fillStyle = '#d9ad57';
        c.fillRect(X(15) - s * 3, Z(9) - s * 2, s * 6, s * 4);
        txt(c, 'P−', X(15), Z(5.6), s * 1.3, '#fff');
        txt(c, '4S 20A LiFePO4 3.2V', X(-4), Z(10.5), s * 1.25, '#fff', 'center', FONT_M, 600);
      },
      { ppm: 18 },
    ),
  );
  for (let i = 0; i < 4; i++) smdChip(5, 4, 1.6, g, -12 + i * 7, 1.6, 2, 4);
  smdChip(4, 4, 1, g, 12, 1.6, -3, 4);
  smdPassives(
    g,
    [
      [-15, -5, 'r'],
      [-9, -5, 'r'],
      [-3, -5, 'r'],
      [3, -5, 'r'],
      [8, 6, 'c'],
      [14, 0, 'r'],
    ],
    1.6,
  );
  const cols = [M.wireBlack, M.wireRed, M.wireRed, M.wireRed, M.wireRed];
  for (let i = 0; i < 5; i++)
    tube(
      [V3(-16 + i * 6, 1.8, -12.5), V3(-16 + i * 6, 3, -17), V3(-16 + i * 6, 2, -24)],
      0.5,
      cols[i],
      g,
      12,
    );
  tube([V3(15, 2, 9), V3(18, 3, 16), V3(20, 2, 22)], 1.1, M.wireBlack, g, 12);
  ['B− (cell 1 −)', 'B1', 'B2', 'B3', 'B+ (cell 4 +)'].forEach((t, i) => term(g, t, -16 + i * 6, 2, -12.5));
  term(g, 'P− (switched negative)', 15, 2, 9);
  g.userData.anchors = { a: V3(-16, 2, -12.5), b: V3(15, 2, 9), mid: V3(0, 4, 0) };
  return g;
}

/* ---------- 19 V laptop adapter ---------- */
function buildAdapter(cables = true) {
  const g = G('adapter');
  rbox(118, 30, 52, 6, M.blackMatte, 0, 15, 0, g);
  const lab = silk(
    64,
    34,
    30.02,
    (c, s, X, Z, W, H) => {
      c.fillStyle = '#c9ccd0';
      c.fillRect(0, 0, W, H);
      txt(c, 'AC ADAPTER', W * 0.06, H * 0.16, s * 3, '#222', 'left', FONT_D, 800);
      txt(c, 'INPUT: 100–240 V ~ 50/60 Hz', W * 0.06, H * 0.42, s * 2.1, '#333', 'left');
      txt(c, 'OUTPUT: 19 V ⎓ DC', W * 0.06, H * 0.62, s * 2.6, '#111', 'left', FONT_M, 600);
      c.strokeStyle = '#333';
      c.lineWidth = s * 0.3;
      c.strokeRect(W * 0.72, H * 0.74, s * 6, s * 4);
      txt(c, 'CE', W * 0.72 + s * 3, H * 0.74 + s * 2, s * 2, '#333');
    },
    { ppm: 10 },
  );
  g.add(lab);
  const led = box(
    2,
    1.2,
    2,
    new THREE.MeshStandardMaterial({ color: 0x0f3a1c, emissive: 0x3ddc84, emissiveIntensity: 0 }),
    50,
    30.2,
    18,
    g,
  );
  g.userData.fx.led = led;
  if (cables) {
    cyl(4, 5, 12, M.blackMatte, 63, 15, 0, g, 16).rotation.z = Math.PI / 2;
    cyl(4, 5, 12, M.blackMatte, -63, 15, 0, g, 16).rotation.z = Math.PI / 2;
  }
  term(g, '19 V DC output', 66, 15, 0);
  term(g, 'mains input', -66, 15, 0);
  g.userData.anchors = { out: V3(70, 15, 0), body: V3(0, 32, 0) };
  return g;
}

/* ---------- LED demo load ---------- */
function buildLEDLoad() {
  const g = G('ledload');
  for (const x of [-72, 72]) {
    box(6, 74, 42, M.glassUpright, x, 37 + 5, 0, g).castShadow = false;
    box(40, 5, 42, M.glassUpright, x, 2.5, 0, g).castShadow = false;
  }
  const ch = new THREE.Group();
  ch.position.y = 82;
  g.add(ch);
  box(190, 1.6, 17, M.alu, 0, 0, 0, ch);
  box(190, 11, 1.6, M.alu, 0, 5.5, -7.7, ch);
  box(190, 11, 1.6, M.alu, 0, 5.5, 7.7, ch);
  for (const x of [-95.5, 95.5]) box(1.5, 12, 17, M.aluDark, x, 6, 0, ch);
  const diffMat = new THREE.MeshStandardMaterial({
    color: 0xf4f1ea,
    emissive: 0xfff1d6,
    emissiveIntensity: 0,
    roughness: 0.4,
    transparent: true,
    opacity: 0.96,
  });
  const diff = box(188, 1.4, 13.8, diffMat, 0, 10.4, 0, ch);
  const strip = silk(
    186,
    10,
    1.65,
    (c, s, X, Z, W, H) => {
      c.fillStyle = '#e9e7e2';
      c.fillRect(0, 0, W, H);
      for (let i = 0; i < 36; i++) {
        c.fillStyle = '#f8f3d8';
        c.fillRect(X(-90 + i * 5.2) - s * 1.5, H / 2 - s * 1.5, s * 3, s * 3);
      }
    },
    { ppm: 6 },
  );
  ch.add(strip);
  const light = new THREE.PointLight(0xffe7c2, 0, 700, 1.5);
  light.position.set(0, 24, 10);
  ch.add(light);
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: dotTex,
      color: 0xfff0d0,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  halo.scale.set(260, 70, 1);
  halo.position.set(0, 12, 0);
  ch.add(halo);
  g.userData.fx = { diffMat, lights: [light], halo };
  term(g, 'LED + (red lead)', -95, 86, 4);
  term(g, 'LED − (black lead)', -95, 86, -4);
  g.userData.anchors = { inP: V3(-96, 85, 3), inN: V3(-96, 85, -3) };
  return g;
}
function setLoadLight(load, k) {
  const f = load.userData.fx;
  f.diffMat.emissiveIntensity = 2.2 * k;
  f.lights[0].intensity = 40000 * k;
  f.halo.material.opacity = 0.35 * k;
  f.halo.visible = k > 0.01;
}

/* ---------- laptop ---------- */
function buildLaptop(screenTex) {
  const g = G('laptop');
  const W = 320,
    D = 222;
  rbox(W, 13, D, 5, std(0x3b3f45, 0.35, 0.7), 0, 6.5, 0, g);
  g.add(
    silk(
      W - 30,
      D - 60,
      13.02,
      (c, s, X, Z, Wp, Hp) => {
        c.fillStyle = '#25282c';
        c.fillRect(0, 0, Wp, Hp * 0.62);
        const kw = Wp / 14.5;
        for (let r = 0; r < 5; r++)
          for (let k = 0; k < 14; k++) {
            c.fillStyle = '#121315';
            c.fillRect(
              k * kw + kw * 0.08 + (r % 2) * kw * 0.25,
              r * Hp * 0.12 + Hp * 0.02,
              kw * 0.84,
              Hp * 0.1,
            );
          }
        c.fillStyle = '#121315';
        c.fillRect(Wp * 0.28, Hp * 0.62 - Hp * 0.11, Wp * 0.44, Hp * 0.09);
        c.fillStyle = '#34373c';
        c.fillRect(Wp * 0.33, Hp * 0.7, Wp * 0.34, Hp * 0.28);
      },
      { ppm: 3, rough: 0.6 },
    ),
  );
  const lid = new THREE.Group();
  lid.position.set(0, 13, -D / 2);
  g.add(lid);
  lid.rotation.x = -14 * DEG;
  rbox(W, 210, 6, 4, std(0x3b3f45, 0.35, 0.7), 0, 105, -3, lid);
  box(W - 8, 202, 0.5, M.black, 0, 105, 0.3, lid);
  const scr = new THREE.Mesh(
    new THREE.PlaneGeometry(W - 20, ((W - 20) * 800) / 1280),
    new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }),
  );
  scr.position.set(0, 108, 0.6);
  lid.add(scr);
  g.userData.fx = { lid, scr };
  g.userData.anchors = { screen: V3(0, 120, -D / 2 + 30) };
  return g;
}

/* ---------- USB cable end ---------- */
function buildUSBCable() {
  const g = G('usb');
  box(6.8, 1.8, 6, M.steel, 0, 3, 3, g);
  rbox(11, 6.5, 16, 2, M.black, 0, 3, -8, g);
  tube([V3(0, 3, -16), V3(0, 3, -26), V3(6, 2, -40), V3(18, 2, -50)], 1.8, M.black, g, 24);
  term(g, 'micro-USB plug → ESP32', 0, 3, 6);
  g.userData.anchors = { a: V3(18, 2, -50), b: V3(0, 3, 6) };
  return g;
}

/* ---------- harness (JST-XH 8 pin) ---------- */
function buildHarness(n = 8) {
  const g = G('harness');
  const cols = [M.wireRed, M.wireBlack, M.wireGrn, M.wireYel, M.wireOrg, M.wireBlu, M.wirePur, M.wireWht];
  rbox(2.5 * (n - 1) + 4.9, 6, 5.75, 0.4, M.white, 0, 3, 0, g);
  rbox(2.5 * (n - 1) + 4.9, 6, 5.75, 0.4, M.white, 30, 3, -60, g);
  for (let i = 0; i < n; i++) {
    const x = (-2.5 * (n - 1)) / 2 + i * 2.5;
    tube(
      [
        V3(x, 3, -3),
        V3(x * 0.5, 4, -18),
        V3(6 + x * 0.4, 6, -34),
        V3(24 + x * 0.6, 5, -48),
        V3(30 + x, 3, -57),
      ],
      0.45,
      cols[i],
      g,
      30,
    );
  }
  term(g, 'J5 end (PCB)', 0, 6, 0);
  term(g, 'panel end (LEDs, switch, button)', 30, 6, -60);
  g.userData.anchors = { a: V3(0, 4, -2), b: V3(30, 4, -58) };
  return g;
}

/* ---------- small strips: balance channel / pwm filter / gate set / divider ---------- */
function stripBoard(L, W, parent, y = 0) {
  box(L, 1.6, W, std(0x3d2b1a, 0.65), 0, y + 0.8, 0, parent);
  const hs = silk(
    L,
    W,
    y + 1.61,
    (c, s, X, Z, Wp, Hp) => {
      c.fillStyle = 'rgba(214,170,90,.75)';
      for (let x = -L / 2 + 1.27; x < L / 2; x += 2.54)
        for (let z = -W / 2 + 1.27; z < W / 2; z += 2.54) {
          c.beginPath();
          c.arc(X(x), Z(z), s * 0.55, 0, 7);
          c.fill();
        }
    },
    { ppm: 14 },
  );
  parent.add(hs);
}
function buildBalanceChannel() {
  const g = G('balch');
  stripBoard(46, 20, g);
  const op = buildPC817();
  op.position.set(-15, 1.6, 0);
  g.add(op);
  const q = buildTO92('2N7000', ['S', 'G', 'D'], 6);
  q.position.set(-3, 1.6 + 4, 0);
  g.add(q);
  const rb = buildResistor({ L: 11, r: 2.4, body: 0x7fa6c9, bands: 'ookG', raise: 6, span: 17.78 });
  rb.position.set(12, 1.6, -3);
  g.add(rb);
  const r1 = buildResistor({ bands: 'rrrG', raise: 0.8, span: 7.62 });
  r1.position.set(-15, 1.6, 7.5);
  g.add(r1);
  const r2 = buildResistor({ bands: 'nkyG', raise: 0.8, span: 7.62 });
  r2.position.set(-3, 1.6, 7.5);
  g.add(r2);
  const r3 = buildResistor({ bands: 'oonG', raise: 0.8, span: 7.62 });
  r3.position.set(-15, 1.6, -7.5);
  g.add(r3);
  g.userData.parts = { op, q, rb, r1, r2, r3 };
  term(g, 'PC817 (opto, level shift)', -15, 6, 0);
  term(g, '2N7000 (switch)', -3, 12, 0);
  term(g, '33 Ω 1 W bleed', 12, 12, -3);
  term(g, '2.2 kΩ (gate pull-up from cell +)', -15, 4, 7.5);
  term(g, '100 kΩ gate-source', -3, 4, 7.5);
  term(g, '330 Ω (opto LED)', -15, 4, -7.5);
  return g;
}
function buildPWMFilter() {
  const g = G('pwmf');
  stripBoard(36, 14, g);
  const r1 = buildResistor({ bands: 'nkoG', raise: 0.8, span: 10.16 });
  r1.position.set(-11, 1.6, 0);
  g.add(r1);
  const c = buildElectrolytic(2.5, 11, '10µF 25V', '#1c2e52');
  c.position.set(0, 1.6, 0);
  g.add(c);
  const r2 = buildResistor({ bands: 'nkyG', raise: 0.8, span: 10.16 });
  r2.position.set(11, 1.6, 0);
  g.add(r2);
  term(g, 'from GPIO18 (PWM)', -16, 3, 0);
  term(g, '10 kΩ', -11, 4, 0);
  term(g, '10 µF to GND', 0, 13, 0);
  term(g, '100 kΩ → XL4015 FB', 16, 3, 0);
  g.userData.anchors = { a: V3(-16, 3, 0), b: V3(16, 3, 0), mid: V3(0, 13, 0) };
  return g;
}
function buildGateSet() {
  const g = G('gateset');
  stripBoard(44, 16, g);
  const spec = [
    ['nkyG', '100 kΩ pull-down'],
    ['nkoG', '10 kΩ pull-up'],
    ['rrrG', '2.2 kΩ'],
    ['oonG', '330 Ω'],
    ['nkrG', '1 kΩ'],
  ];
  spec.forEach(([b, n], i) => {
    const r = buildResistor({ bands: b, raise: 0.8, span: 7.62 });
    r.rotation.y = Math.PI / 2;
    r.position.set(-17.5 + i * 8.75, 1.6, 0);
    g.add(r);
    term(g, n, -17.5 + i * 8.75, 5, 4);
  });
  return g;
}
function buildDividerChain() {
  const g = G('divider');
  stripBoard(40, 16, g);
  for (let i = 0; i < 4; i++) {
    const r = buildResistor({ body: 0x3e6fc4, bands: 'nkkov', raise: 0.8, span: 7.62 });
    r.rotation.y = Math.PI / 2;
    r.position.set(-14 + i * 7, 1.6, 0);
    g.add(r);
  }
  const rb = buildResistor({ body: 0x3e6fc4, bands: 'nkkov', raise: 0.8, span: 7.62 });
  rb.rotation.y = Math.PI / 2;
  rb.position.set(15, 1.6, 0);
  g.add(rb);
  const cap = buildCeramic();
  cap.position.set(15, 1.6, -5.5);
  cap.scale.setScalar(0.8);
  g.add(cap);
  term(g, 'node 4 (≈13.2 V) in', -14, 3, -4);
  term(g, '4 × 100 kΩ in series', -3.5, 4, 4);
  term(g, 'tap → ADS1115 A3 (÷5)', 11, 3, 4);
  term(g, '1 × 100 kΩ to GND', 15, 4, 4);
  g.userData.anchors = { a: V3(-14, 3, -3.8), b: V3(15, 3, 3.8), tap: V3(11, 4, 0) };
  return g;
}

/* ---------- QR card, plaque, display base ---------- */
function qrPattern(c, x, y, size, seed = 7) {
  const n = 25,
    cell = size / n;
  let s = seed;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  c.fillStyle = '#fff';
  c.fillRect(x - cell, y - cell, size + 2 * cell, size + 2 * cell);
  c.fillStyle = '#0b0b0c';
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) if (rnd() > 0.52) c.fillRect(x + i * cell, y + j * cell, cell, cell);
  for (const [fx, fy] of [
    [0, 0],
    [n - 7, 0],
    [0, n - 7],
  ]) {
    c.fillStyle = '#fff';
    c.fillRect(x + (fx - 0.5) * cell, y + (fy - 0.5) * cell, 8 * cell, 8 * cell);
    c.fillStyle = '#0b0b0c';
    c.fillRect(x + fx * cell, y + fy * cell, 7 * cell, 7 * cell);
    c.fillStyle = '#fff';
    c.fillRect(x + (fx + 1) * cell, y + (fy + 1) * cell, 5 * cell, 5 * cell);
    c.fillStyle = '#0b0b0c';
    c.fillRect(x + (fx + 2) * cell, y + (fy + 2) * cell, 3 * cell, 3 * cell);
  }
}
function buildQRCard() {
  const g = G('qrcard');
  const card = new THREE.Group();
  card.rotation.x = -12 * DEG;
  card.position.set(0, 4, 0);
  g.add(card);
  box(84, 104, 3, M.acrylicBlack, 0, 52, 0, card);
  const f = face(
    84,
    104,
    (c, s, W, H) => {
      txt(c, 'LIVE DASHBOARD', W / 2, H * 0.1, s * 7, '#f1f1f1', 'center', FONT_D, 800, W * 0.9);
      txt(c, 'MQTT · bms/pack1', W / 2, H * 0.17, s * 4, '#9aa4b0');
      qrPattern(c, W * 0.2, H * 0.25, W * 0.6);
      txt(c, 'scan for live data', W / 2, H * 0.88, s * 4, '#9aa4b0');
    },
    { ppm: 6, rough: 0.3 },
  );
  f.position.set(0, 52, 1.52);
  card.add(f);
  box(60, 4, 30, M.acrylicBlack, 0, 2, -6, g);
  return g;
}
function buildPlaque() {
  const g = G('plaque');
  const p = new THREE.Group();
  p.rotation.x = -68 * DEG;
  p.position.y = 4;
  g.add(p);
  box(220, 40, 5, M.acrylicBlack, 0, 20, 0, p);
  const f = face(
    220,
    40,
    (c, s, W, H) => {
      txt(
        c,
        'IoT-ENABLED BATTERY MANAGEMENT SYSTEM',
        W / 2,
        H * 0.38,
        s * 11,
        '#ededed',
        'center',
        FONT_D,
        800,
        W * 0.92,
      );
      txt(
        c,
        '4S LiFePO4  ·  ESP32  ·  EKF state-of-charge  ·  B.Tech EEE Major Project',
        W / 2,
        H * 0.74,
        s * 5.6,
        '#a9b1ba',
        'center',
        FONT_M,
        500,
        W * 0.9,
      );
    },
    { ppm: 5, rough: 0.3 },
  );
  f.position.set(0, 20, 2.52);
  p.add(f);
  box(200, 6, 22, M.acrylicBlack, 0, 3, -8, g);
  return g;
}
let _woodTex;
function woodTex() {
  if (_woodTex) return _woodTex;
  _woodTex = canvasTex(1024, 640, (c, W, H) => {
    c.fillStyle = '#b07a46';
    c.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) {
      const y = Math.random() * H,
        a = 0.03 + Math.random() * 0.08;
      c.strokeStyle = Math.random() > 0.5 ? `rgba(80,45,18,${a})` : `rgba(240,200,150,${a})`;
      c.lineWidth = 0.6 + Math.random() * 2.4;
      c.beginPath();
      c.moveTo(0, y);
      for (let x = 0; x <= W; x += 32)
        c.lineTo(x, y + Math.sin(x * 0.006 + i) * 6 + Math.sin(x * 0.02 + i * 3) * 1.5);
      c.stroke();
    }
  });
  return _woodTex;
}
function buildBase() {
  const g = G('base');
  const mats = [
    M.cream,
    M.cream,
    new THREE.MeshStandardMaterial({ map: woodTex(), roughness: 0.55 }),
    M.cream,
    std(0x9b6a3c, 0.6),
    std(0x9b6a3c, 0.6),
  ];
  const b = new THREE.Mesh(new THREE.BoxGeometry(540, 18, 330), mats);
  b.position.y = -9;
  b.receiveShadow = true;
  b.castShadow = true;
  g.add(b);
  return g;
}

export {
  BAND,
  bandMats,
  bandMat,
  G,
  term,
  headerMale,
  headerFemale,
  legs,
  _cellTex,
  cellTex,
  buildCell,
  buildHolder,
  buildResistor,
  buildCeramic,
  buildElectrolytic,
  buildTO92,
  buildTO220,
  buildHeatsink,
  buildPC817,
  smdChip,
  smdPassives,
  pads,
  ESP_L,
  ESP_R,
  buildESP32,
  buildADS1115,
  buildINA226,
  buildShunt,
  buildDS18B20,
  _toroidTex,
  buildXL4015,
  buildMP1584,
  buildOLED,
  ledMat,
  buildPanelLED,
  setLED,
  buildBuzzer,
  buildRocker,
  buildButton,
  buildXT60Panel,
  buildXT60Male,
  buildFuseHolder,
  buildScrewTerminal,
  buildJSTHeader,
  buildJSTLead,
  buildBackupBMS,
  buildAdapter,
  buildLEDLoad,
  setLoadLight,
  buildLaptop,
  buildUSBCable,
  buildHarness,
  stripBoard,
  buildBalanceChannel,
  buildPWMFilter,
  buildGateSet,
  buildDividerChain,
  qrPattern,
  buildQRCard,
  buildPlaque,
  _woodTex,
  woodTex,
  buildBase,
};
