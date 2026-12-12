import { describe, expect, it } from 'vitest';
import { TiltSteer, axis, gravityInScreen, poseFromGravity } from '../src/core/tilt';

const pose = (b: number, g: number, a: number) => poseFromGravity(gravityInScreen(b, g, a));

describe('tilt math', () => {
  it('flat on a table is pitch 0, upright portrait is pitch 90, no roll', () => {
    expect(pose(0, 0, 0).pitch).toBeCloseTo(0);
    expect(pose(90, 0, 0).pitch).toBeCloseTo(90);
    expect(pose(90, 0, 0).roll).toBeCloseTo(0);
  });

  it('portrait: rotating the phone clockwise steers right', () => {
    // upright portrait rotated clockwise: the right edge goes down → gamma > 0 in this pose
    const p = pose(60, 20, 0);
    expect(p.roll).toBeGreaterThan(5);
    expect(pose(60, -20, 0).roll).toBeLessThan(-5);
  });

  it('landscape (turned counter-clockwise): rotating like a wheel steers, independent of how far it leans back', () => {
    // landscape-primary held upright: device x axis points up. Gravity along -x in device frame ⇒ gamma ≈ -90.
    // Wheel turned right ⇒ screen's right edge (the device's bottom) drops, the top edge (now on the left) rises ⇒ beta > 0.
    for (const lean of [-80, -60, -40]) {
      const level = pose(0, lean, 90).roll;
      expect(Math.abs(level)).toBeLessThan(1);
      expect(pose(15, lean, 90).roll).toBeGreaterThan(5);
      expect(pose(-15, lean, 90).roll).toBeLessThan(-5);
    }
  });

  it('landscape the other way round (270) mirrors correctly', () => {
    // device turned clockwise: screen right = device top, so dropping the top edge (beta < 0) steers right
    expect(pose(-15, 60, 270).roll).toBeGreaterThan(5);
    expect(pose(15, 60, 270).roll).toBeLessThan(-5);
  });

  it('axis has a dead zone and saturates', () => {
    expect(axis(1, 2.5, 26)).toBe(0);
    expect(axis(40, 2.5, 26)).toBe(1);
    expect(axis(-40, 2.5, 26)).toBe(-1);
    expect(axis(10, 2.5, 26)).toBeGreaterThan(0);
  });
});

describe('TiltSteer', () => {
  it('calibrates neutral and outputs steering relative to it', () => {
    const t = new TiltSteer();
    t.calibrate();
    for (let i = 0; i < 10; i++) t.onOrientation(50, 0); // portrait-ish hold, leaning back
    expect(Math.abs(t.sx)).toBe(0);
    expect(Math.abs(t.sy)).toBe(0);
    for (let i = 0; i < 20; i++) t.onOrientation(50, 35);
    expect(t.sx).toBeGreaterThan(0.5);
    // pull the top edge toward the player (more upright) → climb; push it away (flatter) → dive
    for (let i = 0; i < 20; i++) t.onOrientation(80, 0);
    expect(t.sy).toBeGreaterThan(0.5);
    for (let i = 0; i < 20; i++) t.onOrientation(25, 0);
    expect(t.sy).toBeLessThan(-0.5);
  });
});
