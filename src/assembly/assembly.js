import * as THREE from 'three';
import { mainScene } from '../core/scene.js';
import { DEG, REDUCED, V3, clamp, ease } from '../core/utils.js';
import { INFO } from '../data/components.js';
import {
  FONT_D,
  FONT_M,
  FONT_S,
  box,
  cyl,
  face,
  mergedBoxes,
  mesh,
  silk,
  tube,
  txt,
} from '../core/helpers.js';
import { M, std } from '../core/materials.js';
import {
  G,
  buildADS1115,
  buildAdapter,
  buildBackupBMS,
  buildBase,
  buildButton,
  buildBuzzer,
  buildCell,
  buildCeramic,
  buildDS18B20,
  buildESP32,
  buildElectrolytic,
  buildFuseHolder,
  buildHeatsink,
  buildHolder,
  buildINA226,
  buildJSTHeader,
  buildLEDLoad,
  buildLaptop,
  buildMP1584,
  buildOLED,
  buildPC817,
  buildPanelLED,
  buildPlaque,
  buildQRCard,
  buildResistor,
  buildRocker,
  buildScrewTerminal,
  buildTO220,
  buildTO92,
  buildXL4015,
  buildXT60Male,
  buildXT60Panel,
  headerFemale,
  term,
} from '../models/parts.js';
import { dashTex, oledTex } from '../core/screens.js';

/* ============================== ASSEMBLY (enclosure-local mm; +z = front panel) ============================== */
const setup = new THREE.Group();
mainScene.add(setup);
const ENC_POS = V3(-70, 3, -25);
const encl = new THREE.Group();
encl.position.copy(ENC_POS);
setup.add(encl);
const parts = []; // every explodable / pickable item
const R = {}; // named references for the simulation
const PCB0 = V3(46, 14.6, -22);
const P = (u, v, h = 0) => V3(PCB0.x + u, PCB0.y + h, PCB0.z + v);

function addPart(info, obj, pos, off, o = {}) {
  const parent = o.parent || encl;
  obj.position.copy(pos);
  if (o.rot) obj.rotation.set(o.rot[0] || 0, o.rot[1] || 0, o.rot[2] || 0);
  parent.add(obj);
  const part = {
    info,
    obj,
    home: pos.clone(),
    off: off || V3(),
    delay: o.delay ?? 0.15,
    subs: o.subs || [INFO[info]?.sub],
    label: o.label,
    shell: !!o.shell,
    ext: !!o.ext,
  };
  obj.traverse((m) => {
    m.userData.part = part;
  });
  parts.push(part);
  return part;
}

