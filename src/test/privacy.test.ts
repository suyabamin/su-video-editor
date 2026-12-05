import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const FORBIDDEN_PATTERN = /\b(localStorage|sessionStorage|indexedDB|caches)\b|document\.cookie/;

function stripComments(source: string): string {
  // Remove /* ... */ block comments and // ... line comments while preserving newlines.
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith('//'))
    .map((line) => line.replace(/\/\/.*$/, ''))
    .join('\n');
}

function collectSourceFiles(dir: string, excludedDir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (path.resolve(fullPath) === path.resolve(excludedDir)) {
        continue;
      }
      results.push(...collectSourceFiles(fullPath, excludedDir));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('session-only privacy guard', () => {
  it('flags forbidden storage APIs and ignores comments', () => {
    expect(FORBIDDEN_PATTERN.test(stripComments('// localStorage.getItem("x")'))).toBe(false);
    expect(FORBIDDEN_PATTERN.test(stripComments('/* indexedDB.open("db") */'))).toBe(false);
    expect(FORBIDDEN_PATTERN.test(stripComments('const x = localStorage.length;'))).toBe(true);
    expect(FORBIDDEN_PATTERN.test(stripComments('document.cookie = "a=1";'))).toBe(true);
  });

  it('contains no browser storage APIs or cookies in src/', () => {
    const srcRoot = path.resolve(process.cwd(), 'src');
    const testDir = path.resolve(srcRoot, 'test');
    const files = collectSourceFiles(srcRoot, testDir);

    const violations: string[] = [];
    for (const filePath of files) {
      const content = fs.readFileSync(filePath, 'utf8');
      const cleaned = stripComments(content);
      if (FORBIDDEN_PATTERN.test(cleaned)) {
        violations.push(path.relative(process.cwd(), filePath));
      }
    }

    expect(files.length).toBeGreaterThan(0);
    expect(violations).toEqual([]);
  });
});
