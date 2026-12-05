/**
 * Copies the single-thread ESM FFmpeg core files from @ffmpeg/core@0.12.9
 * (node_modules/@ffmpeg/core/dist/esm/) into public/ffmpeg/ so Vite serves them
 * from the same origin under COEP without checking the 30+ MB WASM binary into git.
 */
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const sourceDir = path.join(rootDir, 'node_modules', '@ffmpeg', 'core', 'dist', 'esm');
const targetDir = path.join(rootDir, 'public', 'ffmpeg');
const files = ['ffmpeg-core.js', 'ffmpeg-core.wasm'];

for (const fileName of files) {
  const srcPath = path.join(sourceDir, fileName);
  if (!fs.existsSync(srcPath)) {
    console.error(`Missing FFmpeg core file: ${srcPath}`);
    console.error('Run "npm install" to restore @ffmpeg/core before copying.');
    process.exit(1);
  }
}

fs.mkdirSync(targetDir, { recursive: true });
for (const fileName of files) {
  const srcPath = path.join(sourceDir, fileName);
  const destPath = path.join(targetDir, fileName);
  fs.copyFileSync(srcPath, destPath);
}

console.log(`Copied ${files.join(', ')} to ${path.relative(rootDir, targetDir)}`);

const fontPath = path.join(rootDir, 'public', 'fonts', 'font.ttf');
if (!fs.existsSync(fontPath)) {
  console.error(
    'Missing public/fonts/font.ttf. Place Roboto-Regular.ttf there and rename it to font.ttf.',
  );
  process.exit(1);
}

const fontLicensePath = path.join(rootDir, 'public', 'fonts', 'LICENSE.txt');
if (!fs.existsSync(fontLicensePath)) {
  console.warn('Warning: public/fonts/LICENSE.txt is missing.');
}