/* ---------- enclosure shell ---------- */
function holeRect(path, cx, cy, w, h) {
  path.moveTo(cx - w / 2, cy - h / 2);
  path.lineTo(cx + w / 2, cy - h / 2);
  path.lineTo(cx + w / 2, cy + h / 2);
  path.lineTo(cx - w / 2, cy + h / 2);
  path.lineTo(cx - w / 2, cy - h / 2);
}
function wallGeo(w, h, holes = []) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.lineTo(-w / 2, h);
  s.lineTo(-w / 2, 0);
  holes.forEach((hd) => {
    const p = new THREE.Path();
    if (hd.r) p.absarc(hd.x, hd.y, hd.r, 0, Math.PI * 2, true);
    else holeRect(p, hd.x, hd.y, hd.w, hd.h);
    s.holes.push(p);
  });
  return new THREE.ExtrudeGeometry(s, { depth: 3, bevelEnabled: false, curveSegments: 24 });
}
const PANEL = {
  oled: [-66, 38],
  led: [
    [-28, 50],
    [-14, 50],
    [0, 50],
  ],
  rocker: [-24, 22],
  reset: [0, 22],
  xin: [38, 44],
  xout: [74, 44],
  fuse: [46, 18],
};
function frontEngraving() {
  const m = face(
    200,
    75,
    (c, s, W, H) => {
      const X = (x) => (x + 100) * s,
        Y = (y) => (75 - y) * s,
        col = '#d5d9de';
      txt(
        c,
        'IoT-ENABLED BATTERY MANAGEMENT SYSTEM',
        X(-93),
        Y(67.5),
        s * 4.6,
        col,
        'left',
        FONT_D,
        800,
        s * 112,
      );
      txt(
        c,
        '4S LiFePO4  ·  12.8 V  ·  1500 mAh',
        X(93),
        Y(67.5),
        s * 3.3,
        col,
        'right',
        FONT_S,
        500,
        s * 66,
      );
      c.fillStyle = col;
      c.fillRect(X(-94), Y(62.6), 188 * s, s * 0.35);
      c.strokeStyle = col;
      c.lineWidth = s * 0.4;
      c.beginPath();
      c.roundRect(X(-87), Y(52), 42 * s, 28 * s, s * 2);
      c.stroke();
      txt(c, 'STATUS', X(-66), Y(20.5), s * 2.6, col, 'center', FONT_S, 600);
      ['PWR', 'CHG', 'FAULT'].forEach((t, i) =>
        txt(c, t, X(PANEL.led[i][0]), Y(42.5), s * 2.5, col, 'center', FONT_S, 600),
      );
      txt(c, 'POWER', X(-24), Y(11), s * 2.5, col, 'center', FONT_S, 600);
      txt(c, 'RESET', X(0), Y(11), s * 2.5, col, 'center', FONT_S, 600);
      c.fillRect(X(17), Y(58), s * 0.35, 50 * s);
      txt(c, 'CHARGE IN', X(38), Y(33.5), s * 2.8, col, 'center', FONT_S, 600);
      txt(c, '19 V DC', X(38), Y(29.6), s * 2.2, col, 'center', FONT_S, 400);
      txt(c, 'LOAD OUT', X(74), Y(33.5), s * 2.8, col, 'center', FONT_S, 600);
      txt(c, '12.8 V · 1.5 A max', X(74), Y(29.6), s * 2.2, col, 'center', FONT_S, 400, s * 30);
      txt(c, 'FUSE', X(56), Y(20), s * 2.6, col, 'left', FONT_S, 600);
      txt(c, '5 A fast', X(56), Y(15.8), s * 2.2, col, 'left', FONT_S, 400);
      txt(
        c,
        'LiFePO4 PACK — DO NOT SHORT THE OUTPUT',
        X(-93),
        Y(5.5),
        s * 2.1,
        col,
        'left',
        FONT_S,
        500,
        s * 100,
      );
    },
    { ppm: 9, rough: 0.7 },
  );
  m.position.set(0, 37.5, 75.03);
  return m;
}
function buildEnclosureShell() {
  const out = {};
  const edgeLines = (geo, color = 0x3a424c) =>
    new THREE.LineSegments(
      new THREE.EdgesGeometry(geo, 30),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.5 }),
    );
  // front panel with real cut-outs
  const fh = [
    { x: PANEL.oled[0], y: PANEL.oled[1], w: 36, h: 21 },
    ...PANEL.led.map(([x, y]) => ({ x, y, r: 4 })),
    { x: PANEL.rocker[0], y: PANEL.rocker[1], w: 19, h: 13 },
    { x: PANEL.reset[0], y: PANEL.reset[1], r: 6 },
    { x: PANEL.xin[0], y: PANEL.xin[1], w: 16, h: 8.6 },
    { x: PANEL.xout[0], y: PANEL.xout[1], w: 16, h: 8.6 },
    { x: PANEL.fuse[0], y: PANEL.fuse[1], r: 6 },
  ];
  const front = new THREE.Group();
  const fg = wallGeo(200, 75, fh);
  const fm = mesh(fg, [M.acrylicBlack, M.acrylicEdge], 0, 0, 72, front);
  front.add(frontEngraving());
  out.front = front;
  // back wall with vents near the FETs (right side)
  const bh = [];
  for (let i = 0; i < 8; i++) bh.push({ x: 42 + i * 6.5, y: 40, w: 3, h: 34 });
  const back = new THREE.Group();
  mesh(wallGeo(200, 75, bh), [M.acrylicBlack, M.acrylicEdge], 0, 0, -75, back);
  out.back = back;
  // right wall: USB slot + vents near the back
  const rh = [{ x: 5, y: 26, w: 14, h: 8 }];
  for (let i = 0; i < 6; i++) rh.push({ x: -66 + i * 6, y: 40, w: 3, h: 30 });
  const right = new THREE.Group();
  const rw = mesh(wallGeo(144, 75, rh), [M.acrylicBlack, M.acrylicEdge], 100, 0, 0, right);
  rw.rotation.y = -Math.PI / 2;
  out.right = right;
  const left = new THREE.Group();
  const lw = mesh(wallGeo(144, 75), [M.acrylicBlack, M.acrylicEdge], -97, 0, 0, left);
  lw.rotation.y = -Math.PI / 2;
  out.left = left;
  // finger-joint cues on the vertical corners
  for (const sx of [-1, 1]) {
    const tabs = [];
    for (const sz of [-1, 1])
      for (let k = 0; k < 6; k += 2) tabs.push([3.06, 12.5, 3.06, sx * 98.5, 6.25 + k * 12.5, sz * 73.5]);
    mergedBoxes(tabs, M.acrylicEdge, sx < 0 ? left : right);
  }
  // engraved labels on right wall
  const usbL = face(
    30,
    8,
    (c, s, W, H) => txt(c, 'USB · ESP32', W / 2, H / 2, s * 2.6, '#c7ccd2', 'center', FONT_S, 600),
    { ppm: 10 },
  );
  usbL.rotation.y = Math.PI / 2;
  usbL.position.set(100.03, 17, 5);
  right.add(usbL);
  // floor + feet
  const floor = new THREE.Group();
  box(194, 3, 144, M.acrylicBlack, 0, 1.5, 0, floor);
  for (const x of [-88, 88]) for (const z of [-63, 63]) cyl(6, 6, 3, M.rubber, x, -1.5, z, floor, 20);
  out.floor = floor;
  // clear lid
  const lid = new THREE.Group();
  const lg = new THREE.BoxGeometry(200, 3, 150);
  const lm = mesh(lg, M.acrylicClear, 0, 1.5, 0, lid);
  lm.castShadow = false;
  const le = edgeLines(lg, 0xbfe3ff);
  le.position.y = 1.5;
  le.material.opacity = 0.55;
  lid.add(le);
  for (const x of [-94, 94]) for (const z of [-69, 69]) cyl(2.6, 2.6, 0.8, M.chrome, x, 3.4, z, lid, 16);
  out.lid = lid;
  return out;
}

