/**
 * Pure battery-pack model for the 4S LiFePO4 BMS simulation.
 *
 * No three.js and no DOM in here, so it can be unit-tested in Node (see tests/battery-model.test.js).
 * Units: volts, amps, hours, ampere-hours, °C. Positive current = charging.
 */

/** Open-circuit voltage of one IFR18650 LiFePO4 cell vs state of charge (SOC 0..1). */
export const OCV = [
  [0, 2.5],
  [0.05, 3.0],
  [0.1, 3.18],
  [0.2, 3.24],
  [0.3, 3.27],
  [0.4, 3.29],
  [0.5, 3.3],
  [0.6, 3.31],
  [0.7, 3.32],
  [0.8, 3.33],
  [0.9, 3.35],
  [0.95, 3.4],
  [0.99, 3.5],
  [1, 3.6],
];

export const CELLS = 4;
/** Ohmic resistance seen while discharging (Ω per cell). */
export const R0 = 0.06;
/** Effective resistance while charging, incl. polarisation (Ω per cell). */
export const RC = 0.25;
/** Cell capacity in Ah. */
export const CAP = 1.5;
/** Demo LED load current (A) and ESP32 + sensors logic current (A). */
export const I_LOAD = 0.4;
export const I_LOGIC = 0.03;

/** XL4015 charger set-points. */
export const CHARGE = { cv: 14.4, cc: 0.75, termination: 0.075 };

/** Balancing rules: bleed only above 3.40 V, only cells > 5 mV above the lowest, at most 2 at once. */
export const BALANCE = { minCellV: 3.4, minDelta: 0.005, maxChannels: 2, bleedOhms: 33 };

/** Protection limits (per cell for voltages, pack for current) and their recovery thresholds. */
export const LIM = { ov: 3.65, uv: 2.5, oc: 1.5, sc: 8.0, ot: 55, ovClear: 3.55, uvClear: 2.8, otClear: 45 };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Linear interpolation of the OCV table. SOC is clamped to 0..1. */
export function ocv(soc) {
  const s = clamp(soc, 0, 1);
  for (let i = 1; i < OCV.length; i++) {
    if (s <= OCV[i][0]) {
      const [a, va] = OCV[i - 1];
      const [b, vb] = OCV[i];
      return va + ((vb - va) * (s - a)) / (b - a);
    }
  }
  return OCV[OCV.length - 1][1];
}

/** Terminal voltage of one cell: OCV + I·R (charge and discharge use different R) + an injected offset. */
export function terminalVoltage(soc, current, offset = 0) {
  return ocv(soc) + current * (current > 0 ? RC : R0) + offset;
}

/**
 * CC-CV charger behaviour for the whole pack.
 * @param {number} ocvSum Sum of the four cells' open-circuit voltages.
 * @returns {{ current: number, stage: 'CC' | 'CV', done: boolean }}
 */
export function ccCvCurrent(ocvSum) {
  const atFullCurrent = ocvSum + CHARGE.cc * CELLS * RC;
  if (atFullCurrent < CHARGE.cv) return { current: CHARGE.cc, stage: 'CC', done: false };
  const current = clamp((CHARGE.cv - ocvSum) / (CELLS * RC), 0, CHARGE.cc);
  if (current < CHARGE.termination) return { current: 0, stage: 'CV', done: true };
  return { current, stage: 'CV', done: false };
}

/** Change in SOC (fraction) for a current over a time step, i.e. coulomb counting. */
export function socDelta(current, seconds, capacityAh = CAP) {
  return (current * seconds) / 3600 / capacityAh;
}

/** Indices of the cells that should bleed, highest first. */
export function selectBalanceCells(volts, rules = BALANCE) {
  const vmin = Math.min(...volts);
  return volts
    .map((v, i) => i)
    .filter((i) => volts[i] > rules.minCellV && volts[i] - vmin > rules.minDelta)
    .sort((a, b) => volts[b] - volts[a])
    .slice(0, rules.maxChannels);
}

/** Bleed current through one balancing resistor (A). */
export function bleedCurrent(cellV, ohms = BALANCE.bleedOhms) {
  return cellV / ohms;
}

/**
 * Check one protection scenario against the limits.
 * @param {'ov'|'uv'|'oc'|'sc'|'ot'} kind
 * @param {{ cells?: number[], current?: number, overCurrentFor?: number, temp?: number }} r readings
 *   `current` is the pack current (negative = discharge), `overCurrentFor` how long (s) it has exceeded LIM.oc.
 * @returns {string|null} a human-readable trip reason, or null if the pack is inside limits.
 */
export function checkLimit(kind, r) {
  const cells = r.cells || [];
  if (kind === 'ov') {
    const v = Math.max(...cells);
    return v > LIM.ov ? `Cell ${cells.indexOf(v) + 1} = ${v.toFixed(3)} V > ${LIM.ov} V limit` : null;
  }
  if (kind === 'uv') {
    const v = Math.min(...cells);
    return v < LIM.uv ? `Cell ${cells.indexOf(v) + 1} = ${v.toFixed(3)} V < ${LIM.uv} V limit` : null;
  }
  if (kind === 'oc') {
    return (r.overCurrentFor || 0) > 0.5
      ? `Pack current ${(-r.current).toFixed(2)} A > ${LIM.oc} A for 0.5 s`
      : null;
  }
  if (kind === 'sc') {
    return -r.current > LIM.sc
      ? `Pack current ${Math.min(8.2, -r.current).toFixed(1)} A (INA226 clipped) > 8 A short-circuit trip`
      : null;
  }
  if (kind === 'ot') return r.temp > LIM.ot ? `T2 = ${r.temp.toFixed(1)} °C > ${LIM.ot} °C` : null;
  return null;
}
