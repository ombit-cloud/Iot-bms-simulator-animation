import * as THREE from 'three';
import { ENC_POS, P, PANEL, R, WIRES, encl, ext, setup } from '../assembly/assembly.js';
import { Flow, Heat, Rings, om } from '../effects/effects.js';
import { $, V3, clamp } from '../core/utils.js';
import { dotTex, label3d } from '../core/helpers.js';
import { mainScene } from '../core/scene.js';
import { MODE } from './modes.js';
import { I_LOAD, LIM, SIM, drawOLED, socAvg } from '../sim/simulation.js';
import { setLED, setLoadLight } from '../models/parts.js';

/* ============================== FLOWS + 3D INDICATORS ============================== */
const FL = {};
const FX = {};
const C = { P: 0xff4d3d, G: 0x9aa4b0, M: 0x4ea8ff, C: 0xffd23f, W: 0x7ee0ff, H: 0xffab2e, L: 0xff7a5a };
function buildFlows() {
  const w = (n) => WIRES[n];
  const F = (name, pts, cat, o = {}) => (FL[name] = new Flow(pts, o.color ?? C[cat], { cat, ...o }));
  const v = (...a) => a.map((p) => V3(...p));
  // power (+) discharge / charge shared
  F('packP', w('packP'), 'P');
  F('fuseOut', w('fuseOut'), 'P');
  F(
    'pcbP',
    v(
      [0.5, 17, 25],
      [6, 17, 14],
      [14, 18, -24],
      [18.4, 19.5, -30.5],
      [25.6, 19.5, -30.5],
      [30, 18, -24],
      [28, 17, 10],
      [26.5, 17, 25],
    ),
    'P',
  );
  F('loadP', w('loadP'), 'P');
  F('cabLoadR', w('cabLoadR'), 'P', { parent: setup });
  F('cabLoadB', w('cabLoadB'), 'G', { parent: setup, dir: -1 });
  F('loadN', w('loadN'), 'G');
  F(
    'pcbN',
    v(
      [31.5, 16, 25],
      [40, 16, 10],
      [87.5, 16, -20],
      [87.5, 16, -52],
      [87.5, 21, -55],
      [70.5, 21, -55],
      [70.5, 16, -52],
      [50, 16, -40],
      [6, 16, -20],
      [5.5, 16, 25],
    ),
    'G',
    { poly: true },
  );
  F('packN', w('packN'), 'G', { dir: -1 });
  // charging
  F('cabChgR', w('cabChgR'), 'P', { parent: setup, dir: -1 });
  F('chgP', w('chgP'), 'P');
  F(
    'q3',
    v(
      [13.5, 17, 26],
      [14, 16, 12],
      [48, 16, -45],
      [56, 17, -60],
      [56, 21, -62],
      [50, 16, -50],
      [10, 16, -30],
      [1, 16, -18],
      [-3, 18, -16.5],
    ),
    'P',
    { poly: true },
  );
  F('j3p', w('j3p'), 'P');
  F('xl', v([-82.5, 11, 23.5], [-70, 14, 20], [-61, 18, 28], [-48, 14, 20], [-33.5, 11, 23.5]), 'P', {
    color: C.H,
  });
  F('j4p', w('j4p'), 'P', { dir: -1 });
  F(
    'd1',
    v(
      [-3, 18, -2.5],
      [10, 16, -10],
      [60, 16, -38],
      [68, 17, -38],
      [76, 16, -38],
      [60, 16, -10],
      [31, 16, 18],
      [26.5, 17, 25],
    ),
    'P',
    { poly: true },
  );
  F(
    'chgNpcb',
    v(
      [5.5, 16, 25],
      [6, 16, -20],
      [50, 16, -40],
      [70.5, 16, -52],
      [70.5, 21, -55],
      [87.5, 21, -55],
      [87.5, 16, -52],
      [60, 16, -20],
      [10, 16, 0],
      [-3, 18, 2.5],
    ),
    'G',
    { poly: true },
  );
  F('j4n', w('j4n'), 'G');
  F('j3n', w('j3n'), 'G', { dir: -1 });
  F('chgN', w('chgN'), 'G', { dir: -1 });
  F('cabChgB', w('cabChgB'), 'G', { parent: setup });
  // logic supply
  F('logic', v([25.6, 19.5, -30.5], [32, 16.5, -34], [35.5, 16.5, -31.5]), 'P', {
    size: 2.4,
    spacing: 5,
    speed: 25,
  });
  F('v5', v([54.5, 16.5, -31.5], [62, 16.5, -20], [86, 16.5, 8], [85.8, 16.5, 17.7], [85.8, 23, 17.7]), 'P', {
    size: 2.4,
    spacing: 6,
    speed: 25,
    poly: true,
  });
  // measurement
  for (let i = 0; i < 5; i++) F('bal' + i, w('bal' + i), 'M', { size: 2.4, spacing: 9, speed: 35 });
  F('adsIn', v([1, 16, -44], [4, 16, 10], [20, 16, 12], [28, 16, 4], [28, 19, 3]), 'M', {
    poly: true,
    size: 2.6,
  });
  F('i2cAds', v([16, 19, 3.2], [20, 16, -6], [55, 16, -9], [60.4, 16, -7.7], [60.4, 22, -7.7]), 'M', {
    poly: true,
    size: 2.6,
  });
  F('i2cIna', v([15.4, 15.5, -15.8], [15.4, 16, -12], [55, 16, -12], [60.4, 16, -7.7]), 'M', {
    poly: true,
    size: 2.6,
  });
  for (let k = 0; k < 3; k++) F('ds' + k, w(`ds${k}_1`), 'M', { size: 2.2, spacing: 9, speed: 30 });
  F('owire', v([0, 18, -26], [30, 16, -20], [75.6, 16, -10], [75.6, 22, -7.7]), 'M', {
    poly: true,
    size: 2.6,
  });
  // control
  F('cq1a', v([68, 22, 17.7], [68, 16, 12], [40, 16, -12], [9, 16, -12], [9, 16, -40], [9, 19, -45]), 'C', {
    poly: true,
    size: 2.6,
  });
  F('cq1b', v([9, 16, -50], [40, 16, -50], [67.96, 16, -50], [67.96, 16, -55]), 'C', {
    poly: true,
    size: 2.6,
  });
  F(
    'cq2a',
    v([70.54, 22, 17.7], [70.54, 16, 11], [42, 16, -14], [16.5, 16, -14], [16.5, 16, -40], [16.5, 19, -45]),
    'C',
    { poly: true, size: 2.6 },
  );
  F('cq2b', v([16.5, 16, -50], [45, 16, -49], [84.96, 16, -49], [84.96, 16, -55]), 'C', {
    poly: true,
    size: 2.6,
  });
  const bx = [73.08, 75.62, 62.92, 65.46];
  for (let i = 0; i < 4; i++) {
    const ox = 24 + i * 7.5,
      qx = 64 + i * 7,
      rx = 4 + i * 13;
    F(
      'cb' + i,
      v([bx[i], 22, 17.7], [bx[i], 16, 9 - i], [ox, 16, 9 - i], [ox, 16, -40], [ox, 19, -45]),
      'C',
      { poly: true, size: 2.4 },
    );
    F('cbq' + i, v([ox, 16, -50], [qx, 16, -50], [qx, 16, -46], [qx, 19, -46]), 'C', {
      poly: true,
      size: 2.4,
    });
    F('bleed' + i, v([rx - 6.35, 22.6, -65], [rx + 6.35, 22.6, -65]), 'H', {
      poly: true,
      size: 3,
      spacing: 2.5,
      speed: 18,
      line: false,
    });
  }
  F('cq3', v([70.54, 22, -7.7], [70.54, 16, -14], [54, 16, -16], [54, 16, -40], [54, 19, -45]), 'C', {
    poly: true,
    size: 2.6,
  });
  F('cq3b', v([54, 16, -50], [53.5, 16, -58], [53.46, 16, -62]), 'C', { poly: true, size: 2.6 });
  F(
    'pwm',
    v([65.46, 22, -7.7], [65.46, 16, -12.5], [90, 16, -12.5], [70, 16, -16], [8, 16, -16], [-3, 18, -14]),
    'C',
    { poly: true, size: 2.4 },
  );
  F('pwmXl', v([-3, 18, -14], [-30, 16, 4], [-58, 14, 34]), 'C', { size: 2.4 });
  F('ui', v([60.38, 22, -7.7], [60, 16, 10], [57, 16, 22], [50, 19, 24]), 'C', { poly: true, size: 2.4 });
  F('j6', w('j6_3'), 'C', { size: 2.2, spacing: 8 });
  F('j5', w('j5_3'), 'C', { size: 2.2, spacing: 8 });
  F('buzz', v([73.08, 22, -7.7], [73.08, 16, -16], [76, 16, -26], [83, 16, -24]), 'C', {
    poly: true,
    size: 2.4,
  });
  // indicators
  FX.optoGlow = R.optos.map((o) => {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: dotTex,
        color: 0xff5a2a,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0,
      }),
    );
    s.scale.set(9, 9, 9);
    s.position.set(0, 6, 0);
    o.add(s);
    return s;
  });
  FX.heat = R.bleed.map((b, i) => new Heat(encl, P(-42 + i * 13, -43, 11), 9));
  FX.buzz = new Rings(R.buzzer, V3(0, 11, 0), 0xffd23f, { max: 16, tube: 0.05 });
  FX.wifi = new Rings(R.esp, V3(-24, 4, 0), 0x7ee0ff, { max: 22, flat: true, tube: 0.03 });
  FX.spark = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: dotTex,
      color: 0xffc26a,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0,
    }),
  );
  FX.spark.scale.set(40, 40, 40);
  FX.spark.position.copy(ENC_POS).add(V3(PANEL.xout[0], PANEL.xout[1], 96));
  setup.add(FX.spark);
  // wifi packets: antenna → laptop
  const a = ENC_POS.clone().add(V3(44, 30, 5));
  const lp = V3();
  ext.laptop.updateMatrixWorld(true);
  ext.laptop.userData.fx.scr.getWorldPosition(lp);
  const mid = a.clone().lerp(lp, 0.5);
  mid.y += 260;
  FX.wifiCurve = new THREE.QuadraticBezierCurve3(a, mid, lp);
  FX.packets = [];
  // labels
  FX.cellLbl = R.cells.map((c, i) => {
    const l = label3d('C' + (i + 1), 'v', c, V3(0, 30, 0));
    l.visible = false;
    return l;
  });
  FX.fetLbl = [R.q1, R.q2, R.q3].map((q, i) => {
    const l = label3d(['Q1', 'Q2', 'Q3'][i], 'ok', q, [V3(-10, 44, 0), V3(10, 34, 0), V3(-6, 22, 8)][i]);
    l.visible = false;
    return l;
  });
  FX.socLbl = label3d('', 'v', R.holder, V3(0, 46, -10));
  FX.socLbl.visible = false;
  FX.xlLbl = label3d('', 'hot', R.xl4015, V3(-3, 26, 0));
  FX.xlLbl.visible = false;
  FX.loadLbl = label3d('', 'ok', R.ledload, V3(0, 112, 0));
  FX.loadLbl.visible = false;
}
function wifiPulse() {
  if (!FX.wifiCurve || !simVisible()) return;
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: dotTex,
      color: 0x7ee0ff,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  s.scale.set(8, 8, 8);
  mainScene.add(s);
  FX.packets.push({ s, t: 0 });
  if (R.esp) {
    const l = om(R.esp.userData.fx.led2);
    l.emissiveIntensity = 3;
    setTimeout(() => (l.emissiveIntensity = 0), 160);
  }
}
const simVisible = () => MODE === 'sim' || MODE === 'final';
let audioCtx = null,
  buzzOsc = null,
  buzzGain = null;