/* ---------- main PCB (bare) ---------- */
function buildPCBBare(withStandoffs = true) {
  const g = G('pcb');
  box(100, 1.6, 100, M.pcbBlack, 0, -0.8, 0, g);
  const sk = silk(
    100,
    100,
    0.01,
    (c, s, X, Z, W, H) => {
      const U = (u) => X(u),
        Vv = (v) => Z(v);
      // copper traces (subtle)
      c.strokeStyle = 'rgba(60,66,74,.95)';
      c.lineWidth = s * 0.55;
      c.lineCap = 'round';
      const tr = [
        [
          [-43, 44],
          [-43, 30],
          [-28, 10],
        ],
        [
          [-17, 44],
          [-10, 30],
          [-20, -8],
        ],
        [
          [-30, 44],
          [-30, 36],
          [10, -40],
        ],
        [
          [-45, 8],
          [-30, -14],
          [10, -40],
        ],
        [
          [22, 27],
          [0, -23],
        ],
        [
          [22, 27],
          [-37, -23],
        ],
        [
          [22, 27],
          [-25, 18],
        ],
        [
          [-28, -3],
          [22, 27],
        ],
        [
          [-1, -3],
          [22, 27],
        ],
        [
          [24.5, -33],
          [41.5, -33],
        ],
        [
          [41.5, -33],
          [-17, 44],
        ],
        [
          [24.5, -33],
          [-43, 44],
        ],
        [
          [-45, -25],
          [-28, 33],
        ],
        [
          [22, -16],
          [-17, 44],
        ],
        [
          [37, -2],
          [22, 27],
        ],
      ];
      tr.forEach((pts) => {
        c.beginPath();
        pts.forEach(([u, v], i) => {
          const x = U(u),
            y = Vv(v);
          if (!i) c.moveTo(x, y);
          else {
            const [pu, pv] = pts[i - 1];
            c.lineTo(U(pu), y);
            c.lineTo(x, y);
          }
        });
        c.stroke();
      });
      c.lineWidth = s * 1.6;
      c.strokeStyle = 'rgba(58,62,70,1)';
      c.beginPath();
      c.moveTo(U(-43), Vv(40));
      c.lineTo(U(-43), Vv(-8));
      c.lineTo(U(-24), Vv(-8));
      c.stroke();
      // silkscreen
      c.strokeStyle = '#e9ecef';
      c.lineWidth = s * 0.25;
      c.fillStyle = '#e9ecef';
      const outline = (u, v, w, d, lab, dx = 0, dz = -1) => {
        c.strokeRect(U(u - w / 2), Vv(v - d / 2), w * s, d * s);
        if (lab)
          txt(c, lab, U(u + dx), Vv(v + dz * (d / 2 + 1.6)), s * 1.6, '#e9ecef', 'center', FONT_M, 600);
      };
      outline(22, 27, 54, 30, 'U1 ESP32');
      outline(-25, 18, 30, 20, 'U2 ADS1115');
      outline(-28, -3, 25, 25, 'U3 INA226');
      outline(-1, -3, 24, 19, 'U4 5V');
      outline(-45, -25, 6, 16, 'J1 BAL', 3, -1);
      outline(-46, -6, 6, 11, 'J2', 0, -1);
      outline(-45, 15, 7, 22, 'J3/J4', 0, -1);
      ['RB1', 'RB2', 'RB3', 'RB4'].forEach((t, i) => outline(-42 + i * 13, -43, 12, 5, t));
      for (let i = 0; i < 7; i++) outline(-37 + i * 7.5, -23, 5.6, 7, 'OK' + (i + 1), 0, 1);
      outline(24.5, -33, 16, 5, 'Q1 CHG', 0, 1);
      outline(41.5, -33, 16, 5, 'Q2 DSG', 0, 1);
      outline(10, -40, 11, 5, 'Q3');
      ['Q4', 'Q5', 'Q6', 'Q7'].forEach((t, i) => outline(18 + i * 7, -25, 5, 3, t, 0, -1));
      outline(22, -16, 16, 5, 'D1', -10, 0);
      c.beginPath();
      c.arc(U(16), Vv(-6), 5 * s, 0, 7);
      c.stroke();
      txt(c, 'C1', U(16), Vv(-12.5), s * 1.5, '#e9ecef');
      c.beginPath();
      c.arc(U(16), Vv(6), 5 * s, 0, 7);
      c.stroke();
      txt(c, 'C2', U(10), Vv(6), s * 1.5, '#e9ecef');
      c.beginPath();
      c.arc(U(37), Vv(-2), 6.2 * s, 0, 7);
      c.stroke();
      txt(c, 'BZ1', U(46), Vv(-9), s * 1.5, '#e9ecef');
      ['PACK', 'CHG', 'LOAD'].forEach((t, i) =>
        txt(c, t, U(-43 + i * 13), Vv(38.5), s * 1.6, '#e9ecef', 'center', FONT_M, 600),
      );
      outline(4, 46, 23, 6, 'J5 PANEL', 0, -1);
      outline(25, 46, 13, 6, 'J6 OLED', 0, -1);
      outline(-28, 33.5, 28, 9, 'R1–R14 DIVIDERS', 0, -1);
      txt(c, 'IoT BMS v1.0', U(36), Vv(46), s * 2.2, '#e9ecef', 'center', FONT_M, 600);
      txt(c, '★ STAR GND', U(-40), Vv(28), s * 1.2, '#e9ecef', 'left');
      // mount holes
      for (const u of [-46, 46])
        for (const v of [-46, 46]) {
          c.fillStyle = '#d9ad57';
          c.beginPath();
          c.arc(U(u), Vv(v), 2.8 * s, 0, 7);
          c.fill();
          c.fillStyle = '#060606';
          c.beginPath();
          c.arc(U(u), Vv(v), 1.7 * s, 0, 7);
          c.fill();
        }
    },
    { ppm: 12, rough: 0.45 },
  );
  g.add(sk);
  if (withStandoffs)
    for (const u of [-46, 46])
      for (const v of [-46, 46]) {
        mesh(new THREE.CylinderGeometry(2.7, 2.7, 10, 6), M.brass, u, -1.6 - 5, v, g);
        cyl(2.7, 2.7, 1.4, M.brass, u, 0.7, v, g, 18);
      }
  term(g, 'PACK +/− (screw terminal)', -43, 2, 44);
  term(g, 'CHG +/−', -30, 2, 44);
  term(g, 'LOAD +/−', -17, 2, 44);
  term(g, 'J1 balance header', -45, 2, -25);
  term(g, 'U1 ESP32 headers', 22, 2, 27);
  term(g, 'Star ground point', -40, 2, 28);
  return g;
}

/* ---------- build the full assembly ---------- */
const wires = new THREE.Group();
encl.add(wires);
const WM = {
  red: M.wireRed.clone(),
  black: M.wireBlack.clone(),
  yel: M.wireYel.clone(),
  blu: M.wireBlu.clone(),
  org: M.wireOrg.clone(),
  grn: M.wireGrn.clone(),
  wht: M.wireWht.clone(),
  pur: M.wirePur.clone(),
};
const wireMats = Object.values(WM);
const WIRES = {};
function wire(name, pts, mat, r = 1) {
  const t = tube(
    pts.map((p) => V3(...p)),
    r,
    mat,
    wires,
    Math.max(40, pts.length * 14),
  );
  WIRES[name] = t.userData.curve;
  t.userData.wire = name;
  return t;
}

