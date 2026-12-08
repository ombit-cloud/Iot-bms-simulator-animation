import { $, REDUCED, clamp } from '../core/utils.js';
import { logEvent } from '../ui/log.js';
import { R } from '../assembly/assembly.js';
import { alertOutline } from '../core/scene.js';
import { wifiPulse } from '../app/flows.js';
import { dashCanvas, dashTex, oledCanvas, oledTex } from '../core/screens.js';
import { FONT_D, FONT_M, FONT_S, txt } from '../core/helpers.js';

import {
  BALANCE,
  CAP,
  I_LOAD,
  I_LOGIC,
  LIM,
  bleedCurrent,
  ccCvCurrent,
  checkLimit,
  ocv,
  selectBalanceCells,
  socDelta,
  terminalVoltage,
} from './battery-model.js';

/* ============================== SIM STATE ============================== */
const SCEN = {
  ov: {
    name: 'Over-voltage',
    base: 'charge',
    clear: 'Stop charging, let the cell relax',
    note: `Charging; cell 2 rises past ${LIM.ov.toFixed(2)} V. Only the charge path is cut (Q1 + charger switch Q3); the load may keep running.`,
    cut: { q1: 0, q3: 0 },
  },
  uv: {
    name: 'Under-voltage',
    base: 'normal',
    clear: 'Plug in the charger (cell recovers)',
    note: `Discharging; weak cell 1 sags below ${LIM.uv.toFixed(2)} V. Only the discharge FET Q2 opens; charging is still allowed.`,
    cut: { q2: 0 },
  },
  oc: {
    name: 'Over-current',
    base: 'normal',
    clear: 'Remove the extra load',
    note: `Extra load pushes the pack above ${LIM.oc} A (the LOAD OUT rating) for 0.5 s. Q2 opens.`,
    cut: { q2: 0 },
  },
  sc: {
    name: 'Short circuit',
    base: 'normal',
    clear: 'Remove the short',
    note: `LOAD OUT shorted: current spikes past the 8 A trip (INA226 clips at ≈8.2 A). Both FETs open within one 50 ms protection cycle. Manual reset only.`,
    cut: { q1: 0, q2: 0 },
    manual: true,
  },
  ot: {
    name: 'Over-temperature',
    base: 'normal',
    clear: 'Let the pack cool down',
    note: `Pack sensor T2 climbs above ${LIM.ot} °C (as when warmed with a hot-air gun in the demo). Both FETs and the charger are cut.`,
    cut: { q1: 0, q2: 0, q3: 0 },
  },
  sensor: {
    name: 'Temperature sensor fault',
    base: 'normal',
    clear: 'Reconnect / fix the sensor',
    note: 'DS18B20 #1 reads a stuck 85.0 °C (conversion not finishing). An unknown temperature is treated as unsafe. Manual reset only.',
    cut: { q1: 0, q2: 0, q3: 0 },
    manual: true,
  },
  failsafe: {
    name: 'ESP32 crash (fail-safe)',
    base: 'normal',
    clear: '—',
    note: 'The ESP32 resets with the load running. Every optocoupler LED goes dark, the 100 kΩ pull-downs pull both gates to 0 V and the load drops instantly, then recovers when the firmware restarts.',
    cut: { q1: 0, q2: 0 },
  },
};
const SIM = {
  mode: 'normal',
  base: 'normal',
  loadOn: true,
  soc: [0.68, 0.68, 0.68, 0.68],
  vOff: [0, 0, 0, 0],
  V: [3.3, 3.3, 3.3, 3.3],
  pack: 13.2,
  I: -0.43,
  Ichg: 0,
  T: [28, 28.4, 30.5],
  Tread: [28, 28.4, 30.5],
  chgOn: false,
  chgStage: 'CC',
  full: false,
  bal: [false, false, false, false],
  balPause: 0,
  balClock: 0,
  balDone: false,
  q: { q1: true, q2: true, q3: false },
  esp: true,
  espBoot: 0,
  scen: 'ov',
  fault: null,
  cond: false,
  condT: 0,
  trigT: -1,
  ocT: 0,
  stage: -1,
  stageT: 0,
  latched: false,
  msg: '',
  ts: 20,
  btnAnim: 0,
  pubT: 0,
  hist: [],
  chgHist: [],
  oledT: 0,
  buzz: false,
  short: false,
  extraLoad: 0,
};

