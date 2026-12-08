import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as BGU from 'three/addons/utils/BufferGeometryUtils.js';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

/* ============================== GEOMETRY HELPERS ============================== */
function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
const box = (w, h, d, mat, x, y, z, p) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, p);
const rbox = (w, h, d, r, mat, x, y, z, p) =>
  mesh(
    new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01)),
    mat,
    x,
    y,
    z,
    p,
  );
const cyl = (rt, rb, h, mat, x, y, z, p, seg = 28) =>
  mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, p);
function tube(points, r, mat, parent, seg) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const m = mesh(
    new THREE.TubeGeometry(curve, seg || Math.max(16, points.length * 10), r, 8, false),
    mat,
    0,
    0,
    0,
    parent,
  );
  m.userData.curve = curve;
  return m;
}
/* merged boxes (pins etc.) */
function mergedBoxes(list, mat, parent) {
  const geos = list.map(([w, h, d, x, y, z]) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    return g;
  });
  return mesh(BGU.mergeGeometries(geos), mat, 0, 0, 0, parent);
}
function mergedCyl(list, mat, parent, seg = 12) {
  const geos = list.map(([r, h, x, y, z, rx = 0, rz = 0]) => {
    const g = new THREE.CylinderGeometry(r, r, h, seg);
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    return g;
  });
  return mesh(BGU.mergeGeometries(geos), mat, 0, 0, 0, parent);
}

/* canvas textures */
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.userData = { canvas: c, draw };
  return t;
}
const FONT_M = '"IBM Plex Mono", ui-monospace, Menlo, monospace';
const FONT_S = '"IBM Plex Sans", system-ui, sans-serif';
const FONT_D = '"Archivo", "Arial Narrow", sans-serif';
const allTextures = [];
/* silkscreen / print plane lying flat on top of a surface. draw(g, s, X, Z) with X(mm)->px, Z(mm)->px */
function silk(w, d, y, draw, opts = {}) {
  const ppm = opts.ppm || 16;
  const tex = canvasTex(Math.round(w * ppm), Math.round(d * ppm), (g, W, H) => {
    if (opts.bg) {
      g.fillStyle = opts.bg;
      g.fillRect(0, 0, W, H);
    }
    draw(
      g,
      ppm,
      (x) => (x + w / 2) * ppm,
      (z) => (z + d / 2) * ppm,
      W,
      H,
    );
  });
  allTextures.push(tex);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: !opts.bg,
    roughness: opts.rough ?? 0.55,
    metalness: opts.metal ?? 0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.receiveShadow = true;
  return m;
}
/* vertical print plane facing +z */
function face(w, h, draw, opts = {}) {
  const ppm = opts.ppm || 16;
  const tex = canvasTex(Math.round(w * ppm), Math.round(h * ppm), (g, W, H) => {
    if (opts.bg) {
      g.fillStyle = opts.bg;
      g.fillRect(0, 0, W, H);
    }
    draw(g, ppm, W, H);
  });
  allTextures.push(tex);
  const mat = opts.basic
    ? new THREE.MeshBasicMaterial({ map: tex, transparent: !opts.bg, toneMapped: false })
    : new THREE.MeshStandardMaterial({
        map: tex,
        transparent: !opts.bg,
        roughness: opts.rough ?? 0.5,
        metalness: opts.metal ?? 0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.receiveShadow = true;
  return m;
}
function txt(g, s, x, y, size, color = '#fff', align = 'center', font = FONT_M, weight = 500, maxW = 0) {
  g.font = `${weight} ${size}px ${font}`;
  if (maxW) {
    const w = g.measureText(s).width;
    if (w > maxW) {
      size *= maxW / w;
      g.font = `${weight} ${size}px ${font}`;
    }
  }
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(s, x, y);
}

/* soft dot sprite for particles */
const dotTex = canvasTex(64, 64, (g) => {
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.35, 'rgba(255,255,255,.85)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
});
dotTex.colorSpace = THREE.NoColorSpace;

/* CSS2D label helper */
function label3d(text, cls = '', parent, pos) {
  const el = document.createElement('div');
  el.className = 'l3 ' + cls;
  el.textContent = text;
  const o = new CSS2DObject(el);
  if (pos) o.position.copy(pos);
  if (parent) parent.add(o);
  o.userData.el = el;
  return o;
}

export {
  mesh,
  box,
  rbox,
  cyl,
  tube,
  mergedBoxes,
  mergedCyl,
  canvasTex,
  FONT_M,
  FONT_S,
  FONT_D,
  allTextures,
  silk,
  face,
  txt,
  dotTex,
  label3d,
};