function buildAssembly() {
  const sh = buildEnclosureShell();
  R.shell = sh;
  addPart('enclosure', sh.floor, V3(0, 0, 0), V3(0, -20, 0), {
    delay: 0,
    subs: ['enclosure'],
    shell: true,
    label: 'Acrylic floor + rubber feet',
  });
  addPart('enclosure', sh.back, V3(), V3(0, 0, -150), {
    delay: 0.04,
    subs: ['enclosure'],
    shell: true,
    label: 'Back wall (vents)',
  });
  addPart('enclosure', sh.left, V3(), V3(-160, 0, 0), {
    delay: 0.04,
    subs: ['enclosure'],
    shell: true,
    label: 'Left wall',
  });
  addPart('enclosure', sh.right, V3(), V3(160, 0, 0), {
    delay: 0.04,
    subs: ['enclosure'],
    shell: true,
    label: 'Right wall (USB slot, vents)',
  });
  addPart('enclosure', sh.front, V3(), V3(0, 8, 150), {
    delay: 0.06,
    subs: ['enclosure', 'ui'],
    shell: true,
    label: 'Engraved front panel',
  });
  R.lidPart = addPart('enclosure', sh.lid, V3(0, 75, 0), V3(0, 240, 0), {
    delay: 0,
    subs: ['enclosure'],
    shell: true,
    label: 'Clear acrylic lid',
  });

  // ---------- panel-mounted parts (origin at outer face z=75) ----------
  const pz = 75,
    poff = V3(0, 8, 235);
  R.oled = buildOLED(oledTex);
  addPart('oled', R.oled, V3(PANEL.oled[0], PANEL.oled[1], 69.5), V3(0, 8, 205), {
    rot: [Math.PI / 2, 0, 0],
    delay: 0.1,
  });
  R.leds = ['#3ddc84', '#ffab2e', '#ff3b3b'].map((c, i) => {
    const l = buildPanelLED(c);
    addPart('leds', l, V3(PANEL.led[i][0], PANEL.led[i][1], pz), poff, {
      delay: 0.1,
      label: ['Green PWR LED', 'Amber CHG LED', 'Red FAULT LED'][i],
    });
    return l;
  });
  R.rocker = buildRocker();
  addPart('rocker', R.rocker, V3(...PANEL.rocker, pz), poff, { delay: 0.1 });
  R.button = buildButton();
  addPart('resetbtn', R.button, V3(...PANEL.reset, pz), poff, { delay: 0.1 });
  R.xin = buildXT60Panel();
  addPart('xt60in', R.xin, V3(...PANEL.xin, pz), poff, { delay: 0.1, subs: ['iface', 'charge'] });
  R.xout = buildXT60Panel();
  addPart('xt60out', R.xout, V3(...PANEL.xout, pz), poff, { delay: 0.1, subs: ['iface', 'protect'] });
  R.fuse = buildFuseHolder();
  addPart('fuse', R.fuse, V3(...PANEL.fuse, pz), poff, { delay: 0.1, subs: ['battery', 'protect'] });

  // ---------- battery (left half) ----------
  const HC = V3(-53, 3, -31);
  R.holder = buildHolder(false);
  addPart('holder', R.holder, HC.clone(), V3(-70, 70, -20), { delay: 0.16 });
  R.cells = [];
  R.holder.userData.cellX.forEach((x, i) => {
    const c = buildCell(i % 2 === 1);
    addPart('cell', c, V3(HC.x + x, HC.y + 2, HC.z), V3(-70 + x * 0.55, 150, -20), {
      delay: 0.22,
      label: `LiFePO4 cell ${i + 1}`,
    });
    R.cells.push(c);
  });
  R.ds = [];
  for (const [i, x] of [
    [0, -20],
    [1, 20],
  ]) {
    const s = buildDS18B20();
    s.scale.setScalar(1);
    const k = new THREE.Group();
    k.add(s);
    s.rotation.x = -Math.PI / 2;
    s.position.set(0, 2.4, 0);
    box(9, 0.25, 22, M.kapton, 0, 4.9, -2, k).castShadow = false;
    addPart('ds18b20', k, V3(HC.x + x, 19.2, HC.z + 4), V3(-70 + x * 0.55, 200, -20), {
      delay: 0.26,
      label: `DS18B20 #${i + 1} (between cells ${i ? '3–4' : '1–2'})`,
      subs: ['measure', 'battery'],
    });
    R.ds.push(k);
  }
  // XL4015 on 5 mm standoffs
  const xl = new THREE.Group();
  R.xl4015 = buildXL4015();
  xl.add(R.xl4015);
  R.xl4015.position.y = 5;
  for (const x of [-24, 24])
    for (const z of [-9, 9]) mesh(new THREE.CylinderGeometry(2.4, 2.4, 5, 6), M.brass, x, 2.5, z, xl);
  addPart('xl4015', xl, V3(-58, 3, 28), V3(-90, 50, 90), { delay: 0.16 });
  R.backup = buildBackupBMS();
  addPart('backupbms', R.backup, V3(-14, 3.2, 36), V3(-40, 20, 110), {
    rot: [0, Math.PI / 2, 0],
    delay: 0.16,
    subs: ['battery', 'protect'],
  });

  // ---------- main PCB ----------
  const pcbOff = V3(60, 60, -10);
  R.pcb = buildPCBBare(true);
  addPart('pcb', R.pcb, PCB0.clone(), pcbOff, { delay: 0.16, subs: ['iface', 'pcb'] });
  const on = (info, obj, u, v, h, extra, o = {}) =>
    addPart(info, obj, P(u, v, h), pcbOff.clone().add(extra), {
      delay: o.delay ?? 0.3,
      rot: o.rot,
      label: o.label,
      subs: [...(o.subs || [INFO[info].sub]), 'pcb'],
    });
  // terminals
  R.tPack = buildScrewTerminal();
  on('terminals', R.tPack, -43, 44, 0, V3(0, 40, 0), { label: 'PACK terminal', delay: 0.26 });
  R.tChg = buildScrewTerminal();
  on('terminals', R.tChg, -30, 44, 0, V3(0, 40, 0), { label: 'CHG terminal', delay: 0.26 });
  R.tLoad = buildScrewTerminal();
  on('terminals', R.tLoad, -17, 44, 0, V3(0, 40, 0), { label: 'LOAD terminal', delay: 0.26 });
  on('terminals', buildScrewTerminal(), -45, 8, 0, V3(-10, 40, 0), {
    rot: [0, -Math.PI / 2, 0],
    label: 'J3 XL-IN terminal',
    delay: 0.26,
  });
  on('terminals', buildScrewTerminal(), -45, 22, 0, V3(-10, 40, 0), {
    rot: [0, -Math.PI / 2, 0],
    label: 'J4 XL-OUT terminal',
    delay: 0.26,
  });
  on('jstxh', buildJSTHeader(5), -45, -25, 0, V3(-10, 40, 0), {
    rot: [0, Math.PI / 2, 0],
    label: 'J1 balance header',
    delay: 0.26,
  });
  on('ds18b20', buildJSTHeader(3), -46, -6, 0, V3(-10, 40, 0), {
    rot: [0, Math.PI / 2, 0],
    label: 'J2 temperature-sensor header',
    delay: 0.26,
    subs: ['measure'],
  });
  on('harness', buildJSTHeader(8), 4, 46, 0, V3(0, 40, 10), {
    label: 'J5 panel harness header',
    delay: 0.26,
    subs: ['ui', 'iface'],
  });
  on('harness', buildJSTHeader(4), 25, 46, 0, V3(0, 40, 10), {
    label: 'J6 OLED header',
    delay: 0.26,
    subs: ['ui', 'iface'],
  });
  // measurement
  R.ads = buildADS1115();
  on('ads1115', R.ads, -25, 18, 2.5, V3(-20, 110, 30));
  R.ina = buildINA226();
  on('ina226', R.ina, -28, -3, 2.5, V3(-30, 110, 0));
  for (let r = 0; r < 2; r++)
    for (let i = 0; i < 7; i++)
      on(
        'divider',
        buildResistor({ body: 0x3e6fc4, bands: 'nkkov', raise: 1, upright: true }),
        -40 + i * 4,
        31 + r * 5,
        0,
        V3(-20, 70, 30),
        { label: `100 kΩ divider R${r * 7 + i + 1}`, delay: 0.28 },
      );
  for (const [u, v] of [
    [-11, 30],
    [-11, 34.5],
    [-7, 30],
    [-7, 34.5],
    [-14, -12],
    [4, 10],
  ])
    on('cap100n', buildCeramic(), u, v, 0, V3(-10, 65, 20), { delay: 0.28 });
  // protection
  R.q1 = buildTO220('IRLZ44N\nQ1 CHG');
  on('irlz44n', R.q1, 24.5, -33, 0, V3(30, 90, -60), { label: 'Q1 IRLZ44N — charge FET' });
  R.q2 = buildTO220('IRLZ44N\nQ2 DSG');
  on('irlz44n', R.q2, 41.5, -33, 0, V3(30, 90, -60), { label: 'Q2 IRLZ44N — discharge FET' });
  R.hs = [];
  for (const u of [24.5, 41.5]) {
    const h = buildHeatsink();
    h.scale.set(0.8, 1, 1);
    on('heatsink', h, u, -33 - 2.2, 0, V3(30, 105, -80), { delay: 0.3 });
    R.hs.push(h);
  }
  const ds3 = new THREE.Group();
  const d3 = buildDS18B20();
  d3.rotation.x = -Math.PI / 2;
  d3.position.y = 2.4;
  ds3.add(d3);
  on('ds18b20', ds3, 24.5, -41, 26, V3(30, 150, -80), {
    label: 'DS18B20 #3 (glued to the FET heatsink)',
    subs: ['measure', 'protect'],
    delay: 0.34,
  });
  R.ds.push(ds3);
  R.optos = [];
  const optoRole = [
    'OK1 — Q1 charge-FET driver (GPIO25)',
    'OK2 — Q2 discharge-FET driver (GPIO26)',
    'OK3 — balance ch 1 (GPIO27)',
    'OK4 — balance ch 2 (GPIO14)',
    'OK5 — balance ch 3 (GPIO32)',
    'OK6 — balance ch 4 (GPIO33)',
    'OK7 — charger enable (GPIO17)',
  ];
  for (let i = 0; i < 7; i++) {
    const o = buildPC817();
    on('pc817', o, -37 + i * 7.5, -23, 0, V3(0, 80, -20), {
      label: 'PC817 ' + optoRole[i],
      subs: [i < 2 ? 'protect' : i < 6 ? 'balance' : 'charge'],
    });
    R.optos.push(o);
    on(
      'gateres',
      buildResistor({ bands: 'oonG', raise: 1, upright: true }),
      -37 + i * 7.5 - 1.27,
      -31,
      0,
      V3(0, 70, -20),
      {
        label: '330 Ω opto LED resistor',
        subs: [i < 2 ? 'protect' : i < 6 ? 'balance' : 'charge'],
        delay: 0.28,
      },
    );
  }
  // balancing
  R.n2n = [];
  R.bleed = [];
  for (let i = 0; i < 4; i++) {
    const q = buildTO92('2N7000', ['S', 'G', 'D'], 3);
    on('n2n7000', q, 18 + i * 7, -24, 3, V3(0, 95, -40), { label: `Q${4 + i} 2N7000 — balance ch ${i + 1}` });
    R.n2n.push(q);
    on(
      'gateres',
      buildResistor({ bands: 'nkyG', raise: 1, upright: true }),
      18 + i * 7,
      -20.5,
      0,
      V3(0, 75, -30),
      { label: '100 kΩ balancing gate pull-down', subs: ['balance'], delay: 0.28 },
    );
    const b = buildResistor({ L: 11, r: 2.4, body: 0x7fa6c9, bands: 'ookG', raise: 6, span: 12.7 });
    on('bleed', b, -42 + i * 13, -43, 0, V3(0, 100, -50), {
      label: `RB${i + 1} 33 Ω 1 W bleed — cell ${i + 1}`,
    });
    R.bleed.push(b);
  }
  // charging on PCB
  R.q3 = buildTO220('IRF9540N\nQ3');
  on('pfet', R.q3, 10, -40, 0, V3(0, 100, -60));
  R.d1 = buildResistor({ L: 9.5, r: 2.6, body: 0x161616, bands: 'S', raise: 1, span: 15 });
  on('schottky', R.d1, 22, -16, 0, V3(10, 85, -20));
  const pw = new THREE.Group();
  const pr1 = buildResistor({ bands: 'nkoG', raise: 0.6, span: 7.62 });
  pr1.position.set(-7, 0, 0);
  pw.add(pr1);
  const pc = buildElectrolytic(2.5, 11, '10µF 25V', '#1c2e52');
  pw.add(pc);
  const pr2 = buildResistor({ bands: 'nkyG', raise: 0.6, span: 7.62 });
  pr2.position.set(7, 0, 0);
  pw.add(pr2);
  on('pwmfilter', pw, 37, 9.3, 0, V3(30, 70, 20));
  // logic power
  R.mp = buildMP1584();
  on('mp1584', R.mp, -1, -3, 0, V3(0, 105, -10));
  on('cap470', buildElectrolytic(5, 16, '470µF 25V'), 16, -6, 0, V3(10, 75, -10), {
    label: 'C1 470 µF (pack terminals)',
  });
  on('cap470', buildElectrolytic(5, 16, '470µF 25V'), 16, 6, 0, V3(10, 75, -10), {
    label: 'C2 470 µF (5 V buck output)',
  });
  on('cap100u', buildElectrolytic(2.5, 11, '100µF 10V', '#2a2d33'), -8, 11, 0, V3(0, 70, 10));
  // brain + UI on board
  const hdr = new THREE.Group();
  headerFemale(15, hdr, 0, 0, -12.7);
  headerFemale(15, hdr, 0, 0, 12.7);
  on('esp32', hdr, 22, 27, 0, V3(20, 70, 30), {
    label: 'Female headers for the ESP32 (removable)',
    delay: 0.3,
  });
  R.esp = buildESP32();
  on('esp32', R.esp, 22, 27, 8.5, V3(20, 140, 30), { delay: 0.36 });
  R.buzzer = buildBuzzer();
  on('buzzer', R.buzzer, 37, -2, 0, V3(30, 80, -10));
  R.bc547 = buildTO92('BC547', ['C', 'B', 'E'], 4);
  on('bc547', R.bc547, 30, -9, 3, V3(30, 70, -10));

  // ---------- internal wiring ----------
  wire(
    'packP',
    [
      [-23, 16, -66],
      [-16, 22, -68],
      [-9, 10, -62],
      [-8, 5.5, -30],
      [-8, 5.5, 6],
      [8, 5.5, 34],
      [34, 8, 42],
      [46, 15, 44.5],
    ],
    WM.red,
  );
  wire(
    'fuseOut',
    [
      [46, 18, 45],
      [38, 14, 40],
      [14, 13, 34],
      [3.4, 15, 31],
      [0.5, 17.5, 27.2],
    ],
    WM.red,
  );
  wire(
    'packN',
    [
      [-83, 16, -66],
      [-80, 26, -62],
      [-40, 26, -63],
      [-14, 22, -63],
      [-10.5, 6, -50],
      [-10.5, 6, 12],
      [3, 7, 31],
      [5.6, 17.5, 27.2],
    ],
    WM.black,
  );
  const balCols = [WM.black, WM.red, WM.yel, WM.blu, WM.org];
  const bnodes = [
    [-83, 18, -65],
    [-73, 20, 6],
    [-53, 18, -65],
    [-33, 20, 6],
    [-23, 18, -65],
  ];
  bnodes.forEach((n, i) => {
    const jz = -47 - 5 + i * 2.5;
    const pts =
      n[2] < 0
        ? [n, [n[0] + 4, 27, -62], [-12, 28 + i * 0.6, -56 + i], [-4, 27, jz + 2], [1, 23, jz]]
        : [n, [n[0] + 3, 27, 2], [-13, 27 + i * 0.4, -8], [-6, 27, jz + 8], [1, 23, jz]];
    wire('bal' + i, pts, balCols[i], 0.55);
  });
  wire(
    'j3p',
    [
      [-3.5, 18, -16.5],
      [-11, 16, -14],
      [-26, 15, 4],
      [-58, 15, 12],
      [-82.5, 11, 23.5],
    ],
    WM.red,
    0.9,
  );
  wire(
    'j3n',
    [
      [-3.5, 18, -11.5],
      [-10, 15, -8],
      [-24, 14, 8],
      [-56, 14, 14],
      [-82.5, 11, 32.5],
    ],
    WM.black,
    0.9,
  );
  wire(
    'j4p',
    [
      [-3.5, 18, -2.5],
      [-14, 15, 8],
      [-28, 13, 16],
      [-33.5, 11, 23.5],
    ],
    WM.red,
    0.9,
  );
  wire(
    'j4n',
    [
      [-3.5, 18, 2.5],
      [-13, 14, 13],
      [-26, 12, 26],
      [-33.5, 11, 32.5],
    ],
    WM.black,
    0.9,
  );
  wire(
    'chgP',
    [
      [42, 44, 56],
      [40, 34, 48],
      [24, 24, 37],
      [13.4, 17.5, 27.2],
    ],
    WM.red,
  );
  wire(
    'chgN',
    [
      [34, 44, 56],
      [33, 32, 49],
      [22, 22, 38],
      [18.5, 17.5, 27.2],
    ],
    WM.black,
  );
  wire(
    'loadP',
    [
      [78, 44, 56],
      [72, 32, 46],
      [40, 22, 36],
      [26.5, 17.5, 27.2],
    ],
    WM.red,
  );
  wire(
    'loadN',
    [
      [70, 44, 56],
      [66, 30, 47],
      [38, 20, 37],
      [31.5, 17.5, 27.2],
    ],
    WM.black,
  );
  // harnesses to the panel
  const hcol = [WM.red, WM.black, WM.grn, WM.yel, WM.org, WM.blu];
  hcol.forEach((m, i) =>
    wire(
      'j5_' + i,
      [
        [-4.8 + i * 2.5, 22, 46 - 22 + 2],
        [-2 + i * 2, 30, 34],
        [-14 + i * 2, 38 + i, 50],
        i < 3 ? [PANEL.led[i][0], 50, 58] : i === 3 ? [-24, 24, 54] : i === 4 ? [-22, 22, 54] : [0, 22, 52],
      ],
      m,
      0.45,
    ),
  );
  [WM.black, WM.red, WM.yel, WM.blu].forEach((m, i) =>
    wire(
      'j6_' + i,
      [
        [21.25 + i * 2.5, 22, 26],
        [16 + i, 40, 40],
        [-30, 54, 56],
        [-64.2 + i * 2.5 - 3.8, 50.5, 63.5],
      ],
      m,
      0.45,
    ),
  );
  // DS18B20 leads
  [
    [-73, 20, -27],
    [-33, 20, -27],
  ].forEach((s, k) =>
    [WM.black, WM.yel, WM.red].forEach((m, i) =>
      wire(
        `ds${k}_${i}`,
        [
          [s[0] - 1.27 + i * 1.27, s[1] + 0.5, s[2] + 6],
          [s[0] + 8, 27 - i * 0.5, s[2] + 8],
          [-14, 26 + k, -12],
          [0, 22, -28.5 + i * 2.5],
        ],
        m,
        0.35,
      ),
    ),
  );
  [WM.black, WM.yel, WM.red].forEach((m, i) =>
    wire(
      'ds2_' + i,
      [
        [69.2 + i * 1.27, 42, -62],
        [62, 38, -56],
        [30, 30, -42],
        [0, 22, -28.5 + i * 2.5],
      ],
      m,
      0.35,
    ),
  );
}