function simSetMode(m, opts = {}) {
  clearFaultVisuals();
  SIM.fault = null;
  SIM.latched = false;
  SIM.cond = false;
  SIM.trigT = -1;
  SIM.stage = -1;
  SIM.short = false;
  SIM.extraLoad = 0;
  SIM.buzz = false;
  SIM.q = { q1: true, q2: true, q3: false };
  SIM.esp = true;
  SIM.vOff = [0, 0, 0, 0];
  SIM.bal = [false, false, false, false];
  SIM.balDone = false;
  SIM.full = false;
  SIM.balAnn = [];
  SIM.refused = 0;
  SIM.T = [28, 28.4, 30.5];
  SIM.Tread = SIM.T.slice();
  SIM.mode = m;
  let base = m;
  if (m === 'fault') base = SCEN[SIM.scen].base;
  SIM.base = base;
  if (base === 'normal') {
    SIM.soc = [0.68, 0.675, 0.682, 0.678];
    SIM.loadOn = opts.load ?? true;
    SIM.ts = 20;
  }
  if (base === 'charge') {
    SIM.soc = [0.62, 0.615, 0.622, 0.618];
    SIM.q.q3 = true;
    SIM.chgStage = 'CC';
    SIM.chgHist = [];
    SIM.loadOn = m === 'fault';
    SIM.ts = 90;
  }
  if (base === 'balance') {
    SIM.soc = [0.96, 0.96, 0.96, 0.96];
    SIM.vOff = [0.005, 0.01, 0.052, 0.008];
    SIM.loadOn = false;
    SIM.ts = 1;
    SIM.balClock = 0;
  }
  if (m === 'fault' && SIM.scen === 'ov') SIM.soc = [0.9, 0.9, 0.9, 0.9];
  $('#tgLoad').checked = SIM.loadOn;
  computeCells();
  const names = {
    normal: 'Normal operation — the pack is powering the LED load',
    charge: 'Charging Mode — 19 V adapter connected to CHARGE IN',
    balance: 'Cell Balancing Mode — cell 3 is 40+ mV higher than the rest',
    fault: 'Fault Protection Mode — ' + SCEN[SIM.scen].name,
  };
  logEvent(names[m], m === 'fault' ? 'f' : m === 'charge' ? 'c' : m === 'balance' ? 'y' : 'k', 'MODE');
  updateSimUI(true);
}
function computeCells() {
  const I = SIM.I;
  for (let i = 0; i < 4; i++) SIM.V[i] = terminalVoltage(SIM.soc[i], I, SIM.vOff[i]);
  SIM.pack = SIM.V.reduce((a, b) => a + b, 0);
}
function simStep(dt) {
  if (SIM.espBoot > 0) {
    SIM.espBoot -= dt;
    if (SIM.espBoot <= 0) {
      SIM.esp = true;
      SIM.q.q1 = true;
      SIM.q.q2 = true;
      SIM.fault = null;
      logEvent('Firmware restarted → optocouplers lit → both FETs back ON, load returns', 'k', 'ESP32');
    }
  }
  const ts = SIM.ts;
  // ----- currents -----
  let Iload = 0;
  const dsgPath = SIM.q.q2 && SIM.esp !== false;
  if (SIM.loadOn) Iload = I_LOAD + SIM.extraLoad;
  if (SIM.short) Iload = 8.6;
  if (!dsgPath) Iload = 0;
  let Ichg = 0;
  const chgPath = SIM.q.q1 && SIM.q.q3 && SIM.esp;
  if (chgPath && !SIM.full) {
    let ocvSum = 0;
    for (let i = 0; i < 4; i++) ocvSum += ocv(SIM.soc[i]) + SIM.vOff[i];
    const cc = ccCvCurrent(ocvSum);
    Ichg = cc.current;
    SIM.chgStage = cc.stage;
    if (cc.done) {
      SIM.full = true;
      logEvent('Charge current tapered below C/20 — charging complete, charger switched off', 'c', 'CHG');
      SIM.q.q3 = false;
    }
  }
  SIM.Ichg = Ichg;
  const logic = SIM.esp ? I_LOGIC : 0.005;
  SIM.I = Ichg - Iload - logic;
  // ----- SOC & balancing -----
  const dSoc = socDelta(SIM.I, dt * ts, CAP);
  for (let i = 0; i < 4; i++) SIM.soc[i] = clamp(SIM.soc[i] + dSoc, 0, 1);
  if (SIM.base === 'balance' && SIM.mode === 'balance') balanceLogic(dt);
  // ----- temperatures -----
  const Iabs = Math.abs(SIM.I);
  const tgt = [
    28 + Iabs * 1.5,
    28.4 + Iabs * 1.7,
    29.5 + Iabs * Iabs * 3.2 + (SIM.bal.some((b) => b) ? 1.5 : 0),
  ];
  for (let i = 0; i < 3; i++) {
    if (i === 1 && SIM.mode === 'fault' && SIM.scen === 'ot' && SIM.trigT >= 0) continue;
    SIM.T[i] += (tgt[i] - SIM.T[i]) * Math.min(1, dt * 0.25);
  }
  // ----- fault scenario conditions -----
  if (SIM.mode === 'fault') faultConditions(dt);
  computeCells();
  SIM.Tread = SIM.T.slice();
  if (SIM.mode === 'fault' && SIM.scen === 'sensor' && SIM.cond) SIM.Tread[0] = 85.0;
  if (SIM.mode === 'fault' && SIM.esp) protectionCheck(dt);
  if (SIM.stage >= 0) faultSequence(dt);
  // history
  SIM.pubT += dt;
  if (SIM.pubT >= 1) {
    SIM.pubT = 0;
    publish();
  }
  if (SIM.base === 'charge') {
    SIM.chgT = (SIM.chgT || 0) + dt;
    if (SIM.chgT > 0.25) {
      SIM.chgT = 0;
      SIM.chgHist.push([SIM.pack, SIM.Ichg]);
      if (SIM.chgHist.length > 160) SIM.chgHist.shift();
    }
  }
}
function balanceLogic(dt) {
  SIM.balClock += dt;
  const sampling = SIM.balClock % 2.2 > 1.95; // all bleeds off before each sample (100 ms real; slowed down to be visible)
  const vmin = Math.min(...SIM.V),
    spread = Math.max(...SIM.V) - vmin;
  if (!SIM.balDone && spread < 0.006) {
    SIM.balDone = true;
    SIM.bal = [false, false, false, false];
    logEvent(`Cells matched: spread ${(spread * 1000).toFixed(0)} mV — all bleed channels off`, 'k', 'BAL');
  }
  if (SIM.balDone) return;
  const order = selectBalanceCells(SIM.V, BALANCE);
  const want = [0, 1, 2, 3].map((i) => order.includes(i) && !sampling);
  want.forEach((w, i) => {
    if (w && !SIM.bal[i] && !SIM.balAnn?.[i]) {
      SIM.balAnn = SIM.balAnn || [];
      SIM.balAnn[i] = 1;
      logEvent(
        `Cell ${i + 1} = ${SIM.V[i].toFixed(3)} V is highest → GPIO${[27, 14, 32, 33][i]} HIGH → OK${i + 3} → Q${i + 4} 2N7000 ON → bleeding ≈${(bleedCurrent(SIM.V[i]) * 1000).toFixed(0)} mA`,
        'y',
        'BAL',
      );
    }
  });
  SIM.bal = want;
  SIM.balSampling = sampling;
  for (let i = 0; i < 4; i++) if (SIM.bal[i]) SIM.vOff[i] = Math.max(-0.002, SIM.vOff[i] - 0.0024 * dt);
}
function faultConditions(dt) {
  const s = SIM.scen;
  if (SIM.trigT < 0) return;
  SIM.trigT += dt;
  const t = SIM.trigT;
  if (s === 'ov') {
    if (SIM.cond) SIM.vOff[1] = Math.min(0.24, SIM.vOff[1] + dt * 0.06);
    else SIM.vOff[1] = Math.max(0, SIM.vOff[1] - dt * 0.05);
  }
  if (s === 'uv') {
    if (SIM.cond) SIM.vOff[0] = Math.max(-0.86, SIM.vOff[0] - dt * 0.3);
    else SIM.vOff[0] = Math.min(0, SIM.vOff[0] + dt * 0.35);
  }
  if (s === 'oc') SIM.extraLoad = SIM.cond ? Math.min(1.5, SIM.extraLoad + dt * 0.7) : 0;
  if (s === 'sc') SIM.short = SIM.cond;
  if (s === 'ot') {
    if (SIM.cond) SIM.T[1] = Math.min(64, SIM.T[1] + dt * 7.5);
  }
  if (s === 'ot' && !SIM.cond) SIM.T[1] = Math.max(29, SIM.T[1] - dt * 6);
}
function protectionCheck(dt) {
  if (SIM.latched || SIM.stage >= 0) return;
  const s = SIM.scen;
  let hit = null;
  if (s === 'oc') SIM.ocT = -SIM.I > LIM.oc ? SIM.ocT + dt : 0;
  if (['ov', 'uv', 'oc', 'sc', 'ot'].includes(s))
    hit = checkLimit(s, { cells: SIM.V, current: SIM.I, overCurrentFor: SIM.ocT, temp: SIM.T[1] });
  if (s === 'sensor' && SIM.cond && SIM.trigT > 1.2)
    hit = 'DS18B20 #1 stuck at 85.0 °C — temperature unknown';
  if (hit) {
    SIM.msg = hit;
    SIM.stage = 0;
    SIM.stageT = 0;
    SIM.fault = s;
  }
}
function faultTarget() {
  const s = SIM.scen;
  if (s === 'ov' || s === 'uv') return [R.cells[s === 'ov' ? 1 : 0]];
  if (s === 'oc' || s === 'sc') return [R.ina];
  if (s === 'ot') return [R.ds[1]];
  if (s === 'sensor') return [R.ds[0]];
  return [R.esp];
}
function faultSequence(dt) {
  SIM.stageT += dt;
  const s = SCEN[SIM.scen];
  const step = REDUCED ? 0.15 : 0.6;
  const want = Math.floor(SIM.stageT / step);
  while (SIM.stage < want && SIM.stage < 7) {
    SIM.stage++;
    const st = SIM.stage;
    if (st === 1) {
      alertOutline.selectedObjects = faultTarget();
      logEvent(SIM.msg, 'f', 'SENSE');
    }
    if (st === 2) {
      alertOutline.selectedObjects = [...faultTarget(), R.esp];
      logEvent('ESP32 protection task (core 1, 20 Hz) detects the fault and latches it', 'f', 'ESP32');
    }
    if (st === 3) {
      const cut = Object.keys(s.cut);
      const txt2 = cut
        .map((k) =>
          k === 'q1'
            ? 'GPIO25 LOW → OK1 LED dark'
            : k === 'q2'
              ? 'GPIO26 LOW → OK2 LED dark'
              : 'GPIO17 LOW → OK7 dark',
        )
        .join(' · ');
      logEvent(txt2 + ' → 100 kΩ pull-downs drag the gates to 0 V', 'y', 'DRIVE');
      const idx = { q1: 0, q2: 1, q3: 6 };
      alertOutline.selectedObjects = cut.map((k) => R.optos[idx[k]]);
    }
    if (st === 4) {
      Object.assign(SIM.q, Object.fromEntries(Object.keys(s.cut).map((k) => [k, false])));
      const fets = Object.keys(s.cut).map(
        (k) => ({ q1: 'Q1 (charge)', q2: 'Q2 (discharge)', q3: 'Q3 (charger switch)' })[k],
      );
      logEvent(fets.join(' + ') + ' switched OFF', 'f', 'FET');
      alertOutline.selectedObjects = Object.keys(s.cut).map((k) => ({ q1: R.q1, q2: R.q2, q3: R.q3 })[k]);
      if (SIM.scen === 'sc') SIM.short = false;
    }
    if (st === 5) {
      const loadCut = !SIM.q.q2;
      logEvent(
        loadCut
          ? 'Current path broken — LED demo load goes dark'
          : 'Charge current stops — discharge FET stays on, the load keeps running',
        loadCut ? 'f' : 'c',
        'POWER',
      );
      alertOutline.selectedObjects = loadCut ? [R.ledload] : [R.xl4015];
    }
    if (st === 6) {
      SIM.latched = true;
      SIM.buzz = true;
      logEvent('Red FAULT LED on, buzzer sounding (GPIO16 → BC547)', 'f', 'ALARM');
      alertOutline.selectedObjects = [R.leds[2], R.buzzer];
    }
    if (st === 7) {
      logEvent(
        'OLED shows the fault; MQTT publishes {"fault":"' + SIM.scen.toUpperCase() + '"} to the dashboard',
        'm',
        'IoT',
      );
      alertOutline.selectedObjects = [R.oled];
      publish();
      SIM.stage = -1;
      setTimeout(() => {
        if (SIM.latched) alertOutline.selectedObjects = faultTarget();
      }, 1400);
      break;
    }
  }
}
function clearFaultVisuals() {
  alertOutline.selectedObjects = [];
}
function triggerFault() {
  if (SIM.mode !== 'fault') return;
  if (SIM.latched || SIM.stage >= 0) {
    logEvent('A fault is already latched — clear the condition and press Reset Fault first', '', 'INFO');
    return;
  }
  const s = SIM.scen;
  if (s === 'failsafe') {
    SIM.esp = false;
    SIM.q.q1 = false;
    SIM.q.q2 = false;
    SIM.espBoot = 3.2;
    SIM.fault = 'failsafe';
    logEvent('ESP32 reset pressed with the load running — all GPIOs float LOW', 'f', 'ESP32');
    logEvent('Opto LEDs dark → 100 kΩ pull-downs → Q1 & Q2 OFF → load drops instantly', 'f', 'FAIL-SAFE');
    alertOutline.selectedObjects = [R.esp, R.q1, R.q2];
    setTimeout(() => {
      if (SIM.esp) alertOutline.selectedObjects = [];
    }, 3600);
    return;
  }
  SIM.cond = true;
  SIM.trigT = 0;
  SIM.ocT = 0;
  if (s === 'sc') {
    SIM.short = true;
  }
  logEvent(
    {
      ov: 'Simulating a cell that charges faster than the rest…',
      uv: 'Simulating a weak cell sagging under load…',
      oc: 'Adding an extra load…',
      sc: 'Shorting LOAD OUT!',
      ot: 'Heating the pack sensor (hot-air gun)…',
      sensor: 'DS18B20 #1 conversion stops finishing…',
    }[s],
    'f',
    'TEST',
  );
}
function clearCondition() {
  if (SIM.mode !== 'fault' || SIM.scen === 'failsafe') return;
  if (!SIM.cond) {
    logEvent('Nothing to clear yet — trigger the fault first', '', 'INFO');
    return;
  }
  SIM.cond = false;
  if (SIM.scen === 'ov') SIM.q.q3 = false;
  if (SIM.scen === 'uv') SIM.soc = SIM.soc.map((v) => Math.max(v, 0.3));
  logEvent('Condition being cleared: ' + SCEN[SIM.scen].clear.toLowerCase(), 'm', 'TEST');
}
function condPresent() {
  const s = SIM.scen;
  if (s === 'ov') return Math.max(...SIM.V) > LIM.ovClear;
  if (s === 'uv') return Math.min(...SIM.V) < LIM.uvClear;
  if (s === 'oc') return SIM.cond || SIM.extraLoad > 0.05;
  if (s === 'sc') return SIM.cond;
  if (s === 'ot') return SIM.T[1] > LIM.otClear;
  if (s === 'sensor') return SIM.cond;
  return false;
}
function resetFault() {
  if (SIM.mode !== 'fault') return;
  pressButtonAnim();
  if (!SIM.latched) {
    logEvent('Reset pressed — no fault is latched', '', 'RESET');
    return;
  }
  if (condPresent()) {
    SIM.refused = 2.5;
    logEvent('RESET REFUSED — the fault condition is still present', 'f', 'RESET');
    return;
  }
  SIM.latched = false;
  SIM.buzz = false;
  SIM.fault = null;
  SIM.trigT = -1;
  SIM.vOff = [0, 0, 0, 0];
  SIM.q.q1 = true;
  SIM.q.q2 = true;
  SIM.q.q3 = SCEN[SIM.scen].base === 'charge' && SIM.scen !== 'ov';
  clearFaultVisuals();
  logEvent('Condition cleared + RESET (GPIO34) → FETs back ON, system returns to normal', 'k', 'RESET');
}
function pressButtonAnim() {
  SIM.btnAnim = 0.35;
}

