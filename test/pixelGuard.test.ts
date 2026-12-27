import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GUARD, guardBloom } from '../src/render/pixelGuard';
import { lens, lensDim, lensFade, LENS } from '../src/render/lens';

const FILES = Object.entries(import.meta.glob('../src/render/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>);
/** the calls of a function in a source: [its first argument, its line] */
function calls(src: string, fn: string) {
  const out: [string, string][] = [];
  for (const m of src.matchAll(new RegExp(`(?<![\\w.])${fn}\\(`, 'g'))) {
    let i = m.index + m[0].length, depth = 0; const from = i;
    for (; i < src.length; i++) { const c = src[i]; if (c === '(') depth++; else if (c === ')') { if (!depth) break; depth--; } else if (c === ',' && !depth) break; }
    out.push([src.slice(from, i).trim(), src.slice(src.lastIndexOf('\n', from) + 1, src.indexOf('\n', from)).trim()]);
  }
  return out;
}

describe('no broken pixels (a colour that is not a number blacks out half the screen through the glow)', () => {
  it('the glow leaves out pixels that are not numbers', () => {
    const b = guardBloom(new UnrealBloomPass(new THREE.Vector2(64, 64), 1, 0.5, 0.7)) as unknown as { materialHighPassFilter: THREE.ShaderMaterial };
    expect(b.materialHighPassFilter.fragmentShader).toContain(GUARD);
  });

  it('a surface with no direction faces the camera', () => {
    const s = THREE.ShaderChunk.normal_fragment_begin; // (changed when pixelGuard loads)
    expect(s.match(/vec3 normal = dot\( safeN, safeN \) > 1e-30/g)).toHaveLength(2);
    expect(s).not.toMatch(/vec3 normal = normalize/);
    expect(THREE.ShaderLib.standard.fragmentShader).toContain('#include <normal_fragment_begin>'); // (still put together when a material is compiled)
  });

  it('every power in a shader is of a number that cannot be below zero', () => {
    let seen = 0;
    for (const [f, src] of FILES) {
      // names a shader sets to something never below zero, every time it sets them
      const safe = (name: string) => {
        const set = [...src.matchAll(new RegExp(`(?<![\\w.])${name} = ([^;]+?)[;,]`, 'g'))].map(m => m[1]);
        return set.length > 0 && set.every(v => /^(max\(0\.0|clamp\([^;]*|abs\(|sqrt\(max\(0\.0)/.test(v));
      };
      for (const [arg, line] of calls(src, 'pow')) {
        seen++;
        const inner = arg.match(/^1\.0 - (\w+)$/); // 1 - x, for an x kept to 0..1
        const unit = (name: string) => { const set = [...src.matchAll(new RegExp(`(?<![\\w.])${name} = (.{0,40})`, 'g'))].map(m => m[1]); return set.length > 0 && set.every(v => /^(clamp\(.*0\.0, 1\.0\)|sqrt\(max\(0\.0, 1\.0 - )/.test(v)); };
        const ok = /^(max\(0\.0,|clamp\(|abs\()/.test(arg) || (/^\w+$/.test(arg) && safe(arg)) || (inner && unit(inner[1]));
        expect(ok, `${f}: pow(${arg}, ...) can be a power of a number below zero: wrap it in max(0.0, ...)\n  ${line}`).toBeTruthy();
      }
    }
    expect(seen).toBeGreaterThan(30); // (the search still finds them)
  });

  it('nothing takes the direction of a vector that can be zero in a varying', () => {
    // a normal can be zero (merged or stretched geometry), and normalize(0) is not a number
    for (const [f, src] of FILES) if (!f.endsWith('pixelGuard.ts')) for (const [arg, line] of calls(src, 'normalize'))
      expect(/^v\w*(N|Nrm|Normal|CWN)$/.test(arg), `${f}: ${line}`).toBe(false);
  });
});

describe('what passes right by the camera', () => {
  const compiled = (m: THREE.Material) => { const sh = { uniforms: {} as Record<string, unknown>, vertexShader: '', fragmentShader: 'void main() {\n#include <opaque_fragment>\n}' };
    m.onBeforeCompile(sh as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer); return sh; };
  it('glows thin out and rings dim, by one switch', () => {
    const a = compiled(lensFade(new THREE.SpriteMaterial())), b = compiled(lensDim(new THREE.MeshBasicMaterial()));
    for (const s of [a, b]) { expect(s.uniforms.uLens).toBe(lens); expect(s.fragmentShader).toContain('gl_FragCoord.w'); }
    expect(a.fragmentShader).toContain('gl_FragColor.a *='); expect(b.fragmentShader).toContain('gl_FragColor.rgb *=');
    expect(lensDim(new THREE.MeshBasicMaterial()).customProgramCacheKey()).not.toBe(lensFade(new THREE.MeshBasicMaterial()).customProgramCacheKey());
  });
  it('a ring by the camera stays under the glow, and your own engines, 24 behind which it sits, are whole', () => {
    expect(LENS.cap).toBeLessThan(0.72); expect(LENS.dim[0]).toBeGreaterThan(24); expect(LENS.fade[1]).toBeLessThan(24);
  });
});
