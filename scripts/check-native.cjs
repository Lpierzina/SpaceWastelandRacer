// electron-builder beforePack hook: stops a desktop build that would ship without the native part of the Steam
// library for its platform. npm installs that part (koffi's @koromix/koffi-<os>-<arch>) only for the machine it runs
// on, so a Windows build made on Linux would start fine and then never reach Steam. Build each platform on its own
// OS: the GitHub Actions workflow (.github/workflows/desktop.yml) does exactly that.
const fs = require('node:fs');
const path = require('node:path');

const ARCHS = ['ia32', 'x64', 'armv7l', 'arm64', 'universal']; // electron-builder's Arch enum, in order

exports.default = async function checkNative(context) {
  const platform = context.electronPlatformName, arch = ARCHS[context.arch] ?? String(context.arch);
  const pkg = `@koromix/koffi-${platform}-${arch === 'armv7l' ? 'arm' : arch}`;
  const dir = path.join(context.packager.projectDir, 'node_modules', pkg);
  if (!fs.existsSync(dir)) {
    const os = { win32: 'Windows', linux: 'Linux', darwin: 'macOS' }[platform] ?? platform;
    throw new Error(`${pkg} isn't installed, so this ${os} build couldn't talk to Steam. ` +
      `Build it on ${os} (npm ci there, then npm run dist:${platform === 'win32' ? 'win' : platform}), or use the Desktop builds workflow on GitHub.`);
  }
};
