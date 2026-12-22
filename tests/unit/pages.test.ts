import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fullTitle, pageHead, PAGES, sitemap } from '../../src/core/pages.ts';
import type { PageInfo, PagePath } from '../../src/core/pages.ts';

const paths = Object.keys(PAGES) as PagePath[];

describe('testata delle pagine', () => {
  it('ha titoli tutti diversi e descrizioni della lunghezza mostrata dai motori di ricerca', () => {
    const pages = Object.values<PageInfo>(PAGES);
    expect(new Set(pages.map(fullTitle)).size).toBe(pages.length);
    for (const { description } of pages) if (description) expect(description.length).toBeLessThanOrEqual(170);
  });

  it('indica un indirizzo proprio, oppure chiede di non comparire nelle ricerche', () => {
    expect(pageHead('/deputati')).toContain('<link rel="canonical" href="https://imparadeputati.it/deputati">');
    for (const path of ['/404', '/amministrazione', '/progressi'] as const) {
      expect(pageHead(path)).toContain('noindex');
      expect(sitemap()).not.toContain(path);
    }
  });

  it('mostra la stessa anteprima ovunque, con le misure vere del file', () => {
    const png = readFileSync('public/anteprima.png');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    // Oltre i 300 KB WhatsApp può non mostrarla.
    expect(png.length).toBeLessThan(300_000);
    for (const path of paths) expect(pageHead(path)).toContain('content="https://imparadeputati.it/anteprima.png"');
  });
});
