import { camera, controls } from '../core/scene.js';
import { REDUCED, V3, clamp, ease } from '../core/utils.js';
import { ENC_POS } from '../assembly/assembly.js';

/* ============================== CAMERA ============================== */
let fly = null;
function flyTo(pos, tgt, dur = 1.1) {
  fly = {
    p0: camera.position.clone(),
    t0: controls.target.clone(),
    p1: pos.clone(),
    t1: tgt.clone(),
    t: 0,
    dur: REDUCED ? 0.01 : dur,
  };
}
function stopFly() {
  fly = null;
}
function updateFly(dt) {
  if (!fly) return;
  fly.t += dt / fly.dur;
  const k = ease(clamp(fly.t, 0, 1));
  camera.position.lerpVectors(fly.p0, fly.p1, k);
  controls.target.lerpVectors(fly.t0, fly.t1, k);
  if (fly.t >= 1) fly = null;
}
const E2 = (x, y, z) => V3(x + ENC_POS.x, y + ENC_POS.y, z + ENC_POS.z);
const CAMS = {
  lab: [V3(0, 1150, 1500), V3(0, 0, 60)],
  explode: [V3(330, 560, 700), V3(-60, 110, -10)],
  simAll: [V3(-190, 620, 820), V3(-160, 30, 0)],
  simBox: [V3(-70, 300, 250), V3(-70, 20, -25)],
  simPcb: [V3(-10, 215, 95), V3(-20, 15, -40)],
  simLaptop: [V3(-330, 230, 300), V3(-520, 100, -60)],
  finAll: [V3(210, 470, 760), V3(-40, 40, 0)],
  finFront: [V3(-70, 95, 330), V3(-70, 40, 40)],
  finTop: [V3(-24, 430, 30), V3(-24, 20, -25)],
  finSide: [V3(330, 150, -40), V3(-40, 40, -25)],
  finLoad: [V3(300, 170, 360), V3(150, 70, 72)],
  xl: [V3(-150, 260, 130), V3(-128, 15, 3)],
  fets: [V3(60, 170, 70), V3(20, 20, -80)],
  cells: [V3(-160, 200, 120), V3(-123, 15, -56)],
  esp: [V3(40, 170, 110), V3(-2, 25, -20)],
  meas: [V3(-40, 200, 120), V3(-45, 20, -35)],
};
function cam(name, dur) {
  const c = CAMS[name];
  if (c) flyTo(c[0], c[1], dur);
}

export { fly, flyTo, stopFly, updateFly, E2, CAMS, cam };
