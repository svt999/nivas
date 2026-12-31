import fs from 'fs';
import path from 'path';

// Feature 017 (FR-026): every message goes through AppMessage or FieldMessage.
const ROOTS = ['src', 'app'];
const ALLOWED = ['src/components/AppMessage.tsx', 'src/components/FieldMessage.tsx'];
const BANNED = /\b(Snackbar|FormError|HelperText)\b/;

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.tsx?$/.test(e.name) ? [p.split(path.sep).join('/')] : [];
  });
}

describe('shared messages', () => {
  const all = ROOTS.flatMap((r) => files(path.join(__dirname, '..', '..', r))).map((f) =>
    path
      .relative(path.join(__dirname, '..', '..'), f)
      .split(path.sep)
      .join('/'),
  );

  it('uses no Snackbar, FormError or HelperText outside the shared message components', () => {
    const offenders = all.filter(
      (f) => !ALLOWED.includes(f) && BANNED.test(fs.readFileSync(f, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });

  it('has removed the old FormError component', () => {
    expect(all).not.toContain('src/components/FormError.tsx');
  });
});
