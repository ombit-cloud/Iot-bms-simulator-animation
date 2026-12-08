import * as THREE from 'three';
import { INFO, SUBS } from '../data/components.js';
import { $, $$, V3, clamp } from '../core/utils.js';
import { clearTerms, labById, labOverview, selectLab, showTerms, startDemo, stopDemo } from './lab.js';
import { MODE, layoutCallouts, setGhost, setMode } from './modes.js';
import { camera, controls, labScene, outline, renderer } from '../core/scene.js';
import { R, asm, ext, parts, setup } from '../assembly/assembly.js';
import { flyTo, stopFly } from './camera.js';
import { M } from '../core/materials.js';

/* ============================== INFO PANEL ============================== */
let infoCtx = null;
function esc(s) {
  return String(s);
}
function openInfo(id, ctx = {}) {
  const d = INFO[id];
  if (!d) return;
  infoCtx = { id, ...ctx };
  $('#info').hidden = false;
  $('#iEyebrow').textContent = SUBS[d.sub] + ' · qty ' + d.qty;
  $('#iName').textContent = d.name;
  const inLab = ctx.from === 'lab';
  $('#iDemo').hidden = !inLab;
  $('#iTerm').hidden = !inLab;
  $('#iWhere').hidden = !inLab;
  $('#iLab').hidden = inLab || !labById[id];
  const conn = (d.conn || [])
    .filter((c) => INFO[c])
    .map((c) => `<button class="chip" data-go="${c}">${INFO[c].name.replace(/ \(.*\)$/, '')}</button>`)
    .join('');
  const why =
    !inLab && d.why && d.why !== '—' ? `<div class="why"><b>Why it sits here</b>${d.why}</div>` : '';
  const partLbl = ctx.part?.label
    ? `<p style="margin-top:10px;color:var(--muted);font-size:12.5px">Selected: <span style="color:var(--fg)">${ctx.part.label}</span></p>`
    : '';
  const sec = (h, b) => (b && b !== '—' ? `<h3>${h}</h3><p>${b}</p>` : '');
  $('#iBody').innerHTML = `${partLbl}${why}
    <dl>${d.specs.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
    ${sec('What it is', d.what)}${sec('Purpose in our project', d.purpose)}${sec('How it works', d.how)}
    <div class="demo-cap" id="demoCap"></div>
    ${d.input !== '—' ? `<h3>Input → output</h3><div class="io"><div><span>In</span>${d.input}</div><i>→</i><div><span>Out</span>${d.output}</div></div>` : ''}
    ${conn ? `<h3>Connects to</h3><div class="conn">${conn}</div>` : ''}
    ${sec('Real-life analogy', d.analogy)}${sec('What happens if it fails?', d.fail)}${sec('Location in the final project', d.where)}
    <div class="viva"><b>Viva explanation · about 20–30 s</b><p>“${d.viva}”</p></div>`;
  $('#iBody').scrollTop = 0;
  $$('#iBody [data-go]').forEach(
    (b) =>
      (b.onclick = () => {
        const g = b.dataset.go;
        if (MODE === 'lab') selectLab(g);
        else selectPartsByInfo(g, true);
      }),
  );
  $('#iDemo').textContent = '▶ Animate working principle';
  layoutCallouts();
}
function closeInfo() {
  $('#info').hidden = true;
  stopDemo();
  clearTerms();
  infoCtx = null;
  if (MODE !== 'lab') outline.selectedObjects = [];
  layoutCallouts();
}
$('#iClose').onclick = () => {
  if (MODE === 'lab') labOverview();
  else closeInfo();
};
$('#iDemo').onclick = () => startDemo();
$('#iTerm').onclick = () => showTerms();
$('#iWhere').onclick = () => {
  const id = infoCtx?.id;
  if (!id) return;
  setMode('explode', { noCam: true });
  asm.explodeTarget = 0;
  setGhost(true);
  selectPartsByInfo(id, true);
};
$('#iLab').onclick = () => {
  const id = infoCtx?.id;
  if (!id) return;
  setMode('lab', { noCam: true });
  selectLab(id);
  setTimeout(startDemo, 300);
};