/* ---------- external setup (setup coords) ---------- */
const ext = {};
const extCables = new THREE.Group();
setup.add(extCables);
function buildSetup() {
  // presentation table + base
  const table = new THREE.Mesh(new THREE.BoxGeometry(2000, 20, 1100), std(0x24262a, 0.82));
  table.position.y = -28;
  table.receiveShadow = true;
  mainScene.add(table);
  ext.table = table;
  ext.base = buildBase();
  setup.add(ext.base);
  ext.qr = buildQRCard();
  ext.qr.position.set(-228, 0, -118);
  ext.qr.rotation.y = 22 * DEG;
  setup.add(ext.qr);
  ext.plaque = buildPlaque();
  ext.plaque.position.set(-95, 0, 138);
  setup.add(ext.plaque);
  ext.laptop = buildLaptop(dashTex);
  ext.laptop.position.set(-520, -18, -20);
  ext.laptop.rotation.y = 26 * DEG;
  mainScene.add(ext.laptop);
  ext.laptop.traverse((m) => {
    m.userData.pickInfo = 'laptop';
  });
  const loadLabel = new THREE.Group();
  const pl = new THREE.Group();
  pl.rotation.x = -55 * DEG;
  pl.position.y = 3;
  loadLabel.add(pl);
  box(78, 30, 4, M.acrylicBlack, 0, 15, 0, pl);
  const lf = face(
    78,
    30,
    (c, s, W, H) => {
      txt(c, 'DEMO LOAD', W / 2, H * 0.36, s * 7.5, '#eee', 'center', FONT_D, 800);
      txt(c, '12 V LED  ·  ≈ 0.4 A', W / 2, H * 0.72, s * 4.6, '#a9b1ba');
    },
    { ppm: 6 },
  );
  lf.position.set(0, 15, 2.05);
  pl.add(lf);
  box(70, 4, 16, M.acrylicBlack, 0, 2, -8, loadLabel);
  loadLabel.position.set(150, 0, 132);
  setup.add(loadLabel);
  ext.loadLabel = loadLabel;

  R.adapter = buildAdapter(true);
  addPart('adapter', R.adapter, V3(170, 0, -102), V3(120, 40, -40), {
    parent: setup,
    rot: [0, Math.PI, 0],
    ext: true,
    delay: 0.1,
  });
  R.ledload = buildLEDLoad();
  addPart('ledload', R.ledload, V3(150, 0, 72), V3(120, 30, 80), { parent: setup, ext: true, delay: 0.1 });

  // XT60 leads with cables
  const E = (x, y, z) => V3(x + ENC_POS.x, y + ENC_POS.y, z + ENC_POS.z);
  const lead = (plugPos, pathR, pathB, name) => {
    const g = new THREE.Group();
    const plug = buildXT60Male();
    plug.rotation.y = Math.PI;
    plug.position.copy(plugPos);
    g.add(plug);
    const tr = tube(pathR, 1.6, M.wireRed, g, 90),
      tb = tube(pathB, 1.6, M.wireBlack, g, 90);
    WIRES[name + 'R'] = tr.userData.curve;
    WIRES[name + 'B'] = tb.userData.curve;
    return g;
  };
  const cp = E(PANEL.xin[0], PANEL.xin[1], 80.5);
  const chg = lead(
    cp,
    [
      V3(cp.x - 4, cp.y, cp.z + 15),
      V3(cp.x - 4, cp.y - 20, cp.z + 28),
      V3(cp.x + 10, 6, 96),
      V3(70, 5, 92),
      V3(122, 6, 20),
      V3(112, 10, -78),
      V3(100, 15, -100),
    ],
    [
      V3(cp.x + 4, cp.y, cp.z + 15),
      V3(cp.x + 4, cp.y - 22, cp.z + 26),
      V3(cp.x + 16, 5, 92),
      V3(74, 4, 88),
      V3(126, 5, 18),
      V3(115, 9, -82),
      V3(100, 15, -104),
    ],
    'cabChg',
  );
  addPart('cables', chg, V3(), V3(40, 0, 300), {
    parent: extCables,
    ext: true,
    delay: 0.08,
    label: 'XT60 charge lead (adapter → CHARGE IN)',
    subs: ['iface', 'charge'],
  });
  const lp = E(PANEL.xout[0], PANEL.xout[1], 80.5);
  const ld = lead(
    lp,
    [
      V3(lp.x + 4, lp.y, lp.z + 15),
      V3(lp.x + 6, lp.y - 18, lp.z + 26),
      V3(lp.x + 20, 6, 96),
      V3(46, 8, 92),
      V3(52, 50, 76),
      V3(54, 85, 75),
    ],
    [
      V3(lp.x - 4, lp.y, lp.z + 15),
      V3(lp.x - 2, lp.y - 20, lp.z + 24),
      V3(lp.x + 14, 5, 98),
      V3(42, 8, 86),
      V3(48, 50, 70),
      V3(54, 85, 69),
    ],
    'cabLoad',
  );
  addPart('cables', ld, V3(), V3(90, 0, 300), {
    parent: extCables,
    ext: true,
    delay: 0.08,
    label: 'XT60 load lead (LOAD OUT → LED bar)',
    subs: ['iface'],
  });
  // adapter mains cable (decor)
  tube(
    [V3(230, 15, -102), V3(262, 6, -104), V3(300, -18, -130), V3(420, -18, -220), V3(900, -18, -320)],
    2.4,
    M.blackMatte,
    setup,
    60,
  ).userData.decor = true;
  ext.mains = setup.children[setup.children.length - 1];
  // stage floor for exploded view
  const sf = new THREE.Mesh(
    new THREE.PlaneGeometry(4000, 4000),
    new THREE.MeshStandardMaterial({ color: 0x101317, roughness: 0.92 }),
  );
  sf.rotation.x = -Math.PI / 2;
  sf.position.y = -0.2;
  sf.receiveShadow = true;
  mainScene.add(sf);
  ext.stage = sf;
  const grid = new THREE.GridHelper(4000, 100, 0x2a3138, 0x1b2026);
  grid.position.y = 0;
  grid.material.transparent = true;
  grid.material.opacity = 0.45;
  mainScene.add(grid);
  ext.grid = grid;
}

