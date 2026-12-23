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

// Fonts live in public/fonts/ (gitignored, supplied locally). They are
// optional at build time: the app falls back to system fonts for preview
// and text export warns if a font file cannot be loaded. Warn, never fail
// the build/dev server over a missing optional font.
const fontTtfPath = path.join(rootDir, 'public', 'fonts', 'font.ttf');
if (!fs.existsSync(fontTtfPath)) {
  console.warn('Warning: missing public/fonts/font.ttf (optional; system font fallback will be used).');
}

const licensePath = path.join(rootDir, 'public', 'fonts', 'LICENSE.txt');
if (!fs.existsSync(licensePath)) {
  console.warn('Warning: missing public/fonts/LICENSE.txt');
} else {
  console.log(`Using license from public/fonts/LICENSE.txt.`);
}

const expectedFontFiles = [
  'roboto-regular.ttf',
  'imperial-script-regular.ttf',
  'tiro-bangla-regular.ttf',
];

for (const fontFile of expectedFontFiles) {
  const fontPath = path.join(rootDir, 'public', 'fonts', fontFile);
  if (!fs.existsSync(fontPath)) {
    console.warn(`Warning: missing public/fonts/${fontFile}`);
  }
}