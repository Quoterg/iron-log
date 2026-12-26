import { describe, expect, it } from 'vitest';
import { SNAP_BOOT } from '../csp';

// The module itself needs a browser (e2e/instant.spec.ts); what it stores and the boot script must agree.
import { readFileSync } from 'node:fs';
const src = readFileSync('src/lib/snapshot.ts', 'utf8');

describe('start snapshot (M79)', () => {
  it('uses the key and the style attribute the boot script reads', () => {
    expect(SNAP_BOOT).toContain(/SNAP_KEY = '([^']+)'/.exec(src)![1]);
    expect(src).toContain('data-s="');
    expect(SNAP_BOOT).toContain('data-s');
  });
  it('index.html carries the same script', () => {
    expect(readFileSync('index.html', 'utf8')).toContain(SNAP_BOOT);
  });
});
