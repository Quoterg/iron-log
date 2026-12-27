import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const json = (f: string) => JSON.parse(readFileSync(f, 'utf8'));

test('the Android build says the same version as the app', () => {
  const twa = json('android/twa-manifest.json');
  const { version } = json('package.json');
  expect(twa.appVersion).toBe(version); // the field Bubblewrap reads
  expect(twa.appVersionName).toBe(version);
});