function buzzerSound(on) {
  if (!$('#tgSound').checked) on = false;
  if (on && !audioCtx) {
    try {
      audioCtx = new AudioContext();
      buzzOsc = audioCtx.createOscillator();
      buzzGain = audioCtx.createGain();
      buzzOsc.type = 'square';
      buzzOsc.frequency.value = 2600;
      buzzGain.gain.value = 0;
      buzzOsc.connect(buzzGain).connect(audioCtx.destination);
      buzzOsc.start();
    } catch (e) {
      return;
    }
  }
  if (!buzzGain) return;
  const beep = on && ((performance.now() / 260) | 0) % 2 === 0;
  buzzGain.gain.setTargetAtTime(beep ? 0.035 : 0, audioCtx.currentTime, 0.01);
}

/* per-frame visual update */
function updateSimVisuals(dt, active, labelsOn = active) {
  const catOn = {
    P: $('#tgFlowP').checked,
    G: $('#tgFlowP').checked,
    H: $('#tgFlowP').checked,
    M: $('#tgFlowM').checked,
    C: $('#tgFlowC').checked,
    W: $('#tgFlowW').checked,
  };
  const loadFlow =
    SIM.q.q2 &&
    SIM.loadOn &&
    SIM.esp !== false &&
    (SIM.I < 0 || SIM.Ichg > 0) &&
    I_LOAD + SIM.extraLoad > 0 &&
    SIM.loadOn;
  const loadI = loadFlow ? (SIM.short ? 8.6 : I_LOAD + SIM.extraLoad) : 0;
  const chg = SIM.Ichg > 0;
  const net = SIM.I;
  const show = active;
  const set = (n, on, dir, boost) => {
    const f = FL[n];
    if (!f) return;
    f.on = show && on;
    if (dir) f.dir = dir;
    if (boost) f.boost = boost;
  };
  const sh = SIM.short ? 6 : 1;
  const ld = loadI > 0;
  // shared pack path direction follows the sign of net current
  const packDir = net >= 0 ? -1 : 1;
  const packOn = Math.abs(net) > 0.05 || ld || chg;
  ['packP', 'fuseOut', 'pcbP'].forEach((n) =>
    set(n, packOn, packDir, sh * clamp(Math.abs(net) / 0.5, 0.5, 2.2)),
  );
  set('packN', packOn, -packDir, sh * clamp(Math.abs(net) / 0.5, 0.5, 2.2));
  set('loadP', ld, -1, sh);
  set('cabLoadR', ld, 1, sh);
  set('loadN', ld, 1, sh);
  set('cabLoadB', ld, -1, sh);
  set('pcbN', ld, 1, sh);
  ['cabChgR'].forEach((n) => set(n, chg, -1));
  ['chgP', 'q3', 'j3p', 'xl', 'd1'].forEach((n) => set(n, chg, 1));
  set('j4p', chg, -1);
  ['chgNpcb', 'j4n'].forEach((n) => set(n, chg, 1));
  set('j3n', chg, -1);
  set('chgN', chg, -1);
  set('cabChgB', chg, 1);
  set('logic', SIM.esp, 1);
  set('v5', SIM.esp, 1);
  for (let i = 0; i < 5; i++) set('bal' + i, SIM.esp, 1);
  ['adsIn', 'i2cAds', 'i2cIna', 'ds0', 'ds1', 'ds2', 'owire'].forEach((n) => set(n, SIM.esp, 1, 1));
  set('cq1a', SIM.esp && SIM.q.q1);
  set('cq1b', SIM.esp && SIM.q.q1);
  set('cq2a', SIM.esp && SIM.q.q2);
  set('cq2b', SIM.esp && SIM.q.q2);
  for (let i = 0; i < 4; i++) {
    set('cb' + i, SIM.bal[i]);
    set('cbq' + i, SIM.bal[i]);
    set('bleed' + i, SIM.bal[i]);
  }
  set('cq3', SIM.esp && SIM.q.q3);
  set('cq3b', SIM.esp && SIM.q.q3);
  set('pwm', SIM.esp && chg);
  set('pwmXl', SIM.esp && chg);
  set('ui', SIM.esp);
  set('j6', SIM.esp);
  set('j5', SIM.esp);
  set('buzz', SIM.buzz);
  // fault highlight: the faulty measurement flows run faster
  if (SIM.stage >= 1 || SIM.latched) {
    const m = { ov: 'bal2', uv: 'bal0', oc: 'i2cIna', sc: 'i2cIna', ot: 'ds1', sensor: 'ds0' }[SIM.scen];
    if (FL[m]) FL[m].boost = 3;
  }
  for (const k in FL) FL[k].update(dt, catOn[FL[k].cat]);
  // optos
  const optoOn = [
    SIM.esp && SIM.q.q1,
    SIM.esp && SIM.q.q2,
    ...SIM.bal.map((b) => b && SIM.esp),
    SIM.esp && SIM.q.q3,
  ];
  FX.optoGlow.forEach((s, i) => {
    s.material.opacity += ((show && optoOn[i] ? 0.95 : 0) - s.material.opacity) * Math.min(1, dt * 10);
    s.visible = s.material.opacity > 0.01;
  });
  // bleed heat
  R.bleed.forEach((b, i) => {
    const f = b.userData.fx.body;
    const k = show && SIM.bal[i] ? 1 : 0;
    f.emissive.setHex(0xff5a14);
    f.emissiveIntensity += (k * 0.9 - f.emissiveIntensity) * Math.min(1, dt * 1.5);
    FX.heat[i].update(dt, show && SIM.bal[i]);
  });
  FX.buzz.update(dt, show && SIM.buzz);
  buzzerSound(show && SIM.buzz);
  FX.wifi.update(dt, show && SIM.esp && catOn.W);
  // packets
  FX.packets = FX.packets.filter((p) => {
    p.t += dt * 0.9;
    if (p.t >= 1 || !catOn.W) {
      mainScene.remove(p.s);
      p.s.material.dispose();
      return false;
    }
    FX.wifiCurve.getPoint(p.t, p.s.position);
    p.s.material.opacity = Math.sin(p.t * Math.PI);
    return true;
  });
  // spark on short
  FX.spark.material.opacity = show && SIM.short && SIM.q.q2 ? 0.6 + Math.random() * 0.4 : 0;
  FX.spark.visible = FX.spark.material.opacity > 0;
  // LEDs
  setLED(R.leds[0], true, 1);
  setLED(R.leds[1], chg, 1);
  setLED(R.leds[2], SIM.latched || SIM.stage >= 6, 1);
  // load light & XL leds & adapter
  const lk = ld ? 1 : 0;
  SIM._lk = (SIM._lk ?? 1) + (lk - (SIM._lk ?? 1)) * Math.min(1, dt * (lk ? 6 : 14));
  setLoadLight(R.ledload, SIM._lk);
  const xf = R.xl4015.userData.fx;
  om(xf.ledR).emissiveIntensity = chg ? 2 : 0;
  om(xf.ledB).emissiveIntensity = SIM.full && SIM.base === 'charge' ? 2 : 0;
  const tm = om(xf.tor);
  tm.emissive.setHex(0xff8a2a);
  tm.emissiveIntensity = chg ? 0.25 + 0.2 * Math.sin(performance.now() / 90) : 0;
  om(R.adapter.userData.fx.led).emissiveIntensity = SIM.base === 'charge' ? 2.5 : 0;
  om(R.esp.userData.fx.led).emissiveIntensity = SIM.esp ? 1.5 : 0;
  // reset-button animation
  if (SIM.btnAnim > 0) {
    SIM.btnAnim -= dt;
    R.button.userData.fx.cap.position.z = SIM.btnAnim > 0.17 ? -1.6 : 0;
  } else R.button.userData.fx.cap.position.z = 0;
  if (SIM.refused > 0) SIM.refused -= dt;
  // labels
  {
    const show = labelsOn;
    FX.cellLbl.forEach((l, i) => {
      l.visible = show;
      if (!show) return;
      const v = SIM.V[i];
      l.userData.el.textContent = `C${i + 1} ${v.toFixed(3)} V` + (SIM.bal[i] ? ' · bleeding' : '');
      l.userData.el.className = 'l3 ' + (v > LIM.ov || v < LIM.uv ? 'bad' : SIM.bal[i] ? 'hot' : 'v');
    });
    FX.fetLbl.forEach((l, i) => {
      l.visible = show;
      if (!show) return;
      const on = [SIM.q.q1, SIM.q.q2, SIM.q.q3][i];
      l.userData.el.textContent =
        ['Q1 charge FET', 'Q2 discharge FET', 'Q3 charger switch'][i] + (on ? ' ON' : ' OFF');
      l.userData.el.className = 'l3 ' + (on ? 'ok' : i === 2 ? '' : 'bad');
    });
    FX.socLbl.visible = show;
    if (show)
      FX.socLbl.userData.el.innerHTML = `Pack ${SIM.pack.toFixed(2)} V · SOC ${(socAvg() * 100).toFixed(0)} % <span style="display:inline-block;width:60px;height:7px;border:1px solid #4ea8ff;border-radius:2px;margin-left:5px;vertical-align:0;position:relative"><i style="position:absolute;left:0;top:0;bottom:0;width:${(socAvg() * 100).toFixed(0)}%;background:#3ddc84"></i></span>`;
    FX.xlLbl.visible = show && SIM.base === 'charge';
    if (FX.xlLbl.visible)
      FX.xlLbl.userData.el.textContent = chg
        ? `XL4015 · ${SIM.chgStage} · ${SIM.chgStage === 'CC' ? SIM.Ichg.toFixed(2) + ' A' : '14.40 V'}`
        : SIM.full
          ? 'XL4015 · charge complete'
          : 'XL4015 · off';
    FX.loadLbl.visible = show;
    if (show) {
      FX.loadLbl.userData.el.textContent = ld ? `LED load ON · ${loadI.toFixed(2)} A` : 'LED load OFF';
      FX.loadLbl.userData.el.className = 'l3 ' + (ld ? 'ok' : 'bad');
    }
  }
  // OLED at 2 Hz
  SIM.oledT += dt;
  if (SIM.oledT > 0.5 || SIM.latched) {
    SIM.oledT = 0;
    drawOLED();
  }
}

export {
  FL,
  FX,
  C,
  buildFlows,
  wifiPulse,
  simVisible,
  audioCtx,
  buzzOsc,
  buzzGain,
  buzzerSound,
  updateSimVisuals,
};