/* ============================== ASSEMBLY PICKING ============================== */
function partsByInfo(id) {
  return parts.filter((p) => p.info === id);
}
function boxOf(objs) {
  const b = new THREE.Box3();
  objs.forEach((o) => b.expandByObject(o));
  return b;
}
function focusBox(b, minD = 140) {
  const c = b.getCenter(V3()),
    s = b.getSize(V3()).length();
  const dir = camera.position.clone().sub(controls.target).normalize();
  if (dir.y < 0.35) {
    dir.y = 0.5;
    dir.normalize();
  }
  flyTo(c.clone().addScaledVector(dir, clamp(s * 2.2, minD, 900)), c);
}
function selectPart(part, fly = false) {
  outline.selectedObjects = [part.obj];
  openInfo(part.info, { from: MODE, part });
  if (fly) focusBox(boxOf([part.obj]));
}
function selectPartsByInfo(id, fly) {
  let ps = partsByInfo(id);
  if (!ps.length && id === 'laptop') {
    outline.selectedObjects = [ext.laptop];
    openInfo('laptop', { from: MODE });
    if (fly) focusBox(boxOf([ext.laptop]), 300);
    return;
  }
  if (!ps.length && id === 'base') {
    outline.selectedObjects = [ext.base];
    openInfo('base', { from: MODE });
    if (fly) focusBox(boxOf([ext.base]), 300);
    return;
  }
  if (!ps.length && id === 'balchannel')
    ps = parts.filter(
      (p) => ['bleed', 'n2n7000'].includes(p.info) || (p.info === 'pc817' && p.subs.includes('balance')),
    );
  if (!ps.length && id === 'shunt') ps = partsByInfo('ina226');
  if (!ps.length && id === 'usb') ps = partsByInfo('esp32').slice(-1);
  if (!ps.length) {
    openInfo(id, { from: MODE });
    return;
  }
  outline.selectedObjects = ps.map((p) => p.obj);
  openInfo(id, { from: MODE, part: ps.length === 1 ? ps[0] : null });
  if (fly) focusBox(boxOf(ps.map((p) => p.obj)));
}
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function pick(cx, cy) {
  ndc.set((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  if (MODE === 'lab') {
    const hits = ray.intersectObjects(labScene.children, true);
    for (const h of hits) {
      if (!h.object.isMesh) continue;
      const it = h.object.userData.labItem;
      if (it) return { lab: it };
    }
    return null;
  }
  const hits = ray.intersectObjects([setup, ext.laptop], true);
  let lidHit = null;
  for (const h of hits) {
    const o = h.object;
    if (!o.isMesh || !o.visible) continue;
    if (o.material === M.ghost) continue;
    let p = o.userData.part;
    if (!p) {
      if (o.userData.pickInfo) return { info: o.userData.pickInfo };
      let q = o;
      let pi = null;
      while (q && !pi) {
        pi = q.userData?.pickInfo;
        q = q.parent;
      }
      if (pi) return { info: pi };
      continue;
    }
    if (p.obj.visible === false) continue;
    if (p === R.lidPart) {
      lidHit = lidHit || p;
      continue;
    }
    if (asm.ghost && p.shell) {
      lidHit = lidHit || p;
      continue;
    }
    return { part: p };
  }
  return lidHit ? { part: lidHit } : null;
}
let downXY = null;
renderer.domElement.addEventListener('pointerdown', (e) => {
  downXY = [e.clientX, e.clientY];
  stopFly();
});
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!downXY) return;
  const d = Math.hypot(e.clientX - downXY[0], e.clientY - downXY[1]);
  downXY = null;
  if (d > 6) return;
  const r = pick(e.clientX, e.clientY);
  if (!r) return;
  if (r.lab) selectLab(r.lab.id);
  else if (r.part) selectPart(r.part, false);
  else if (r.info) selectPartsByInfo(r.info, false);
});
let hoverT = 0;
renderer.domElement.addEventListener('pointermove', (e) => {
  const now = performance.now();
  if (now - hoverT < 60 || downXY) return;
  hoverT = now;
  const r = pick(e.clientX, e.clientY);
  const tip = $('#tip');
  if (!r) {
    tip.classList.remove('on');
    renderer.domElement.style.cursor = '';
    return;
  }
  const id = r.lab ? r.lab.id : r.part ? r.part.info : r.info;
  const name = r.part?.label || INFO[id]?.name || id;
  tip.innerHTML = `${name}<small>${SUBS[INFO[id]?.sub] || ''}</small>`;
  tip.style.left = e.clientX + 14 + 'px';
  tip.style.top = e.clientY + 14 + 'px';
  tip.classList.add('on');
  renderer.domElement.style.cursor = 'pointer';
});
renderer.domElement.addEventListener('pointerleave', () => $('#tip').classList.remove('on'));

export {
  infoCtx,
  esc,
  openInfo,
  closeInfo,
  partsByInfo,
  boxOf,
  focusBox,
  selectPart,
  selectPartsByInfo,
  ray,
  ndc,
  pick,
  downXY,
  hoverT,
};
