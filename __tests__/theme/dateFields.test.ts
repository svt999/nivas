import fs from 'fs';
import path from 'path';

/** US4: every date input uses the shared DateField (calendar icon, DD MMM YYYY). */
function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return e.name.endsWith('.tsx') ? [p] : [];
  });
}

describe('date inputs', () => {
  it('never use a plain text field for a date', () => {
    const root = path.resolve(__dirname, '../..');
    const hits: string[] = [];
    for (const file of ['app', 'src'].flatMap((r) => files(path.join(root, r)))) {
      const src = fs.readFileSync(file, 'utf8');
      // Each <FormField ... /> or <TextInput ... /> element, possibly over several lines.
      for (const m of src.matchAll(/<(FormField|TextInput)\b[^>]*>/g)) {
        if (/name="[^"]*([Dd]ate|On)"|label="[^"]*\b[Dd]ate\b/.test(m[0])) {
          hits.push(`${path.relative(root, file)}: ${m[1]}`);
        }
      }
    }
    expect(hits).toEqual([]);
  });
});