/* ---------- explode / looks ---------- */
const asm = {
  explode: 0,
  explodeTarget: 0,
  ghost: false,
  iso: null,
  wiresOn: true,
  wireFade: 1,
  lidOpen: 0,
  lidTarget: 0,
  turn: 0,
  turnTarget: 0,
  cableFade: 1,
};
function partLook(part, look) {
  part.obj.traverse((m) => {
    if (!m.isMesh && !m.isLineSegments) return;
    if (m.userData.orig === undefined) {
      m.userData.orig = m.material;
      m.userData.cs = m.castShadow;
    }
    if (look === 'normal') {
      m.material = m.userData.orig;
      m.castShadow = m.userData.cs;
    } else {
      m.material = m.isLineSegments ? m.userData.orig : look === 'ghost' ? M.ghost : M.ghostGlass;
      m.castShadow = false;
    }
  });
  part.look = look;
}
function refreshLooks() {
  for (const p of parts) {
    let look = 'normal';
    if (asm.iso && !p.subs.includes(asm.iso)) look = 'ghost';
    else if (asm.ghost && p.shell) look = 'glass';
    if (asm.iso && p.shell && p.subs.includes(asm.iso) && asm.iso === 'ui')
      look = asm.ghost ? 'glass' : 'normal';
    if (p.look !== look) partLook(p, look);
  }
  wires.visible = asm.wireFade > 0.02 && !asm.iso;
}
function updateAssembly(dt) {
  const sp = REDUCED ? 10 : 0.9;
  asm.explode += clamp(asm.explodeTarget - asm.explode, -dt * sp, dt * sp);
  asm.lidOpen += clamp(asm.lidTarget - asm.lidOpen, -dt * 1.2, dt * 1.2);
  asm.turn += clamp(asm.turnTarget - asm.turn, -dt * 0.8, dt * 0.8);
  const wTarget = asm.wiresOn && asm.explode < 0.02 ? 1 : 0;
  asm.wireFade += clamp(wTarget - asm.wireFade, -dt * 3, dt * 3);
  const cTarget = asm.turn < 0.02 ? 1 : 0;
  asm.cableFade += clamp(cTarget - asm.cableFade, -dt * 3, dt * 3);
  const e = asm.explode;
  for (const p of parts) {
    const span = 0.55;
    const f = ease(clamp((e - p.delay) / span, 0, 1));
    p.obj.position.copy(p.home).addScaledVector(p.off, f);
  }
  // lid opening (lift, slide back, tilt)
  if (R.lidPart && asm.lidOpen > 0) {
    const k = ease(asm.lidOpen);
    R.lidPart.obj.position.y += 40 * k;
    R.lidPart.obj.position.z -= 175 * k;
    R.lidPart.obj.rotation.x = -32 * DEG * k;
  } else if (R.lidPart) R.lidPart.obj.rotation.x = 0;
  encl.rotation.y = ease(asm.turn) * Math.PI;
  // wires & cables fade
  wires.visible = asm.wireFade > 0.02 && !asm.iso;
  for (const m of wireMats) {
    const t = asm.wireFade < 0.99;
    if (m.transparent !== t) {
      m.transparent = t;
      m.needsUpdate = true;
    }
    m.opacity = asm.wireFade;
  }
  extCables.visible = asm.cableFade > 0.05;
}

export {
  setup,
  ENC_POS,
  encl,
  parts,
  R,
  PCB0,
  P,
  addPart,
  holeRect,
  wallGeo,
  PANEL,
  frontEngraving,
  buildEnclosureShell,
  buildPCBBare,
  wires,
  WM,
  wireMats,
  WIRES,
  wire,
  buildAssembly,
  ext,
  extCables,
  buildSetup,
  asm,
  partLook,
  refreshLooks,
  updateAssembly,
};
