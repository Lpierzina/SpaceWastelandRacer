import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { EVA, GROKK, K7, NYLA, TUVAK, VEX, animateCharacter, character, crewLook, restPose, rigOf, type Look } from '../src/render/characters';
import { rng } from '../src/core/rng';

/*
 * The cast (Phase 4): one rig and one animation path for everyone, each in their own manner. These check what the
 * scenes rely on: every character builds with the joints the scenes pose, moves from its rest pose without drifting,
 * plays the same for the same times, looks where it is told, and wears the parts the brief asks for.
 */

// the node runner has no canvas: faces and fabrics paint onto a context that takes every call and does nothing
beforeAll(() => {
  const ctx: object = new Proxy({}, {
    get: (t: Record<string | symbol, unknown>, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 100 }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => ctx),
    set: (t: Record<string | symbol, unknown>, k, v) => { t[k] = v; return true; },
  });
  (globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
});

const CAST: [string, Look][] = [['vex', VEX], ['nyla', NYLA], ['grokk', GROKK], ['tuvak', TUVAK], ['k7', K7], ['eva', EVA()]];
const joints = (g: THREE.Object3D) => { const r = rigOf(g); return [r.hips, r.spine, r.neck, r.head, r.shL, r.shR, r.elL, r.elR, r.hipL, r.hipR, r.knL, r.knR]; };
const pose = (g: THREE.Object3D) => joints(g).flatMap(j => [...j.rotation.toArray().slice(0, 3) as number[], ...j.position.toArray()]);
const run = (g: THREE.Object3D, until: number, talk = 0.8) => { for (let t = 0; t <= until; t += 1 / 30) animateCharacter(g, t, { talk }); };

describe('the cast', () => {
  it('every character builds with the full rig, in the manner the brief gives them', () => {
    const manner: Record<string, string> = { vex: 'easy', nyla: 'poised', grokk: 'heavy', tuvak: 'formal', k7: 'precise', eva: 'easy' };
    for (const [id, look] of CAST) {
      const g = character(look), r = rigOf(g);
      expect(joints(g).every(j => j instanceof THREE.Object3D), id).toBe(true);
      expect(r.manner, id).toBe(manner[id]);
      if (id === 'k7') expect(r.face?.band, id).toBeTruthy(); // a visor band, not lids
      else if (id !== 'eva') expect(r.face?.lids.length, id).toBeGreaterThan(0); // (an EVA suit's face is behind a gold visor)
    }
    // the supporting cast: every people's crews vary, and a Thraskan crew moves like one
    const rand = rng(5);
    for (const people of ['coalition', 'belt', 'thrask'] as const) for (let i = 0; i < 4; i++) {
      const r = rigOf(character(crewLook(people, rand)));
      expect(r.manner).toBe(people === 'thrask' ? 'heavy' : 'easy');
    }
  });

  it('Vex leads with a thumb in his belt and a mechanical hand that articulates; K-7 has two', () => {
    const vex = rigOf(character(VEX)), k7 = rigOf(character(K7));
    expect(vex.lead).toBe(true);
    expect(vex.fingers?.length).toBe(1);
    expect(k7.fingers?.length).toBe(2);
    for (const hand of [...vex.fingers!, ...k7.fingers!]) {
      expect(hand.joints.length).toBe(5); // four fingers and a thumb
      expect(hand.joints.map(f => f.length)).toEqual([3, 3, 3, 3, 2]);
      expect(hand.curl.map(f => f.length)).toEqual([3, 3, 3, 3, 2]);
    }
    expect(k7.channels).toBeTruthy(); // its lit seams, its own material, pulsing as it speaks
  });

  it('a face has eyes that turn and brows that move', () => {
    for (const [id, look] of CAST) {
      const f = rigOf(character(look)).face!;
      if (look.people === 'k7' || look.outfit === 'eva') continue; // a visor, not eyes
      expect(f.eyes?.length, id).toBe(2);
      expect(f.brows?.length, id).toBe(2);
    }
    expect(rigOf(character(GROKK)).face!.ears?.length).toBe(2);
  });

  it('moves from its rest pose without drifting: the same moment twice is the same pose', () => {
    for (const [id, look] of CAST) {
      const g = character(look);
      const rest = pose(g);
      run(g, 4);
      expect(pose(g), id).not.toEqual(rest); // it breathes, sways and gestures
      animateCharacter(g, 4.5, { talk: 0.8 });
      const b = pose(g);
      animateCharacter(g, 4.5, { talk: 0.8 }); animateCharacter(g, 4.5, { talk: 0.8 });
      expect(pose(g), id).toEqual(b);
      for (const v of b) expect(Number.isFinite(v), id).toBe(true);
    }
  });

  it('plays the same for the same times: two copies animated alike stay in step', () => {
    for (const [id, look] of CAST) {
      const a = character(look), b = character(look);
      run(a, 6); run(b, 6);
      expect(pose(a), id).toEqual(pose(b));
    }
  });

  it('a scene can set its own pose first: restPose makes it the one the body moves from', () => {
    const g = character(VEX, { seated: true }), r = rigOf(g);
    r.shR.rotation.x = -1.1; r.elR.rotation.x = 0.7; restPose(g); // hands on the controls
    run(g, 3, 0);
    expect(Math.abs(r.shR.rotation.x + 1.1)).toBeLessThan(0.1);
    expect(Math.abs(r.elR.rotation.x - 0.7)).toBeLessThan(0.1);
  });

  it('looks where it is told: the head turns toward a point to its left', () => {
    const g = character(NYLA); g.updateMatrixWorld(true);
    const r = rigOf(g), left = new THREE.Vector3(-3, 1.6, -1); // the character faces -Z, its left is -X
    for (let t = 0; t < 3; t += 1 / 30) animateCharacter(g, t, { gaze: left });
    expect(r.neck.rotation.y + r.head.rotation.y).toBeGreaterThan(0.3);
  });

  it('the face alone (body 0) leaves the body where the scene put it', () => {
    const g = character(TUVAK), before = pose(g);
    for (let t = 0; t < 2; t += 1 / 30) animateCharacter(g, t, { talk: 1, body: 0 });
    expect(pose(g)).toEqual(before);
  });

  it("Nyla's helmet: carried in her hand, on her head with the face hidden, or left behind", () => {
    const carried = rigOf(character(NYLA)), on = rigOf(character(NYLA, { helmet: 'on' })), off = rigOf(character(NYLA, { helmet: 'off' }));
    expect(carried.helmet).toBeTruthy();
    expect(off.helmet).toBeFalsy();
    expect(on.helmet).toBeFalsy(); // worn, not carried
    // worn: her eyes are hidden under the visor, and the head still shows (the helmet)
    let eyes = 0, shown = 0;
    for (const e of on.face!.eyes!) e.traverse(o => { if ((o as THREE.Mesh).isMesh && o.visible) eyes++; });
    on.head.traverse(o => { if ((o as THREE.Mesh).isMesh && o.visible) shown++; });
    expect(eyes).toBe(0);
    expect(shown).toBeGreaterThan(3);
  });
});
