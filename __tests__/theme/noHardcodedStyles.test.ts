import fs from 'fs';
import path from 'path';

/** FR-013: screens and components take colours, spacing and font sizes only from the theme. */
const ROOTS = ['app', 'src/features', 'src/components'];
const RULES: [string, RegExp][] = [
  ['hex colour', /['"]#[0-9A-Fa-f]{3,8}['"]/],
  ['rgb colour', /\brgba?\(/],
  ['numeric fontSize', /fontSize:\s*\d/],
  ['numeric borderRadius', /borderRadius:\s*\d/],
  ['numeric spacing', /\b(padding|margin|gap)\w*:\s*[1-9]\d*\b/],
];

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.tsx?$/.test(e.name) ? [p] : [];
  });
}

describe('no hard-coded styles outside src/theme', () => {
  const root = path.resolve(__dirname, '../..');
  const all = ROOTS.flatMap((r) => files(path.join(root, r)));

  it('finds files to scan', () => {
    expect(all.length).toBeGreaterThan(30);
  });

  it('has no hard-coded colours, font sizes, radii or spacing', () => {
    const hits: string[] = [];
    for (const file of all) {
      fs.readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (line.trim().startsWith('//') || line.trim().startsWith('*')) return;
          for (const [name, re] of RULES) {
            if (re.test(line)) hits.push(`${path.relative(root, file)}:${i + 1} ${name}`);
          }
        });
    }
    expect(hits).toEqual([]);
  });
});
