import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aimFrom, aimToNdc, OneEuro, pointingAxis, rotate, type Q, type V3 } from '../../src/input/aim.ts';
import { gradeOf, killPoints, multiplierFor, tierFor, type RunStats } from '../../src/game/score.ts';
import { SCORING } from '../../src/config.ts';

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const axisQ = (ax: V3, rad: number): Q => [ax[0] * Math.sin(rad / 2), ax[1] * Math.sin(rad / 2), ax[2] * Math.sin(rad / 2), Math.cos(rad / 2)];
const deg = (d: number) => (d * Math.PI) / 180;

test('rotate turns x into y about z by 90 degrees', () => {
  const v = rotate(axisQ([0, 0, 1], deg(90)), [1, 0, 0]);
  near(v[0], 0); near(v[1], 1); near(v[2], 0);
});

test('upright grip: turning right about y is positive yaw', () => {
  // Turning to the right about world up (y) is a negative rotation about +y.
  const a = aimFrom(axisQ([0, 1, 0], -deg(20)), [0, 1, 0]);
  near(a.yaw, deg(20)); near(a.pitch, 0); near(a.roll, 0);
});

test('upright grip: tipping the top back is positive pitch', () => {
  const a = aimFrom(axisQ([1, 0, 0], deg(15)), [0, 1, 0]);
  near(a.pitch, deg(15)); near(a.yaw, 0);
});

test('upright grip: twisting clockwise is positive roll (lean right)', () => {
  const a = aimFrom(axisQ([0, 0, 1], -deg(30)), [0, 1, 0]);
  near(a.roll, deg(30)); near(a.yaw, 0);
});

test('flat grip (screen up): yaw about world up still reads as yaw', () => {
  // World up is the screen normal (+z) when the phone lies flat. Turning right = negative rotation about +z.
  const up: V3 = [0, 0, 1];
  const fwd = pointingAxis(up);
  near(fwd[1], 1); // the top edge points away
  const a = aimFrom(axisQ(up, -deg(25)), up);
  near(a.yaw, deg(25)); near(a.pitch, 0, 1e-6);
});

test('tilted grip gives the same yaw as upright', () => {
  const t = deg(40); // screen tipped back 40 degrees
  const up: V3 = [0, Math.cos(t), Math.sin(t)];
  const a = aimFrom(axisQ(up, -deg(18)), up);
  near(a.yaw, deg(18), 1e-6);
});

test('no up vector falls back to upright', () => {
  const a = aimFrom(axisQ([0, 1, 0], -deg(10)));
  near(a.yaw, deg(10));
});

test('aimToNdc: the half range reaches the screen edge', () => {
  const [x, y] = aimToNdc(deg(24), 0, 16 / 9, 1, 24);
  near(x, 1); near(y, 0);
  const [x2] = aimToNdc(deg(12), 0, 16 / 9, 2, 24);
  near(x2, 1);
});

test('OneEuro settles on a constant input', () => {
  const f = new OneEuro(1, 0.01);
  let v = 0;
  for (let i = 0; i < 300; i++) v = f.filter(1, 1 / 60);
  near(v, 1, 1e-3);
});

test('combo tiers climb', () => {
  assert.equal(multiplierFor(0), 1);
  assert.equal(multiplierFor(4), 1.5);
  assert.equal(multiplierFor(100), 5);
  assert.equal(tierFor(16).label, 'OVERDRIVE');
});

test('kill points include headshot and combo', () => {
  assert.equal(killPoints(100, false, 0), 100);
  assert.equal(killPoints(100, true, 0), 100 * SCORING.headshotMult);
  assert.equal(killPoints(100, true, 9), 400);
});

test('grades', () => {
  const base: RunStats = { score: 10000, shots: 100, hits: 90, kills: 50, headshots: 10, maxCombo: 30, damageTaken: 0, maxHp: 6, par: 10000 };
  assert.equal(gradeOf(base), 'S');
  assert.equal(gradeOf({ ...base, score: 2000, hits: 40, damageTaken: 5 }), 'D');
  assert.equal(gradeOf(base, false), 'D');
});
