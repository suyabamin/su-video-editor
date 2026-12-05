/**
 * Copies the single-thread ESM FFmpeg core files from @ffmpeg/core@0.12.9 into public/ffmpeg/
 * and the open-licensed TTF font + license from dejavu-fonts-ttf into public/fonts/
 * so Vite serves them from the same origin under COEP without checking binaries into git.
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

const fontPackageDir = path.join(rootDir, 'node_modules', 'dejavu-fonts-ttf');
const fontSrc = path.join(fontPackageDir, 'ttf', 'DejaVuSans-Bold.ttf');
const licenseSrc = path.join(fontPackageDir, 'LICENSE');
const fontTargetDir = path.join(rootDir, 'public', 'fonts');

for (const srcPath of [fontSrc, licenseSrc]) {
  if (!fs.existsSync(srcPath)) {
    console.error(`Missing font asset: ${srcPath}`);
    console.error('Run "npm install" to restore dejavu-fonts-ttf before copying.');
    process.exit(1);
  }
}

fs.mkdirSync(fontTargetDir, { recursive: true });
fs.copyFileSync(fontSrc, path.join(fontTargetDir, 'font.ttf'));
fs.copyFileSync(licenseSrc, path.join(fontTargetDir, 'LICENSE'));

console.log(`Copied font.ttf, LICENSE to ${path.relative(rootDir, fontTargetDir)}`);
