import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { photoFile } from '../../src/core/photos.ts';
import type { Dataset } from '../../src/core/types.ts';

it('quasi tutti i deputati in carica hanno la copia della foto', () => {
  const { deputies } = JSON.parse(readFileSync('public/dati/deputati.json', 'utf8')) as Dataset;
  const active = deputies.filter((d) => d.active);
  const missing = active.filter((d) => !existsSync(`public/${photoFile(d.id)}`));
  // Chi è appena entrato può non averla ancora: nel frattempo vale quella della Camera.
  expect(missing.length).toBeLessThan(active.length * .05);
});
