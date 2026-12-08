import * as THREE from 'three';
import { dotTex } from '../core/helpers.js';
import { encl } from '../assembly/assembly.js';
import { clamp } from '../core/utils.js';

/* ============================== FLOW PARTICLES ============================== */
const om = (m) => m.userData.orig || m.material;
function polyCurve(pts) {
  const c = new THREE.CurvePath();
  for (let i = 1; i < pts.length; i++) c.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
  return c;
}
const _fv = new THREE.Vector3();
class Flow {
  constructor(pts, color, o = {}) {
    this.curve =
      pts instanceof THREE.Curve
        ? pts
        : o.poly
          ? polyCurve(pts)
          : new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    this.len = this.curve.getLength();
    this.n = Math.max(3, Math.round(this.len / (o.spacing || 7)));
    this.speed = o.speed || 45;
    this.dir = o.dir || 1;
    this.cat = o.cat || 'P';
    this.boost = 1;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.n * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.PointsMaterial({
      color,
      size: o.size || 3.4,
      map: dotTex,
      transparent: true,
      depthWrite: false,
      depthTest: o.depthTest ?? true,
      blending: THREE.AdditiveBlending,
      opacity: 0,
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    const parent = o.parent || encl;
    parent.add(this.points);
    if (o.line !== false) {
      const lg = new THREE.BufferGeometry().setFromPoints(
        this.curve.getSpacedPoints(Math.max(10, Math.round(this.len / 2.5))),
      );
      this.lmat = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.line = new THREE.Line(lg, this.lmat);
      this.line.renderOrder = 5;
      this.line.frustumCulled = false;
      parent.add(this.line);
    }
    this.on = false;
    this.k = 0;
    this.off = Math.random();
    this.lineOp = o.lineOp ?? 0.4;
    this.points.visible = false;
    if (this.line) this.line.visible = false;
  }
  update(dt, catOn) {
    const target = this.on && catOn ? 1 : 0;
    this.k += clamp(target - this.k, -dt * 3, dt * 3);
    const vis = this.k > 0.01;
    this.points.visible = vis;
    if (this.line) this.line.visible = vis;
    if (!vis) return;
    this.mat.opacity = this.k;
    if (this.lmat) this.lmat.opacity = this.k * this.lineOp;
    this.off = (this.off + (this.dir * this.speed * this.boost * dt) / this.len) % 1;
    if (this.off < 0) this.off += 1;
    for (let i = 0; i < this.n; i++) {
      const u = (i / this.n + this.off) % 1;
      this.curve.getPointAt(u, _fv);
      this.pos[i * 3] = _fv.x;
      this.pos[i * 3 + 1] = _fv.y;
      this.pos[i * 3 + 2] = _fv.z;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
  dispose() {
    this.points.parent?.remove(this.points);
    this.line?.parent?.remove(this.line);
  }
}
/* rising heat shimmer */
class Heat {
  constructor(parent, pos, w = 10, color = 0xff8a2a, n = 16, rise = 26) {
    this.n = n;
    this.rise = rise;
    this.base = pos.clone();
    this.w = w;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3);
    this.life = new Float32Array(n).map(() => Math.random());
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.PointsMaterial({
      color,
      size: 2.6,
      map: dotTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0,
    });
    this.pts = new THREE.Points(geo, this.mat);
    this.pts.frustumCulled = false;
    parent.add(this.pts);
    this.k = 0;
    this.seed = Array.from({ length: n }, () => [Math.random() - 0.5, Math.random() - 0.5]);
  }
  update(dt, on) {
    this.k += clamp((on ? 1 : 0) - this.k, -dt * 2, dt * 2);
    this.pts.visible = this.k > 0.01;
    if (!this.pts.visible) return;
    this.mat.opacity = this.k * 0.8;
    for (let i = 0; i < this.n; i++) {
      this.life[i] += dt * 0.7;
      if (this.life[i] > 1) {
        this.life[i] = 0;
        this.seed[i] = [Math.random() - 0.5, Math.random() - 0.5];
      }
      const l = this.life[i];
      this.pos[i * 3] = this.base.x + this.seed[i][0] * this.w + Math.sin(l * 9 + i) * 1.2;
      this.pos[i * 3 + 1] = this.base.y + l * this.rise;
      this.pos[i * 3 + 2] = this.base.z + this.seed[i][1] * this.w * 0.4;
    }
    this.pts.geometry.attributes.position.needsUpdate = true;
  }
}
/* expanding rings (buzzer sound, wifi) */
class Rings {
  constructor(parent, pos, color, o = {}) {
    this.g = new THREE.Group();
    this.g.position.copy(pos);
    parent.add(this.g);
    this.rings = [];
    this.max = o.max || 26;
    this.k = 0;
    this.t = 0;
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(
        new THREE.TorusGeometry(1, o.tube || 0.35, 6, 40),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      if (o.flat !== false) m.rotation.x = Math.PI / 2;
      this.g.add(m);
      this.rings.push(m);
    }
    this.g.visible = false;
  }
  update(dt, on) {
    this.k += clamp((on ? 1 : 0) - this.k, -dt * 3, dt * 3);
    this.g.visible = this.k > 0.01;
    if (!this.g.visible) return;
    this.t += dt;
    this.rings.forEach((r, i) => {
      const p = (this.t * 0.9 + i / 3) % 1;
      const s = 2 + p * this.max;
      r.scale.set(s, s, s);
      r.material.opacity = (1 - p) * this.k * 0.9;
    });
  }
}

export { om, polyCurve, _fv, Flow, Heat, Rings };
