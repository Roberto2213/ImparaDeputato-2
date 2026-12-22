import { SITE } from './sites.ts';

export interface PageInfo {
  title: string;
  /** Le pagine senza descrizione restano fuori dai motori di ricerca: da sole, a chi arriva da fuori, non dicono nulla. */
  description?: string;
}

const NAME = 'ImparaDeputato';

export const PAGES = {
  '/': { title: 'Impara a riconoscere i deputati', description: 'Allenati a riconoscere i deputati della XIX legislatura: volti, gruppi parlamentari e posti in Aula, con dati ufficiali della Camera. Gratis, senza registrazione.' },
  '/allenamento': { title: 'Allenamento' },
  '/selezione': { title: 'Scegli chi allenare' },
  '/deputati': { title: 'Deputati', description: 'Tutti i deputati della XIX legislatura con foto, gruppo, commissioni, incarichi e posto in Aula. Cerca per nome, gruppo, commissione, regione o seggio.' },
  '/gruppi': { title: 'Gruppi e commissioni', description: 'Chi compone ogni gruppo parlamentare e ogni commissione della Camera dei deputati, con presidenti e incarichi.' },
  '/emiciclo': { title: 'Emiciclo', description: "La mappa interattiva dell'Aula della Camera: tocca un seggio per sapere chi ci siede e accendi i gruppi per vedere dove stanno." },
  '/progressi': { title: 'I tuoi progressi' },
  '/novita': { title: 'Novità e controlli sui dati', description: 'Chi entra, chi cessa, chi cambia gruppo o posto alla Camera, con i controlli fatti sui dati e le fonti ufficiali.' },
  '/impostazioni': { title: 'Impostazioni' },
  '/privacy': { title: 'Privacy', description: 'ImparaDeputato non raccoglie dati: nessuna registrazione, pubblicità o statistica. Progressi e appunti restano sul tuo dispositivo.' },
  '/amministrazione': { title: 'Amministrazione' },
  '/404': { title: 'Pagina non trovata' },
} satisfies Record<string, PageInfo>;

export type PagePath = keyof typeof PAGES;

export const fullTitle = ({ title }: PageInfo): string => `${title} | ${NAME}`;

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

/** Titolo, descrizione e anteprima di una pagina: chi condivide un link o indicizza il sito legge questi, senza eseguire il codice. */
export function pageHead(path: PagePath): string {
  const page: PageInfo = PAGES[path];
  const title = escape(fullTitle(page));
  const url = `${SITE}${path}`;
  const description = escape(page.description ?? PAGES['/'].description);
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}">`,
    page.description ? `<link rel="canonical" href="${url}">` : '<meta name="robots" content="noindex">',
    `<meta property="og:site_name" content="${NAME}">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:locale" content="it_IT">',
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${SITE}/anteprima.png">`,
    '<meta property="og:image:type" content="image/png">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    `<meta property="og:image:alt" content="ImparaDeputato: la mappa dell'Aula con i seggi accesi">`,
    '<meta name="twitter:card" content="summary_large_image">',
  ].join('\n  ');
}

export const sitemap = (): string => [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...Object.entries<PageInfo>(PAGES).filter(([, page]) => page.description).map(([path]) => `  <url><loc>${SITE}${path}</loc></url>`),
  '</urlset>', '',
].join('\n');

export const robots = (): string => `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`;
