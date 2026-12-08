import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import * as THREE from 'three';
import { $, $$, DEG, V3, clamp } from '../core/utils.js';
import {
  G,
  buildADS1115,
  buildAdapter,
  buildBackupBMS,
  buildBalanceChannel,
  buildBase,
  buildButton,
  buildBuzzer,
  buildCell,
  buildCeramic,
  buildDS18B20,
  buildDividerChain,
  buildESP32,
  buildElectrolytic,
  buildFuseHolder,
  buildGateSet,
  buildHarness,
  buildHeatsink,
  buildHolder,
  buildINA226,
  buildJSTLead,
  buildLEDLoad,
  buildLaptop,
  buildMP1584,
  buildOLED,
  buildPC817,
  buildPWMFilter,
  buildPanelLED,
  buildPlaque,
  buildQRCard,
  buildResistor,
  buildRocker,
  buildScrewTerminal,
  buildShunt,
  buildTO220,
  buildTO92,
  buildUSBCable,
  buildXL4015,
  buildXT60Male,
  buildXT60Panel,
  setLED,
  setLoadLight,
  term,
} from '../models/parts.js';
import { buildEnclosureShell, buildPCBBare } from '../assembly/assembly.js';
import { cyl, label3d, mesh, tube } from '../core/helpers.js';
import { M, std } from '../core/materials.js';
import { dashTex, oledTex } from '../core/screens.js';
import { labScene, outline } from '../core/scene.js';
import { INFO, SUBS } from '../data/components.js';
import { flyTo } from './camera.js';
import { closeInfo, openInfo } from './info.js';
import { logEvent } from '../ui/log.js';
import { Flow, Heat, Rings } from '../effects/effects.js';
import { C } from './flows.js';
import { ocv } from '../sim/simulation.js';

/* ============================== COMPONENT LAB ============================== */
const labLabelRenderer = new CSS2DRenderer();
labLabelRenderer.setSize(window.innerWidth, window.innerHeight);
Object.assign(labLabelRenderer.domElement.style, { position: 'fixed', inset: '0', pointerEvents: 'none' });
$('#labels').after(labLabelRenderer.domElement);
window.addEventListener('resize', () => labLabelRenderer.setSize(window.innerWidth, window.innerHeight));

function buildLabEnclosure() {
  const g = G('enclosure');
  const s = buildEnclosureShell();
  ['floor', 'back', 'left', 'right', 'front'].forEach((k) => g.add(s[k]));
  s.lid.position.y = 75;
  g.add(s.lid);
  g.userData.fx.lid = s.lid;
  return g;
}
function buildLabBase() {
  const g = G('base');
  g.add(buildBase());
  const p = buildPlaque();
  p.position.set(-60, 0, 120);
  g.add(p);
  const q = buildQRCard();
  q.position.set(-200, 0, -100);
  g.add(q);
  return g;
}
function buildLabLEDs() {
  const g = G('leds');
  ['#3ddc84', '#ffab2e', '#ff3b3b'].forEach((c, i) => {
    const l = buildPanelLED(c);
    l.position.set(-11 + i * 11, 6, 0);
    g.add(l);
    g.userData.fx['l' + i] = l;
  });
  g.userData.terms = g.children[0].userData.terms.map(([n, p]) => [n, p.clone().add(V3(-11, 6, 0))]);
  return g;
}
function buildLabCables() {
  const g = G('cables');
  const p = buildXT60Male();
  g.add(p);
  tube([V3(-2.5, 0, -16), V3(-3, 0, -40), V3(-14, 0, -70), V3(-30, 0, -90)], 1.6, M.wireRed, g, 40);
  tube([V3(2.5, 0, -16), V3(3, 0, -40), V3(-4, 0, -72), V3(-18, 0, -94)], 1.6, M.wireBlack, g, 40);
  term(g, 'XT60 male: + (red)', 4, 0, 6);
  term(g, 'XT60 male: − (black)', -4, 0, 6);
  return g;
}
function buildLabHeatsink() {
  const g = G('heatsink');
  const h = buildHeatsink();
  g.add(h);
  const t = buildTO220('IRLZ44N');
  t.position.z = 1;
  g.add(t);
  g.userData.terms = [
    ['Fins (convection)', V3(0, 26, -8)],
    ['Thermal pad behind the FET tab', V3(0, 12, -1)],
    ['DS18B20 #3 glued here', V3(0, 25, -2)],
  ];
  return g;
}

