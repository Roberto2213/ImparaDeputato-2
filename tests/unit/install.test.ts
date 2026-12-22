import { expect, it } from 'vitest';
import { manualWay } from '../../src/app/state/install-way.ts';

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';

it.each([
  ['Safari su iPhone', `${IPHONE} Version/18.5 Mobile/15E148 Safari/604.1`, 5, false, 'iphone'],
  ['Chrome su iPhone', `${IPHONE} CriOS/143.0 Mobile/15E148 Safari/604.1`, 5, false, 'iphone'],
  ['iPad che si presenta come Mac', `${MAC} Version/18.5 Safari/605.1.15`, 5, false, 'iphone'],
  ['Safari su Mac', `${MAC} Version/26.0 Safari/605.1.15`, 0, false, 'mac'],
  ['Safari vecchio su Mac', `${MAC} Version/16.6 Safari/605.1.15`, 0, false, 'nessuno'],
  ['Chrome su Mac', `${MAC} Chrome/143.0 Safari/537.36`, 0, true, 'chromium'],
  ['Firefox su Android', 'Mozilla/5.0 (Android 15; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0', 5, false, 'firefox-android'],
  ['Firefox su computer', 'Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0', 0, false, 'nessuno'],
])('istruzioni giuste: %s', (_, agent, touchPoints, canPrompt, way) => {
  expect(manualWay({ agent, touchPoints, canPrompt })).toBe(way);
});
