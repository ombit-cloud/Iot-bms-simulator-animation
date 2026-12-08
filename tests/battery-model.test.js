import { describe, expect, it } from 'vitest';
import {
  CHARGE,
  LIM,
  OCV,
  bleedCurrent,
  ccCvCurrent,
  checkLimit,
  ocv,
  selectBalanceCells,
  socDelta,
  terminalVoltage,
} from '../src/sim/battery-model.js';

describe('ocv()', () => {
  it('hits every table point exactly', () => {
    for (const [soc, v] of OCV) expect(ocv(soc)).toBeCloseTo(v, 10);
  });

  it('is monotonic increasing across the whole SOC range', () => {
    let prev = -Infinity;
    for (let s = 0; s <= 1.0001; s += 0.001) {
      const v = ocv(s);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });

  it('clamps SOC outside 0..1', () => {
    expect(ocv(-0.5)).toBe(2.5);
    expect(ocv(1.7)).toBe(3.6);
  });

  it('shows the flat LiFePO4 plateau (20–90 % SOC within ~110 mV)', () => {
    expect(ocv(0.9) - ocv(0.2)).toBeLessThan(0.12);
  });

  it('gives a 4S pack between 10.0 V (empty) and 14.4 V (full)', () => {
    expect(4 * ocv(0)).toBeCloseTo(10.0, 5);
    expect(4 * ocv(1)).toBeCloseTo(14.4, 5);
  });
});

describe('terminalVoltage()', () => {
  it('sags under discharge and rises under charge', () => {
    const rest = terminalVoltage(0.5, 0);
    expect(terminalVoltage(0.5, -0.4)).toBeLessThan(rest);
    expect(terminalVoltage(0.5, 0.75)).toBeGreaterThan(rest);
  });

  it('adds the injected offset (used to simulate a mismatched cell)', () => {
    expect(terminalVoltage(0.5, 0, 0.05) - terminalVoltage(0.5, 0)).toBeCloseTo(0.05, 10);
  });
});

describe('ccCvCurrent()', () => {
  it('charges at constant current when the pack is low', () => {
    expect(ccCvCurrent(4 * ocv(0.3))).toEqual({ current: CHARGE.cc, stage: 'CC', done: false });
  });

  it('switches to constant voltage near full and tapers the current', () => {
    const r = ccCvCurrent(14.0);
    expect(r.stage).toBe('CV');
    expect(r.current).toBeGreaterThan(0);
    expect(r.current).toBeLessThan(CHARGE.cc);
  });

  it('never exceeds the CC limit and never goes negative', () => {
    for (let v = 10; v <= 15; v += 0.01) {
      const { current } = ccCvCurrent(v);
      expect(current).toBeGreaterThanOrEqual(0);
      expect(current).toBeLessThanOrEqual(CHARGE.cc);
    }
  });

  it('terminates below C/20', () => {
    expect(ccCvCurrent(14.39)).toEqual({ current: 0, stage: 'CV', done: true });
  });
});

describe('socDelta()', () => {
  it('counts coulombs: 1.5 A for one hour moves a 1.5 Ah cell by 100 %', () => {
    expect(socDelta(1.5, 3600, 1.5)).toBeCloseTo(1, 10);
  });

  it('is negative while discharging', () => {
    expect(socDelta(-0.4, 60)).toBeLessThan(0);
  });
});

describe('selectBalanceCells()', () => {
  it('bleeds only the highest cell when one cell is high', () => {
    expect(selectBalanceCells([3.45, 3.45, 3.5, 3.45])).toEqual([2]);
  });

  it('never bleeds more than two channels, highest first', () => {
    expect(selectBalanceCells([3.48, 3.42, 3.5, 3.46])).toEqual([2, 0]);
  });

  it('does nothing below 3.40 V or when the spread is under 5 mV', () => {
    expect(selectBalanceCells([3.3, 3.32, 3.35, 3.31])).toEqual([]);
    expect(selectBalanceCells([3.45, 3.452, 3.454, 3.451])).toEqual([]);
  });

  it('bleeds about 110 mA through 33 Ω from a 3.6 V cell', () => {
    expect(bleedCurrent(3.6)).toBeCloseTo(0.109, 3);
  });
});

describe('checkLimit()', () => {
  const ok = [3.3, 3.3, 3.3, 3.3];

  it('trips over-voltage on the highest cell', () => {
    expect(checkLimit('ov', { cells: ok })).toBeNull();
    expect(checkLimit('ov', { cells: [3.3, 3.7, 3.3, 3.3] })).toMatch(/^Cell 2 = 3\.700 V > 3\.65/);
  });

  it('trips under-voltage on the lowest cell', () => {
    expect(checkLimit('uv', { cells: ok })).toBeNull();
    expect(checkLimit('uv', { cells: [2.4, 3.3, 3.3, 3.3] })).toMatch(/^Cell 1/);
  });

  it('needs over-current to persist for 0.5 s', () => {
    expect(checkLimit('oc', { current: -1.8, overCurrentFor: 0.3 })).toBeNull();
    expect(checkLimit('oc', { current: -1.8, overCurrentFor: 0.6 })).toMatch(/1\.80 A > 1\.5 A/);
  });

  it('trips short circuit above 8 A and reports the INA226 clip', () => {
    expect(checkLimit('sc', { current: -7.9 })).toBeNull();
    expect(checkLimit('sc', { current: -9 })).toMatch(/8\.2 A/);
  });

  it('trips over-temperature above the limit', () => {
    expect(checkLimit('ot', { temp: LIM.ot - 0.1 })).toBeNull();
    expect(checkLimit('ot', { temp: 60 })).toMatch(/60\.0 °C/);
  });

  it('has recovery thresholds inside the trip limits (hysteresis)', () => {
    expect(LIM.ovClear).toBeLessThan(LIM.ov);
    expect(LIM.uvClear).toBeGreaterThan(LIM.uv);
    expect(LIM.otClear).toBeLessThan(LIM.ot);
  });
});