const LAB = [
  [
    'battery',
    [
      ['cell', () => buildCell()],
      ['holder', () => buildHolder(true)],
      ['fuse', () => buildFuseHolder(true)],
      ['backupbms', buildBackupBMS],
      ['jstxh', () => buildJSTLead()],
    ],
  ],
  [
    'brain',
    [
      ['esp32', buildESP32],
      ['usb', buildUSBCable],
    ],
  ],
  [
    'measure',
    [
      ['ads1115', buildADS1115],
      ['ina226', buildINA226],
      ['shunt', buildShunt],
      ['divider', buildDividerChain],
      ['cap100n', () => buildCeramic()],
      ['ds18b20', buildDS18B20],
    ],
  ],
  [
    'protect',
    [
      ['irlz44n', () => buildTO220('IRLZ44N')],
      ['pc817', buildPC817],
      ['heatsink', buildLabHeatsink],
      ['gateres', buildGateSet],
    ],
  ],
  [
    'balance',
    [
      ['n2n7000', () => buildTO92('2N7000', ['S', 'G', 'D'], 12)],
      ['bleed', () => buildResistor({ L: 11, r: 2.4, body: 0x7fa6c9, bands: 'ookG', raise: 6, span: 17.78 })],
      ['balchannel', buildBalanceChannel],
    ],
  ],
  [
    'charge',
    [
      ['xl4015', buildXL4015],
      ['pfet', () => buildTO220('IRF9540N')],
      ['schottky', () => buildResistor({ L: 9.5, r: 2.6, body: 0x161616, bands: 'S', raise: 1, span: 18 })],
      ['pwmfilter', buildPWMFilter],
      ['adapter', () => buildAdapter(true)],
    ],
  ],
  [
    'power',
    [
      ['mp1584', buildMP1584],
      ['cap470', () => buildElectrolytic(5, 16, '470µF 25V')],
      ['cap100u', () => buildElectrolytic(2.5, 11, '100µF 10V', '#2a2d33')],
    ],
  ],
  [
    'ui',
    [
      ['oled', () => buildOLED(oledTex)],
      ['leds', buildLabLEDs],
      ['buzzer', buildBuzzer],
      ['bc547', () => buildTO92('BC547', ['C', 'B', 'E'], 12)],
      ['rocker', buildRocker],
      ['resetbtn', buildButton],
      ['laptop', () => buildLaptop(dashTex)],
    ],
  ],
  [
    'iface',
    [
      ['xt60in', buildXT60Panel],
      ['xt60out', buildXT60Panel],
      ['cables', buildLabCables],
      ['harness', buildHarness],
      ['terminals', () => buildScrewTerminal()],
      ['pcb', () => buildPCBBare(true)],
      ['enclosure', buildLabEnclosure],
      ['ledload', buildLEDLoad],
      ['base', buildLabBase],
    ],
  ],
];
const labItems = [];
const labById = {};
const pedMat = std(0x1a1e23, 0.55, 0.35),
  pedTop = std(0x272c33, 0.5, 0.3),
  pedRing = std(0xb98754, 0.35, 0.9);
function buildLab() {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), std(0x0e1114, 0.95));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  labScene.add(floor);
  const grid = new THREE.GridHelper(6000, 120, 0x222930, 0x171c21);
  grid.position.y = 0.2;
  grid.material.transparent = true;
  grid.material.opacity = 0.5;
  labScene.add(grid);
  const rowGap = 180,
    colGap = 150;
  LAB.forEach(([sub, items], r) => {
    const z = -((LAB.length - 1) / 2) * rowGap + r * rowGap;
    const w = (items.length - 1) * colGap;
    const rl = label3d(SUBS[sub], 'row', labScene, V3(-w / 2 - 125, 10, z));
    items.forEach(([id, fn], k) => {
      const x = -w / 2 + k * colGap;
      const ped = new THREE.Group();
      ped.position.set(x, 0, z);
      labScene.add(ped);
      cyl(56, 60, 20, pedMat, 0, 10, 0, ped, 48);
      mesh(new THREE.TorusGeometry(56, 0.9, 8, 64), pedRing, 0, 20, 0, ped).rotation.x = Math.PI / 2;
      const turn = new THREE.Group();
      turn.position.y = 20;
      ped.add(turn);
      cyl(51, 51, 2, pedTop, 0, 1, 0, turn, 48);
      const comp = fn();
      const bb = new THREE.Box3().setFromObject(comp);
      const size = bb.getSize(V3());
      const ctr = bb.getCenter(V3());
      const maxD = Math.max(size.x, size.y, size.z);
      const s = clamp(78 / maxD, 0.14, 6);
      comp.scale.multiplyScalar(s);
      comp.position.set(-ctr.x * s, 2 - bb.min.y * s, -ctr.z * s);
      turn.add(comp);
      const item = { id, sub, ped, turn, comp, s, h: size.y * s, size: maxD * s, x, z };
      const nm = INFO[id].name.replace(/ \(.*\)$/, '').replace(/ — .*/, '');
      item.label = label3d('', 'ped', ped, V3(0, -2, 66));
      item.label.userData.el.innerHTML = `${nm}<br><span style="font-family:var(--f-mono);font-size:10px;color:var(--dim)">${s > 1.05 ? 'shown ×' + s.toFixed(1) : s < 0.95 ? 'shown ×' + s.toFixed(2) : 'actual size'}</span>`;
      comp.traverse((m) => {
        m.userData.labItem = item;
      });
      ped.traverse((m) => {
        m.userData.labItem = item;
      });
      labItems.push(item);
      labById[id] = item;
    });
  });
  // sidebar list
  const list = $('#labList');
  LAB.forEach(([sub, items]) => {
    const g = document.createElement('div');
    g.className = 'grp';
    g.textContent = SUBS[sub];
    list.appendChild(g);
    items.forEach(([id]) => {
      const b = document.createElement('button');
      b.dataset.id = id;
      b.innerHTML = `<span>${INFO[id].name.replace(/ \(.*\)$/, '')}</span>`;
      b.onclick = () => selectLab(id);
      list.appendChild(b);
    });
  });
}
let labSel = null;
function selectLab(id, fly = true) {
  stopDemo();
  clearTerms();
  const it = labById[id];
  if (!it) return;
  labSel = it;
  outline.selectedObjects = [it.comp];
  $$('#labList button').forEach((b) =>
    b.setAttribute('aria-current', b.dataset.id === id ? 'true' : 'false'),
  );
  labItems.forEach((i) => i.label.userData.el.classList.toggle('sel', i === it));
  const tgt = V3(it.x, 22 + it.h / 2, it.z);
  const dist = clamp(it.size * 2.6, 170, 420);
  if (fly) flyTo(tgt.clone().add(V3(0, 0.62, 1).normalize().multiplyScalar(dist)), tgt);
  openInfo(id, { from: 'lab' });
  const btn = $(`#labList button[data-id="${id}"]`);
  btn?.scrollIntoView({ block: 'nearest' });
}
function labOverview() {
  stopDemo();
  clearTerms();
  labSel = null;
  outline.selectedObjects = [];
  $$('#labList button').forEach((b) => b.setAttribute('aria-current', 'false'));
  labItems.forEach((i) => i.label.userData.el.classList.remove('sel'));
  closeInfo();
  flyTo(V3(0, 1150, 1500), V3(0, 0, 60));
}

