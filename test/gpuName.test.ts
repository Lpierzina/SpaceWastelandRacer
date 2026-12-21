import { describe, expect, it } from 'vitest';
import { gpuName } from '../src/render/gpuName';

describe('gpuName (the chip shown under F3)', () => {
  it('shortens Chromium on Windows (Direct3D 11 through ANGLE)', () => {
    expect(gpuName('ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Laptop GPU (0x000028E0) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('NVIDIA GeForce RTX 4060 Laptop GPU');
    expect(gpuName('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x0000A7A0) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('Intel(R) Iris(R) Xe Graphics');
    expect(gpuName('ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001681) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('AMD Radeon(TM) Graphics');
  });

  it('shortens Chromium on Linux and the Steam Deck (OpenGL through ANGLE)', () => {
    expect(gpuName('ANGLE (Intel, Mesa Intel(R) UHD Graphics 620 (KBL GT2), OpenGL 4.6)')).toBe('Mesa Intel(R) UHD Graphics 620 (KBL GT2)');
    expect(gpuName('ANGLE (AMD, AMD Custom GPU 0405 (radeonsi, vangogh, LLVM 15.0.7, DRM 3.54, 6.1.52-valve9-1-neptune-61), OpenGL 4.6)')).toBe('AMD Custom GPU 0405');
  });

  it('leaves other names alone, cuts long ones, and copes with nothing', () => {
    expect(gpuName('NVIDIA GeForce RTX 3060/PCIe/SSE2')).toBe('NVIDIA GeForce RTX 3060/PCIe/SSE2');
    expect(gpuName('x'.repeat(60))).toHaveLength(48);
    expect(gpuName('')).toBe('unknown');
    expect(gpuName('WebKit WebGL')).toBe('WebKit WebGL');
    expect(gpuName('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)')).toBe('Vulkan 1.3.0 (SwiftShader Device (Subzero))');
  });
});