/* ============================== PUBLISH / DASHBOARD ============================== */
function socAvg() {
  return SIM.soc.reduce((a, b) => a + b, 0) / 4;
}
function statusWord() {
  if (!SIM.esp) return 'REBOOTING';
  if (SIM.latched || SIM.stage >= 0) return 'FAULT';
  if (SIM.bal.some((b) => b) || (SIM.mode === 'balance' && !SIM.balDone)) return 'BALANCING';
  if (SIM.Ichg > 0) return 'CHARGING ' + SIM.chgStage;
  if (SIM.I < -0.1) return 'DISCHARGING';
  return 'IDLE';
}
function publish() {
  if (!SIM.esp) return;
  SIM.hist.push([SIM.pack, SIM.I]);
  if (SIM.hist.length > 70) SIM.hist.shift();
  wifiPulse();
  drawDashboard();
}
const _dash = { last: 0 };
function rr(c, x, y, w, h, r, fill, stroke) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = 1.5;
    c.stroke();
  }
}
function drawDashboard() {
  const c = dashCanvas.getContext('2d'),
    W = 1280,
    H = 800;
  const bg = '#0e1216',
    card = '#151b21',
    line = '#26303a',
    fg = '#e7eaee',
    mu = '#8e99a6';
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  // header
  c.fillStyle = '#11161b';
  c.fillRect(0, 0, W, 72);
  c.fillStyle = line;
  c.fillRect(0, 72, W, 1);
  txt(c, 'BMS Monitor', 32, 36, 28, fg, 'left', FONT_D, 800);
  txt(c, 'pack1 · ESP32-BMS · 4S LiFePO4 12.8 V 1500 mAh', 220, 37, 16, mu, 'left', FONT_M, 400);
  const st = statusWord();
  const stc = st.startsWith('FAULT')
    ? '#ff3b3b'
    : st.startsWith('CHARG')
      ? '#ffab2e'
      : st.startsWith('BAL')
        ? '#ffd23f'
        : st === 'REBOOTING'
          ? '#8e99a6'
          : '#3ddc84';
  rr(c, W - 420, 20, 170, 34, 17, null, stc);
  c.fillStyle = stc;
  c.beginPath();
  c.arc(W - 400, 37, 6, 0, 7);
  c.fill();
  txt(c, st, W - 386, 38, 15, stc, 'left', FONT_M, 600);
  c.fillStyle = SIM.esp ? '#3ddc84' : '#ff3b3b';
  c.beginPath();
  c.arc(W - 225, 37, 5, 0, 7);
  c.fill();
  txt(c, SIM.esp ? 'MQTT connected' : 'MQTT offline', W - 214, 38, 14, mu, 'left', FONT_M, 500, 190);
  // tiles
  const tiles = [
    ['PACK VOLTAGE', SIM.pack.toFixed(2), 'V', fg],
    ['CURRENT', (SIM.I >= 0 ? '+' : '−') + Math.abs(SIM.I).toFixed(2), 'A', SIM.I > 0.02 ? '#ffab2e' : fg],
    ['STATE OF CHARGE', (socAvg() * 100).toFixed(0), '%', '#3ddc84'],
    ['TEMPERATURE', Math.max(...SIM.Tread).toFixed(1), '°C', Math.max(...SIM.Tread) > 50 ? '#ff3b3b' : fg],
  ];
  tiles.forEach(([k, v, u, col], i) => {
    const x = 32 + i * 308,
      y = 96;
    rr(c, x, y, 292, 150, 12, card, line);
    txt(c, k, x + 20, y + 30, 14, mu, 'left', FONT_S, 600);
    txt(c, v, x + 20, y + 88, 58, col, 'left', FONT_M, 500);
    c.font = `500 58px ${FONT_M}`;
    const w = c.measureText(v).width;
    txt(c, u, x + 28 + w, y + 96, 24, mu, 'left', FONT_M);
    if (i === 1)
      txt(
        c,
        SIM.I > 0.02 ? 'charging' : SIM.I < -0.02 ? 'discharging' : 'idle',
        x + 20,
        y + 128,
        14,
        mu,
        'left',
      );
    if (i === 2) {
      rr(c, x + 20, y + 120, 252, 10, 5, '#0d1115');
      rr(c, x + 20, y + 120, 252 * socAvg(), 10, 5, '#3ddc84');
    }
    if (i === 3)
      txt(
        c,
        `T1 ${SIM.Tread[0].toFixed(1)}  T2 ${SIM.Tread[1].toFixed(1)}  T3(FET) ${SIM.Tread[2].toFixed(1)}`,
        x + 20,
        y + 128,
        13,
        mu,
        'left',
        FONT_M,
      );
  });
  // cells
  rr(c, 32, 266, 500, 300, 12, card, line);
  txt(c, 'CELL VOLTAGES', 52, 294, 14, mu, 'left', FONT_S, 600);
  const vmin = Math.min(...SIM.V),
    vmax = Math.max(...SIM.V);
  txt(c, `spread ${((vmax - vmin) * 1000).toFixed(0)} mV`, 512, 294, 14, mu, 'right', FONT_M);
  const yv = (v) => 540 - ((clamp(v, 2.4, 3.75) - 2.4) / (3.75 - 2.4)) * 210;
  c.strokeStyle = 'rgba(255,59,59,.6)';
  c.setLineDash([6, 5]);
  c.beginPath();
  c.moveTo(56, yv(3.65));
  c.lineTo(510, yv(3.65));
  c.moveTo(56, yv(2.5));
  c.lineTo(510, yv(2.5));
  c.stroke();
  c.setLineDash([]);
  txt(c, 'OV 3.65', 508, yv(3.65) - 10, 11, '#ff8a8a', 'right', FONT_M);
  txt(c, 'UV 2.50', 508, yv(2.5) - 10, 11, '#ff8a8a', 'right', FONT_M);
  SIM.V.forEach((v, i) => {
    const x = 78 + i * 108,
      top = yv(v);
    const bad = v > LIM.ov || v < LIM.uv;
    const col = bad ? '#ff3b3b' : SIM.bal[i] ? '#ffab2e' : '#4ea8ff';
    rr(c, x, 330, 62, 210, 6, '#0d1115');
    rr(c, x, top, 62, 540 - top, 6, col);
    txt(c, v.toFixed(3), x + 31, 314, 17, fg, 'center', FONT_M, 500);
    txt(
      c,
      'C' + (i + 1) + (SIM.bal[i] ? ' · bleed' : ''),
      x + 31,
      556,
      12,
      SIM.bal[i] ? '#ffd59a' : mu,
      'center',
      FONT_M,
    );
  });
  // chart
  rr(c, 552, 266, 696, 300, 12, card, line);
  txt(c, 'PACK VOLTAGE & CURRENT — last 70 messages', 572, 294, 14, mu, 'left', FONT_S, 600);
  const hx = (i) => 600 + i * (610 / 69),
    h = SIM.hist;
  const vy = (v) => 530 - ((clamp(v, 10, 14.6) - 10) / 4.6) * 200,
    iy = (a) => 430 - (clamp(a, -2, 2) / 2) * 100;
  c.strokeStyle = '#212a33';
  c.lineWidth = 1;
  for (let k = 0; k <= 4; k++) {
    const y = 330 + k * 50;
    c.beginPath();
    c.moveTo(600, y);
    c.lineTo(1222, y);
    c.stroke();
  }
  [10, 11, 12, 13, 14].forEach((v) => txt(c, v + ' V', 592, vy(v), 11, mu, 'right', FONT_M));
  [
    [-2, '−2 A'],
    [0, '0 A'],
    [2, '+2 A'],
  ].forEach(([a, t]) => txt(c, t, 1230, iy(a), 11, '#ffab2e', 'left', FONT_M));
  if (h.length > 1) {
    c.lineWidth = 3;
    c.strokeStyle = '#4ea8ff';
    c.beginPath();
    h.forEach((p, i) => (i ? c.lineTo(hx(i), vy(p[0])) : c.moveTo(hx(i), vy(p[0]))));
    c.stroke();
    c.lineWidth = 2;
    c.strokeStyle = '#ffab2e';
    c.beginPath();
    h.forEach((p, i) => (i ? c.lineTo(hx(i), iy(p[1])) : c.moveTo(hx(i), iy(p[1]))));
    c.stroke();
    const L = h[h.length - 1];
    c.fillStyle = '#4ea8ff';
    c.beginPath();
    c.arc(hx(h.length - 1), vy(L[0]), 5, 0, 7);
    c.fill();
  }
  txt(c, '— pack V', 1228, 548, 12, '#4ea8ff', 'right', FONT_M);
  txt(c, '— current A (0 at mid)', 1110, 548, 12, '#ffab2e', 'right', FONT_M);
  // status
  rr(c, 32, 586, 500, 190, 12, card, line);
  txt(c, 'PROTECTION & SWITCHES', 52, 614, 14, mu, 'left', FONT_S, 600);
  const chip = (x, y, t, on, colOn = '#3ddc84', colOff = '#ff3b3b') => {
    const col = on ? colOn : colOff;
    rr(c, x, y, 140, 34, 8, null, col);
    txt(c, t + (on ? ' ON' : ' OFF'), x + 70, y + 18, 14, col, 'center', FONT_M, 600);
  };
  chip(52, 636, 'Q1 CHG', SIM.q.q1);
  chip(204, 636, 'Q2 DSG', SIM.q.q2);
  chip(356, 636, 'Q3 CHGR', SIM.q.q3, '#ffab2e', '#5d6875');
  const fmsg =
    SIM.latched || SIM.stage >= 0
      ? 'FAULT: ' + SCEN[SIM.scen].name
      : SIM.fault === 'failsafe'
        ? 'ESP32 rebooting (fail-safe)'
        : 'No faults';
  txt(c, fmsg, 52, 702, 20, SIM.latched ? '#ff3b3b' : '#3ddc84', 'left', FONT_S, 600);
  txt(
    c,
    SIM.latched
      ? SIM.msg
      : `Balancing: ${
          SIM.bal.some((b) => b)
            ? 'cell ' +
              SIM.bal
                .map((b, i) => (b ? i + 1 : ''))
                .filter(Boolean)
                .join(', ')
            : 'off'
        } · EKF SOC ±${(1.2 + Math.abs(SIM.I) * 0.6).toFixed(1)} %`,
    52,
    738,
    13,
    mu,
    'left',
    FONT_M,
  );
  // json
  rr(c, 552, 586, 696, 190, 12, '#0b0f12', line);
  txt(
    c,
    'LAST MQTT MESSAGE  ·  bms/pack1/telemetry  ·  real build: every 5 s (demo: 1 s)',
    572,
    614,
    13,
    mu,
    'left',
    FONT_S,
    600,
  );
  const j = {
    v: +SIM.pack.toFixed(2),
    i: +SIM.I.toFixed(3),
    soc: +(socAvg() * 100).toFixed(1),
    cells: SIM.V.map((v) => +v.toFixed(3)),
    t: SIM.Tread.map((v) => +v.toFixed(1)),
    bal: SIM.bal.map((b) => (b ? 1 : 0)),
    fets: [SIM.q.q1 ? 1 : 0, SIM.q.q2 ? 1 : 0, SIM.q.q3 ? 1 : 0],
    fault: SIM.latched ? SIM.scen.toUpperCase() : null,
  };
  const js = JSON.stringify(j).replace(/,"/g, ', "');
  const lines = [];
  let cur = '';
  js.split(' ').forEach((w) => {
    if ((cur + ' ' + w).length > 70) {
      lines.push(cur);
      cur = w;
    } else cur = cur ? cur + ' ' + w : w;
  });
  lines.push(cur);
  lines.forEach((l, i) => txt(c, l, 572, 652 + i * 26, 16, '#9fe0b8', 'left', FONT_M));
  dashTex.needsUpdate = true;
}

/* ============================== OLED ============================== */
function drawOLED() {
  const c = oledCanvas.getContext('2d');
  const W = 256,
    H = 128,
    col = '#d8f0ff';
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  if (!SIM.esp) {
    if (((performance.now() / 300) | 0) % 2) txt(c, 'booting…', W / 2, H / 2, 20, col, 'center', FONT_M);
    oledTex.needsUpdate = true;
    return;
  }
  const f = (s, x, y, size = 19, al = 'left', w = 500, cc = col) => txt(c, s, x, y, size, cc, al, FONT_M, w);
  const latched = SIM.latched || SIM.stage >= 6;
  if (SIM.refused > 0) {
    c.fillStyle = col;
    c.fillRect(0, 0, W, 34);
    f('RESET REFUSED', W / 2, 18, 20, 'center', 600, '#000');
    f('condition still', 8, 58);
    f('present - clear', 8, 82);
    f('it first', 8, 106);
    oledTex.needsUpdate = true;
    return;
  }
  if (latched) {
    if (((performance.now() / 500) | 0) % 2) {
      c.fillStyle = col;
      c.fillRect(0, 0, W, 34);
      f('!! FAULT !!', W / 2, 18, 22, 'center', 600, '#000');
    } else f('!! FAULT !!', W / 2, 18, 22, 'center', 600);
    const t = {
      ov: 'OVER-VOLTAGE',
      uv: 'UNDER-VOLTAGE',
      oc: 'OVER-CURRENT',
      sc: 'SHORT CIRCUIT',
      ot: 'OVER-TEMP',
      sensor: 'SENSOR FAULT',
    }[SIM.scen];
    f(t, 8, 54, 19, 'left', 600);
    const d =
      SIM.scen === 'ov'
        ? `C2 ${SIM.V[1].toFixed(3)}V`
        : SIM.scen === 'uv'
          ? `C1 ${SIM.V[0].toFixed(3)}V`
          : SIM.scen === 'ot'
            ? `T2 ${SIM.T[1].toFixed(1)}C`
            : SIM.scen === 'sensor'
              ? 'T1 85.0C stuck'
              : SIM.scen === 'sc'
                ? 'I > 8 A'
                : `I ${(-SIM.I).toFixed(2)}A`;
    f(d, 8, 78);
    f(`Q1 ${SIM.q.q1 ? 'ON ' : 'OFF'} Q2 ${SIM.q.q2 ? 'ON ' : 'OFF'}`, 8, 100);
    f('press RESET', 8, 120, 15);
  } else {
    const st = statusWord()
      .replace('CHARGING', 'CHG')
      .replace('DISCHARGING', 'DISCHG')
      .replace('BALANCING', 'BALANCE');
    f('IoT BMS', 6, 12, 17, 'left', 600);
    f(st, W - 6, 12, 17, 'right', 600);
    c.fillStyle = col;
    c.fillRect(0, 24, W, 1.5);
    const cv = (i) => (SIM.bal[i] ? '*' : ' ') + 'C' + (i + 1) + ' ' + SIM.V[i].toFixed(3);
    f(cv(0), 0, 39, 17);
    f(cv(1), 128, 39, 17);
    f(cv(2), 0, 59, 17);
    f(cv(3), 128, 59, 17);
    f(
      `${SIM.pack.toFixed(2)}V ${(SIM.I >= 0 ? '+' : '-') + Math.abs(SIM.I).toFixed(2)}A ${Math.max(...SIM.Tread).toFixed(0)}C`,
      4,
      80,
      17,
    );
    f(`SOC ${(socAvg() * 100).toFixed(0)}%`, 4, 101, 17);
    c.strokeStyle = col;
    c.lineWidth = 2;
    c.strokeRect(118, 93, 132, 15);
    c.fillStyle = col;
    c.fillRect(121, 96, 126 * socAvg(), 9);
    f('EKF ±1.8%', 4, 120, 14);
    f('WiFi OK', W - 4, 120, 14, 'right');
  }
  oledTex.needsUpdate = true;
}

/* sidebar readout */
function updateSimUI(force) {
  if (!force && ((performance.now() / 120) | 0) === SIM._uiTick) return;
  SIM._uiTick = (performance.now() / 120) | 0;
  $('#rV').textContent = SIM.pack.toFixed(2) + ' V';
  $('#rI').textContent = (SIM.I >= 0 ? '+' : '−') + Math.abs(SIM.I).toFixed(2) + ' A';
  $('#rS').textContent = (socAvg() * 100).toFixed(0) + ' %';
  $('#rT').textContent = SIM.Tread.map((t) => t.toFixed(0)).join(' · ') + ' °C';
  const cells = $('#rCells');
  if (!cells.children.length) cells.innerHTML = '<div></div><div></div><div></div><div></div>';
  SIM.V.forEach((v, i) => {
    const d = cells.children[i];
    d.className = v > LIM.ov || v < LIM.uv ? 'bad' : SIM.bal[i] ? 'bleed' : '';
    d.innerHTML = `C${i + 1}<br>${v.toFixed(3)}<i style="width:${clamp((v - 2.5) / 1.15, 0, 1) * 100}%"></i>`;
  });
  $('#rFets').innerHTML =
    [
      ['Q1 CHG', SIM.q.q1],
      ['Q2 DSG', SIM.q.q2],
      ['Q3 CHGR', SIM.q.q3],
    ]
      .map(([n, o]) => `<span class="${o ? 'on' : 'off'}">${n} ${o ? 'ON' : 'OFF'}</span>`)
      .join('') + `<span class="${SIM.esp ? 'on' : 'off'}">ESP32 ${SIM.esp ? 'RUN' : 'RESET'}</span>`;
  const st = statusWord();
  const pill = $('#statePill');
  pill.textContent = st;
  pill.style.color = st.startsWith('FAULT')
    ? 'var(--fault)'
    : st.startsWith('CHARG')
      ? 'var(--chg)'
      : st.startsWith('BAL')
        ? 'var(--ctrl)'
        : st === 'REBOOTING'
          ? 'var(--muted)'
          : 'var(--ok)';
  $('#simSpeed').textContent = SIM.base === 'balance' ? 'time ×300' : 'time ×' + SIM.ts;
}
/* CC-CV callout */
function drawCCCV() {
  const cv = $('#ccvCanvas'),
    c = cv.getContext('2d'),
    W = 460,
    H = 250;
  c.clearRect(0, 0, W, H);
  const x0 = 44,
    x1 = W - 46,
    y0 = 22,
    y1 = H - 40;
  c.strokeStyle = '#2a333d';
  c.lineWidth = 1.5;
  c.strokeRect(x0, y0, x1 - x0, y1 - y0);
  const h = SIM.chgHist;
  const n = 160;
  const X = (i) => x0 + (i / (n - 1)) * (x1 - x0),
    YV = (v) => y1 - ((clamp(v, 12.8, 14.6) - 12.8) / 1.8) * (y1 - y0),
    YI = (a) => y1 - (clamp(a, 0, 0.8) / 0.8) * (y1 - y0);
  c.setLineDash([5, 5]);
  c.strokeStyle = 'rgba(78,168,255,.5)';
  c.beginPath();
  c.moveTo(x0, YV(14.4));
  c.lineTo(x1, YV(14.4));
  c.stroke();
  c.strokeStyle = 'rgba(255,171,46,.5)';
  c.beginPath();
  c.moveTo(x0, YI(0.75));
  c.lineTo(x1, YI(0.75));
  c.stroke();
  c.setLineDash([]);
  if (h.length > 1) {
    c.lineWidth = 4;
    c.strokeStyle = '#4ea8ff';
    c.beginPath();
    h.forEach((p, i) => (i ? c.lineTo(X(i), YV(p[0])) : c.moveTo(X(i), YV(p[0]))));
    c.stroke();
    c.strokeStyle = '#ffab2e';
    c.beginPath();
    h.forEach((p, i) => (i ? c.lineTo(X(i), YI(p[1])) : c.moveTo(X(i), YI(p[1]))));
    c.stroke();
    const L = h.length - 1;
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(X(L), YV(h[L][0]), 6, 0, 7);
    c.fill();
    c.beginPath();
    c.arc(X(L), YI(h[L][1]), 6, 0, 7);
    c.fill();
  }
  txt(c, '14.40 V', 6, YV(14.4), 17, '#4ea8ff', 'left', FONT_M);
  txt(c, '0.75 A', W - 4, YI(0.75), 17, '#ffab2e', 'right', FONT_M);
  txt(c, 'pack V', x0 + 6, y1 + 22, 17, '#4ea8ff', 'left', FONT_M);
  txt(c, 'charge A', x0 + 100, y1 + 22, 17, '#ffab2e', 'left', FONT_M);
  const stage = SIM.full
    ? 'FULL'
    : SIM.chgStage === 'CC'
      ? 'CC: current held at 0.75 A'
      : 'CV: 14.40 V held, current tapers';
  txt(c, stage, x1, y1 + 22, 17, '#e7eaee', 'right', FONT_S, 600);
}

export {
  ocv,
  CAP,
  I_LOAD,
  I_LOGIC,
  LIM,
  SCEN,
  SIM,
  simSetMode,
  computeCells,
  simStep,
  balanceLogic,
  faultConditions,
  protectionCheck,
  faultTarget,
  faultSequence,
  clearFaultVisuals,
  triggerFault,
  clearCondition,
  condPresent,
  resetFault,
  pressButtonAnim,
  socAvg,
  statusWord,
  publish,
  _dash,
  rr,
  drawDashboard,
  drawOLED,
  updateSimUI,
  drawCCCV,
};