/* terminals */
let termObjs = [];
function clearTerms() {
  termObjs.forEach((o) => o.parent?.remove(o));
  termObjs = [];
  $('#iTerm')?.setAttribute('aria-pressed', 'false');
}
function showTerms() {
  if (!labSel) return;
  if (termObjs.length) {
    clearTerms();
    return;
  }
  const c = labSel.comp;
  const terms = c.userData.terms || [];
  const mat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
  terms.forEach(([n, p]) => {
    const s = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), mat);
    s.position.copy(p);
    s.scale.setScalar(1.6 / labSel.s + 0.4);
    c.add(s);
    termObjs.push(s);
    const l = label3d(n, 'term', c, p.clone());
    termObjs.push(l);
  });
  if (!terms.length) logEvent('This part has no electrical terminals to label.', '', 'INFO');
  $('#iTerm').setAttribute('aria-pressed', 'true');
}

/* ============================== LAB DEMOS ============================== */
let demo = null;
function stopDemo() {
  if (!demo) return;
  demo.cleanup.forEach((f) => {
    try {
      f();
    } catch (e) {}
  });
  demo.objs.forEach((o) => (o.dispose ? o.dispose() : o.parent?.remove(o)));
  demo = null;
  $('#iDemo').textContent = '▶ Animate working principle';
  $('#demoCap')?.classList.remove('on');
}
function startDemo() {
  if (!labSel) return;
  if (demo) {
    stopDemo();
    return;
  }
  const it = labSel,
    c = it.comp,
    u = c.userData;
  const D = { objs: [], cleanup: [], t: 0, update: () => {} };
  const api = {
    flow: (pts, color, o = {}) => {
      const f = new Flow(pts, color, {
        size: o.size || 3,
        spacing: ((o.spacing || 6) / it.s) * 1.4,
        speed: (o.speed || 40) / it.s,
        ...o,
        parent: c,
      });
      f.on = true;
      D.objs.push(f);
      D.flows = D.flows || [];
      D.flows.push(f);
      return f;
    },
    label: (p, t, cls = 'v') => {
      const l = label3d(t, cls, c, p);
      D.objs.push(l);
      return {
        set: (s, k) => {
          l.userData.el.textContent = s;
          if (k) l.userData.el.className = 'l3 ' + k;
        },
        o: l,
      };
    },
    heat: (p, w = 8) => {
      const h = new Heat(c, p, (w * 1.4) / it.s, 0xff8a2a, 16, 40 / it.s);
      h.mat.size = 2.4;
      D.objs.push({ dispose: () => c.remove(h.pts) });
      D.heats = D.heats || [];
      D.heats.push(h);
      return h;
    },
    rings: (p, color, o) => {
      const r = new Rings(c, p, color, o);
      D.objs.push({ dispose: () => c.remove(r.g) });
      D.rings = D.rings || [];
      D.rings.push(r);
      return r;
    },
    emis: (mat, hex) => {
      const o = { e: mat.emissive.getHex(), i: mat.emissiveIntensity };
      mat.emissive.setHex(hex);
      D.cleanup.push(() => {
        mat.emissive.setHex(o.e);
        mat.emissiveIntensity = o.i;
      });
      return mat;
    },
    keep: (fn) => D.cleanup.push(fn),
  };
  const A = u.anchors || {};
  const cap = (s) => {
    const el = $('#demoCap');
    if (el) {
      el.innerHTML = '<b>What you are seeing:</b> ' + s;
      el.classList.add('on');
    }
  };
  const v = (...a) => a.map((p) => (p.isVector3 ? p : V3(...p)));
  const mosfetDemo = (g, d, s, label, pch) => {
    const fg = api.flow(v(g.clone().add(V3(0, -8, 0)), g), C.C, { size: 2.4 });
    const fd = api.flow(v(d.clone().add(V3(0, -8, 0)), d, V3(0, 5, 2), s, s.clone().add(V3(0, -8, 0))), C.P, {
      poly: true,
    });
    const l = api.label(V3(0, 22, 0), '', 'ok');
    const bm = api.emis(u.fx.bodyMat, 0x3ddc84);
    D.update = (t) => {
      const on = t % 5 < 2.8;
      fg.on = on;
      fd.on = on;
      bm.emissiveIntensity = on ? 0.25 : 0;
      l.set(on ? label[0] : label[1], on ? 'ok' : 'bad');
    };
  };
  switch (it.id) {
    case 'cell': {
      const core = u.fx.core;
      core.material.opacity = 0.6;
      u.fx.wrap.transparent = true;
      u.fx.wrap.opacity = 0.35;
      u.fx.wrap.needsUpdate = true;
      api.keep(() => {
        core.material.opacity = 0;
        u.fx.wrap.opacity = 1;
        u.fx.wrap.transparent = false;
        u.fx.wrap.needsUpdate = true;
        core.scale.set(1, 1, 1);
      });
      const ions = api.flow(v([0, 9, -28], [0, 9, 28]), 0x7ee0ff, { size: 2.2 });
      const l = api.label(V3(0, 26, 0), '');
      D.update = (t) => {
        const s = (Math.sin(t * 0.7) + 1) / 2,
          ch = Math.cos(t * 0.7) > 0;
        core.scale.set(1, 0.05 + s * 0.95, 1);
        core.position.z = -(1 - s) * 29.5;
        ions.dir = ch ? 1 : -1;
        core.material.color.setHex(s < 0.12 ? 0xff3b3b : s > 0.92 ? 0xffab2e : 0x3ddc84);
        l.set(
          `${ch ? 'charging' : 'discharging'} · SOC ${(s * 100).toFixed(0)} % · ${ocv(s).toFixed(2)} V`,
          s < 0.12 || s > 0.95 ? 'hot' : 'v',
        );
      };
      cap(
        'the green core is the stored charge. Ions move one way while charging and back while discharging. Notice the voltage stays near 3.3 V for most of the range and only moves sharply near empty and full — that is why the BMS has to watch every cell closely at the ends.',
      );
      break;
    }
    case 'holder': {
      const xs = [-30, -10, 10, 30],
        y = 13,
        zb = -34,
        zf = 34;
      const pts = [];
      xs.forEach((x, i) => {
        const a = i % 2 ? zf : zb,
          b = i % 2 ? zb : zf;
        pts.push([x, y, a], [x, y, b]);
      });
      api.flow(v(...pts), C.P, { poly: true, speed: 60 });
      ['0 V', '3.3 V', '6.6 V', '9.9 V', '13.2 V'].forEach((t, i) =>
        api.label(
          V3(-40 + i * 20, 24, i % 2 ? 40 : -40),
          (i === 0 ? 'B0 ' : i === 4 ? 'B4 ' : 'B' + i + ' ') + t,
        ),
      );
      cap(
        'current runs through the four cells one after another, so each step adds about 3.3 V. The balance taps B0–B4 sit at each step, which is how the BMS reads every single cell.',
      );
      break;
    }
    case 'fuse': {
      const f = api.flow(v(A.a, A.b), C.P, { speed: 50 });
      const wm = u.fx.wireMat;
      const l = api.label(V3(0, -6, 0), '');
      api.keep(() => {
        u.fx.wire.visible = true;
        wm.emissiveIntensity = 0;
      });
      D.update = (t) => {
        const p = t % 7;
        const blown = p > 4.2;
        const hot = p > 2.6 && !blown;
        f.on = !blown;
        f.boost = p > 2.6 ? 3 : 1;
        wm.emissiveIntensity = hot ? (p - 2.6) * 2.5 : 0;
        u.fx.wire.visible = !blown || p > 6.6;
        l.set(
          blown
            ? 'blown — circuit open until replaced'
            : hot
              ? 'overload > 5 A: wire heating…'
              : 'normal current ≈ 0.4 A',
          blown ? 'bad' : hot ? 'hot' : 'ok',
        );
      };
      cap(
        'normal current passes through the thin wire. When current goes well above 5 A, the wire heats, melts and opens the circuit for good — a last line of defence if everything else fails.',
      );
      break;
    }
    case 'backupbms': {
      for (let i = 0; i < 5; i++)
        api.flow(v([-16 + i * 6, 2, -24], [-16 + i * 6, 3, -17], [-16 + i * 6, 2, -12.5]), C.M, {
          size: 2.2,
        });
      api.label(V3(0, 10, 0), 'watches B1–B4 on its own IC', 'v');
      api.flow(v(A.b, V3(20, 2, 22)), C.G);
      cap(
        'the backup board reads the same cell nodes through its own balance wires and can switch its own MOSFETs off, completely independent of our ESP32.',
      );
      break;
    }
    case 'jstxh': {
      const volts = ['0.00', '3.31', '6.62', '9.93', '13.24'];
      for (let i = 0; i < 5; i++) {
        const x = -5 + i * 2.5;
        api.flow(v([x * 2.6, 3, -40], [x * 1.6, 4, -24], [x, 3.5, -10], [x, 3, -2]), C.M, { size: 2 });
        api.label(V3(x * 2.6, 6, -40), `B${i} ${volts[i]} V`);
      }
      cap(
        'each wire carries one cell-junction voltage to the PCB. The firmware subtracts neighbours: cell 2 = B2 − B1, and so on.',
      );
      break;
    }
    case 'esp32': {
      api.rings(A.ant, 0x7ee0ff, { max: 26, tube: 0.03 }).g.rotation.z = Math.PI / 2;
      api.flow(v([4.8, -1, -26], A.sda), C.M, { size: 2.2 });
      api.flow(v([-12.7, -1, -26], A.scl), C.M, { size: 2.2 });
      [0, 2.54].forEach((dx) => api.flow(v([dx, -1, 12.7], [dx, -1, 28]), C.C, { size: 2.2 }));
      api.label(V3(-26, 8, 0), 'WiFi → MQTT', 'v');
      api.label(V3(3, -4, -30), 'sensor data in (I²C, 1-Wire)', 'v');
      api.label(V3(2, -4, 31), 'control out (GPIO → optos)', 'hot');
      const sm = api.emis(u.fx.shieldMat, 0x4ea8ff);
      D.update = (t) => {
        sm.emissiveIntensity = 0.12 + 0.12 * Math.sin(t * 6);
        u.fx.led2.material.emissiveIntensity = t % 1 < 0.15 ? 3 : 0;
      };
      api.keep(() => (u.fx.led2.material.emissiveIntensity = 0));
      cap(
        'blue = measurements arriving from the ADS1115, INA226 and DS18B20s; yellow = decisions leaving for the optocouplers; cyan rings = WiFi telemetry to the MQTT dashboard. Protection runs 20 times a second on one core while WiFi runs on the other.',
      );
      break;
    }
    case 'ads1115': {
      const vs = ['1.65', '2.21', '2.48', '2.65'];
      for (let i = 0; i < 4; i++) {
        const a = A['a' + i];
        api.flow(v(a.clone().add(V3(0, -4, 10)), a, A.chip), C.M, { size: 2 });
        api.label(a.clone().add(V3(0, -6, 12)), `A${i} ${vs[i]} V`);
      }
      api.flow(v(A.chip, A.i2c, A.i2c.clone().add(V3(-6, -4, 10))), C.M, { size: 2.2 });
      api.label(V3(-8, 4, -10), '16-bit → I²C 0x48', 'ok');
      cap(
        'the four divided node voltages enter A0–A3 (all below 3 V). The chip converts each to a 16-bit number with 125 µV steps and sends it to the ESP32 over I²C.',
      );
      break;
    }
    case 'ina226': {
      const f = api.flow(
        v(A.shA.clone().add(V3(-10, 0, 0)), A.shA, A.shB, A.shB.clone().add(V3(8, 0, 0))),
        C.P,
        { poly: true },
      );
      api.flow(v(A.chip, A.i2c, A.i2c.clone().add(V3(0, -4, 8))), C.M, { size: 2 });
      const l = api.label(V3(4, 8, -6), '');
      D.update = (t) => {
        const I = 0.41 + 0.35 * Math.sin(t * 0.8);
        f.boost = I / 0.4;
        l.set(`${I.toFixed(2)} A × 10 mΩ = ${(I * 10).toFixed(1)} mV → INA226`);
      };
      cap(
        'every amp in or out of the pack crosses the R010 shunt. The INA226 reads the few millivolts across it and reports amps over I²C.',
      );
      break;
    }
    case 'shunt': {
      const f = api.flow(
        v(
          A.a.clone().add(V3(0, -6, 0)),
          A.a,
          V3(-6.6, 5.3, 0),
          V3(6.6, 5.3, 0),
          A.b,
          A.b.clone().add(V3(0, -6, 0)),
        ),
        C.P,
        { poly: true },
      );
      const l = api.label(V3(0, 9, 0), '');
      D.update = (t) => {
        const I = 1 + 0.9 * Math.sin(t * 0.8);
        f.boost = I;
        l.set(`V = I × R = ${I.toFixed(2)} A × 0.01 Ω = ${(I * 10).toFixed(1)} mV`);
      };
      cap("Ohm's law in action: the voltage across the shunt rises exactly in step with the current.");
      break;
    }
    case 'divider': {
      api.flow(v(V3(-18, 3, -3.8), V3(19, 3, 3.8)), C.P, { speed: 30 });
      api.label(V3(-14, 6, -6), 'node 4: 13.24 V', 'v');
      api.label(V3(11, 6, 6), 'tap: 13.24 ÷ 5 = 2.65 V → A3', 'ok');
      cap(
        'four 100 kΩ resistors over one: the tap sees one fifth of the node voltage, safely inside the ADS1115 range.',
      );
      break;
    }
    case 'cap100n':
    case 'cap470':
    case 'cap100u': {
      const l = api.label(A.mid.clone().add(V3(0, 6, 0)), '', 'v');
      const target = it.id === 'cap100n' ? u.fx.body : u.fx.top.material;
      if (target.emissive) api.emis(target, 0x4ea8ff);
      const spikes = api.flow(v(A.a.clone().add(V3(-6, 2, 0)), A.a), 0xffffff, { size: 2, speed: 80 });
      D.update = (t) => {
        const k = Math.abs(Math.sin(t * 5));
        if (target.emissive) target.emissiveIntensity = k * 0.5;
        spikes.on = t % 1.2 < 0.4;
        l.set(spikes.on ? 'spike absorbed' : 'steady voltage');
      };
      cap(
        it.id === 'cap100n'
          ? 'short noise spikes are soaked up by the capacitor right at the pin, so the chip sees a clean supply and the ADC a steady sample.'
          : 'the capacitor stores charge and releases it during sudden current steps, so the supply does not dip or spike.',
      );
      break;
    }
    case 'ds18b20': {
      const bm = api.emis(u.fx.bodyMat, 0xff3b1a);
      const l = api.label(V3(0, 9, 0), '');
      const dq = api.flow(v(A.p1, A.p1.clone().add(V3(0, -9, 0))), C.M, { size: 2 });
      D.update = (t) => {
        const T = 30 + (18 * (Math.sin(t * 0.6) + 1)) / 2;
        bm.emissiveIntensity = ((T - 30) / 18) * 0.7;
        l.set(`${T.toFixed(1)} °C → 1-Wire (GPIO4)`, T > 44 ? 'hot' : 'v');
      };
      cap(
        'the sensor measures its own temperature and sends it as a digital number on the DQ leg. Three of them share one data wire.',
      );
      break;
    }
    case 'irlz44n':
      mosfetDemo(A.g, A.d, A.s, ['VGS ≈ 12 V → ON (current flows D → S)', 'VGS = 0 V → OFF (blocked)']);
      cap(
        'yellow on the gate leg = the optocoupler applying about 12 V. With gate drive the channel conducts (red); pull the gate to 0 V and the current stops.',
      );
      break;
    case 'pfet':
      mosfetDemo(A.g, A.s, A.d, ['gate pulled 9.5 V below source → ON', 'gate = source → OFF']);
      cap(
        'a P-channel MOSFET turns on when its gate is pulled below the source. The optocoupler does that through 10 kΩ; release it and the 10 kΩ gate-source resistor turns it off.',
      );
      break;
    case 'n2n7000':
      mosfetDemo(A.p1, A.p2, A.p0, ['gate ≈ 3.4 V (one cell) → ON', 'gate 0 V → OFF']);
      cap(
        'the same switching idea as the big FETs, but its gate only gets one cell voltage — so a 2.2 kΩ pull-up is used to give it as much drive as possible.',
      );
      break;
    case 'bc547': {
      const fb = api.flow(v(A.p1.clone().add(V3(0, -8, 0)), A.p1), C.C, { size: 2 });
      const fc = api.flow(
        v(A.p0.clone().add(V3(0, -8, 0)), A.p0, V3(0, 3, 1.5), A.p2, A.p2.clone().add(V3(0, -8, 0))),
        C.P,
        { poly: true },
      );
      const l = api.label(V3(0, 12, 0), '');
      D.update = (t) => {
        const on = t % 4 < 2.4;
        fb.on = fc.on = on;
        l.set(on ? 'base 2.6 mA → buzzer current flows' : 'base off → buzzer off', on ? 'ok' : 'bad');
      };
      cap(
        'a small base current lets a much larger collector current flow — the GPIO only has to supply a few milliamps.',
      );
      break;
    }
    case 'pc817': {
      const f = u.fx;
      f.bodyMat.opacity = 0.3;
      f.bodyMat.depthWrite = false;
      f.pt.material.opacity = 0.9;
      f.top.visible = false;
      api.keep(() => {
        f.bodyMat.opacity = 1;
        f.bodyMat.depthWrite = true;
        f.led.material.opacity = 0;
        f.pt.material.opacity = 0;
        f.beam.material.opacity = 0;
        f.top.visible = true;
      });
      const fi = api.flow(
        v(A.inA.clone().add(V3(0, -5, 0)), A.inA, V3(0, 2.2, -1.6), A.inB, A.inB.clone().add(V3(0, -5, 0))),
        C.C,
        { poly: true, size: 2 },
      );
      const fo = api.flow(
        v(
          A.outC.clone().add(V3(0, -5, 0)),
          A.outC,
          V3(0, 2.2, 1.6),
          A.outE,
          A.outE.clone().add(V3(0, -5, 0)),
        ),
        C.P,
        { poly: true, size: 2 },
      );
      const l = api.label(V3(0, 9, 0), '');
      D.update = (t) => {
        const on = t % 4 < 2.4;
        fi.on = fo.on = on;
        f.led.material.opacity = on ? 1 : 0.15;
        f.beam.material.opacity = on ? 0.8 : 0;
        l.set(
          on ? 'GPIO HIGH → LED lit → transistor ON' : 'GPIO LOW → dark → transistor OFF',
          on ? 'ok' : 'bad',
        );
      };
      cap(
        'the case is shown see-through. Yellow = the 3.3 V GPIO lighting the internal LED; its light (orange) switches the phototransistor on the other side (red). The two sides never touch electrically.',
      );
      break;
    }
    case 'heatsink': {
      api.heat(V3(0, 26, -7), 14);
      api.heat(V3(0, 20, -7), 14);
      const l = api.label(V3(0, 36, 0), 'FET at 1.5 A: under 40 °C', 'hot');
      cap(
        'heat flows from the MOSFET tab through the pad into the fins and rises away as warm air through the vents.',
      );
      break;
    }
    case 'bleed': {
      api.heat(A.mid, 10);
      api.emis(u.fx.body, 0xff5a14).emissiveIntensity = 0.9;
      api.flow(v(A.a, A.b), C.H, { size: 3, speed: 15 });
      api.label(A.mid.clone().add(V3(0, 10, 0)), '3.6 V ÷ 33 Ω ≈ 110 mA · ≈ 0.39 W', 'hot');
      cap(
        "when switched across a high cell, the resistor turns about 0.39 W of that cell's energy into heat.",
      );
      break;
    }
    case 'balchannel': {
      const p = c.userData.parts;
      const of = p.op.userData.fx;
      of.bodyMat.opacity = 0.35;
      of.bodyMat.depthWrite = false;
      of.top.visible = false;
      api.keep(() => {
        of.bodyMat.opacity = 1;
        of.bodyMat.depthWrite = true;
        of.led.material.opacity = 0;
        of.beam.material.opacity = 0;
        of.top.visible = true;
        p.rb.userData.fx.body.emissiveIntensity = 0;
      });
      const rbm = api.emis(p.rb.userData.fx.body, 0xff5a14);
      const h = api.heat(V3(12, 14, -3), 10);
      const fg = api.flow(v(V3(-15, 3, 4), V3(-3, 3, 2), V3(-3, 3, 0)), C.C, { size: 2.2 });
      const fb = api.flow(v(V3(4, 14, -3), V3(20, 14, -3), V3(20, 3, 6), V3(-3, 3, 6), V3(-3, 6, 0)), C.H, {
        poly: true,
        size: 2.4,
      });
      const l = api.label(V3(0, 26, 0), '');
      D.update = (t) => {
        const ph = t % 6;
        const on = ph > 0.8 && ph < 4.6;
        of.led.material.opacity = on ? 1 : 0.1;
        of.beam.material.opacity = on ? 0.8 : 0;
        fg.on = on;
        fb.on = on && ph > 1.4;
        rbm.emissiveIntensity = on && ph > 1.4 ? 0.9 : 0;
        h.k = on ? h.k : h.k;
        D.heatOn = on && ph > 1.6;
        l.set(
          !on
            ? 'cell matched → channel off'
            : ph < 1.4
              ? '① GPIO lights PC817'
              : ph < 2.2
                ? '② 2N7000 gate pulled to cell + → ON'
                : '③ ≈110 mA through 33 Ω → heat',
          on ? 'hot' : 'ok',
        );
      };
      cap(
        'one balancing channel step by step: the ESP32 lights the optocoupler, which switches on the 2N7000, which connects the 33 Ω resistor across that one cell.',
      );
      break;
    }
    case 'xl4015': {
      api.flow(v(A.inP.clone().add(V3(-18, 0, 0)), A.inP), C.P, { speed: 60 });
      api.flow(v(A.inP, V3(-12, 3, -4), A.ind, V3(6, 3, -4), A.outP), C.H, { speed: 45 });
      api.flow(v(A.outP, A.outP.clone().add(V3(18, 0, 0))), C.P, { speed: 30 });
      const tm = api.emis(u.fx.tor.material, 0xff8a2a);
      const l = api.label(V3(0, 22, 0), '', 'hot');
      api.label(A.inP.clone().add(V3(-12, 6, 0)), '19 V in');
      api.label(A.outP.clone().add(V3(12, 6, 0)), 'to pack');
      D.update = (t) => {
        tm.emissiveIntensity = 0.2 + 0.2 * Math.sin(t * 30);
        const p = (t % 10) / 10;
        const cc = p < 0.55;
        const V = cc ? 12.9 + (p / 0.55) * 1.5 : 14.4;
        const I = cc ? 0.75 : 0.75 * Math.exp(-(p - 0.55) * 6);
        l.set(
          cc
            ? `CC · ${I.toFixed(2)} A held · pack ${V.toFixed(2)} V rising`
            : `CV · 14.40 V held · ${I.toFixed(2)} A tapering`,
        );
        u.fx.ledR.material.emissiveIntensity = 2;
        u.fx.pots.forEach((s, i) => (s.rotation.x = t * (i ? 0.6 : -0.4)));
      };
      api.keep(() => {
        u.fx.ledR.material.emissiveIntensity = 0;
      });
      cap(
        '19 V enters on the left, the switching IC and toroidal inductor step it down, and the output charges the pack: first at a constant 0.75 A (CC), then at a constant 14.40 V while the current tapers off (CV).',
      );
      break;
    }
    case 'schottky': {
      const fw = api.flow(v(A.a.clone().add(V3(-6, 0, 0)), A.b.clone().add(V3(6, 0, 0))), C.P);
      const rv = api.flow(v(A.b.clone().add(V3(8, 0, 0)), V3(3, A.b.y, 0)), C.P, { speed: 25 });
      const l = api.label(A.mid.clone().add(V3(0, 7, 0)), '');
      D.update = (t) => {
        const f = t % 6 < 3;
        fw.on = f;
        rv.on = !f;
        l.set(
          f ? 'forward: charger → pack (≈0.4 V drop)' : 'reverse: pack → charger BLOCKED',
          f ? 'ok' : 'bad',
        );
      };
      cap(
        'current passes from the charger into the pack, but when the charger is off the diode blocks the pack from feeding back into it. The silver band marks the cathode.',
      );
      break;
    }
    case 'adapter': {
      u.fx.led.material.emissiveIntensity = 2.5;
      api.keep(() => (u.fx.led.material.emissiveIntensity = 0));
      api.flow(v(A.out, A.out.clone().add(V3(40, 0, 0))), C.P);
      api.label(A.body.clone().add(V3(0, 8, 0)), '230 V AC → 19 V DC', 'hot');
      cap('mains in, 19 V DC out — a couple of volts of headroom above 14.4 V for the XL4015 to regulate.');
      break;
    }
    case 'pwmfilter': {
      const pw = api.flow(v(A.a.clone().add(V3(-10, 0, 0)), A.a, V3(-4, 3, 0)), C.C, { size: 2.4 });
      api.flow(v(V3(4, 3, 0), A.b, A.b.clone().add(V3(10, 0, 0))), C.C, { size: 2.4, speed: 18 });
      const l = api.label(V3(0, 18, 0), '');
      D.update = (t) => {
        pw.on = (t * 4) % 1 < 0.5;
        const d = 30 + (40 * (Math.sin(t * 0.5) + 1)) / 2;
        l.set(`PWM ${d.toFixed(0)} % → ${((3.3 * d) / 100).toFixed(2)} V DC → trims XL4015`);
      };
      cap(
        "the PWM input blinks on and off; after the 10 kΩ + 10 µF filter it becomes a smooth DC voltage that nudges the charger's feedback pin.",
      );
      break;
    }
    case 'mp1584': {
      api.flow(
        v(A.inP.clone().add(V3(-12, 0, 0)), A.inP, A.ind, A.outP, A.outP.clone().add(V3(12, 0, 0))),
        C.P,
        { speed: 40 },
      );
      api.label(A.inP.clone().add(V3(-10, 6, 0)), '12.8 V in');
      api.label(A.outP.clone().add(V3(10, 6, 0)), '5.0 V out', 'ok');
      cap(
        'the pack voltage goes in, fast switching through the small inductor steps it down to a steady 5 V for the ESP32.',
      );
      break;
    }
    case 'oled': {
      api.label(V3(0, 6, 0), 'live data · refresh 2 Hz', 'v');
      cap('this screen shows the live simulation — the same frame the ESP32 sends over I²C twice a second.');
      break;
    }
    case 'leds': {
      const L = [u.fx.l0, u.fx.l1, u.fx.l2];
      const l = api.label(V3(0, 16, 0), '');
      D.update = (t) => {
        const k = ((t / 1.5) | 0) % 3;
        L.forEach((x, i) => setLED(x, i === k));
        l.set(['PWR — logic powered', 'CHG — charging', 'FAULT — fault latched'][k]);
      };
      api.keep(() => L.forEach((x) => setLED(x, false)));
      cap('green = powered, amber = charging, red = a latched fault.');
      break;
    }
    case 'buzzer': {
      api.rings(A.top, 0xffd23f, { max: 16, tube: 0.05 });
      api.label(A.top.clone().add(V3(0, 6, 0)), 'fault latched → beeping', 'hot');
      cap(
        'when the BMS latches a fault, GPIO16 turns on the BC547 and the buzzer sounds until the fault is reset.',
      );
      break;
    }
    case 'rocker': {
      const pad = u.fx.pad;
      const l = api.label(V3(0, 12, 6), '');
      D.update = (t) => {
        const on = t % 4 < 2;
        pad.rotation.y = (on ? 8 : -8) * DEG;
        l.set(on ? 'I — logic powered' : 'O — logic off, no drain', on ? 'ok' : 'bad');
      };
      api.keep(() => (pad.rotation.y = 8 * DEG));
      cap(
        'the switch cuts the MP1584 input so the ESP32 does not slowly drain the pack when the project is not in use.',
      );
      break;
    }
    case 'resetbtn': {
      const capG = u.fx.cap;
      const l = api.label(V3(0, 12, 6), '');
      D.update = (t) => {
        const p = t % 3 < 0.4;
        capG.position.z = p ? -1.6 : 0;
        l.set(
          p ? 'pressed → GPIO34 LOW → clear fault if safe' : 'released (10 kΩ holds GPIO34 HIGH)',
          p ? 'hot' : 'v',
        );
      };
      api.keep(() => (capG.position.z = 0));
      cap('pressing pulls GPIO34 low. The firmware clears the latched fault only if the condition has gone.');
      break;
    }
    case 'xt60in':
    case 'xt60out': {
      const inn = it.id === 'xt60in';
      [
        [A.p, A.bp],
        [A.n, A.bn],
      ].forEach(([a, b], i) =>
        api.flow(
          inn ? v(a.clone().add(V3(0, 0, 12)), a, b) : v(b, a, a.clone().add(V3(0, 0, 12))),
          i ? C.G : C.P,
          i ? { dir: -1 } : {},
        ),
      );
      api.label(V3(0, 10, 0), inn ? '19 V in' : '12.8 V out to the LED load', 'hot');
      cap(
        'gold bullet contacts carry the current; the shaped housing only fits one way, so polarity can never be reversed.',
      );
      break;
    }
    case 'usb': {
      api.flow(v(A.a, A.b), C.M, { speed: 50 });
      api.label(A.b.clone().add(V3(0, 8, 0)), 'firmware + serial log', 'v');
      cap("the laptop flashes firmware through the ESP32's own USB port via the slot in the right wall.");
      break;
    }
    case 'harness':
    case 'cables':
    case 'jst': {
      let i = 0;
      c.traverse((m) => {
        if (m.userData.curve && i < 10) {
          api.flow(m.userData.curve, [C.P, C.G, C.C, C.M][i % 4], { size: 2.2 });
          i++;
        }
      });
      api.label(V3(0, 12, -20), 'signals along every wire', 'v');
      cap(
        'each colour carries one signal or supply. Bundled, labelled leads keep power and sensing wires apart.',
      );
      break;
    }
    case 'terminals': {
      api.flow(v(A.a.clone().add(V3(0, 0, 10)), A.a, A.a.clone().add(V3(0, -8, 0))), C.P);
      api.flow(v(A.b.clone().add(V3(0, -8, 0)), A.b, A.b.clone().add(V3(0, 0, 10))), C.G);
      api.label(V3(0, 16, 0), 'screw-clamped high-current joint', 'v');
      cap('amps flow through a clamped wire instead of a fragile jumper.');
      break;
    }
    case 'enclosure': {
      const lid = u.fx.lid;
      D.update = (t) => {
        const k = (Math.sin(t * 0.8) + 1) / 2;
        lid.position.y = 75 + k * 60;
        lid.rotation.x = -k * 0.3;
      };
      api.keep(() => {
        lid.position.y = 75;
        lid.rotation.x = 0;
      });
      api.label(V3(0, 150, 0), 'clear lid lifts off · vents at the back-right', 'v');
      cap(
        'the clear lid shows the build; the cut-outs in the front panel hold the OLED, LEDs, switch, button, XT60s and fuse.',
      );
      break;
    }
    case 'ledload': {
      const l = api.label(V3(0, 110, 0), '');
      D.update = (t) => {
        const on = t % 4 < 2.5;
        setLoadLight(c, on ? 1 : 0);
        l.set(on ? 'pack connected → light ON' : 'protection tripped → light OFF', on ? 'ok' : 'bad');
      };
      api.keep(() => setLoadLight(c, 0));
      cap('the LED bar makes protection visible: it goes dark the instant the BMS opens its MOSFETs.');
      break;
    }
    case 'laptop': {
      api.label(V3(0, 250, -100), 'live MQTT dashboard', 'v');
      cap("the laptop screen shows the live dashboard fed by the ESP32's MQTT messages.");
      break;
    }
    case 'gateres': {
      const ls = (c.userData.terms || []).map(([n, p]) => api.label(p.clone().add(V3(0, 4, 0)), n, 'v'));
      D.update = (t) => {
        const k = ((t / 1.4) | 0) % ls.length;
        ls.forEach((l, i) => (l.o.visible = i === k));
      };
      cap(
        'each resistor has one job: pull-downs keep gates off when nothing drives them (the fail-safe), pull-ups give gate drive, small ones limit LED current.',
      );
      break;
    }
    default: {
      api.label(V3(0, it.h / it.s + 8, 0), INFO[it.id].name, 'v');
      cap(INFO[it.id].how);
    }
  }
  demo = D;
  $('#iDemo').textContent = '■ Stop animation';
}
function updateDemo(dt) {
  if (!demo) return;
  demo.t += dt;
  demo.update(demo.t, dt);
  demo.flows?.forEach((f) => f.update(dt, true));
  demo.heats?.forEach((h) => h.update(dt, demo.heatOn ?? true));
  demo.rings?.forEach((r) => r.update(dt, true));
}

export {
  labLabelRenderer,
  buildLabEnclosure,
  buildLabBase,
  buildLabLEDs,
  buildLabCables,
  buildLabHeatsink,
  LAB,
  labItems,
  labById,
  pedMat,
  pedTop,
  pedRing,
  buildLab,
  labSel,
  selectLab,
  labOverview,
  termObjs,
  clearTerms,
  showTerms,
  demo,
  stopDemo,
  startDemo,
  updateDemo,
};
