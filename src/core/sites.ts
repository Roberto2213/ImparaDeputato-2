/** Indirizzo del sito e quello di prima, che GitHub rimanda al nuovo. */
export const SITE = 'https://imparadeputati.it';
export const OLD_SITE = 'https://roberto2213.github.io/ImparaDeputato-2';

/**
 * Dove l'app Android cerca le versioni nuove, in ordine. Li conosce entrambi, così il cambio di dominio
 * non la lascia senza aggiornamenti. Nelle prove in locale vale solo quello locale.
 */
export const updateSites = (built: string): string[] =>
  built.startsWith('http://localhost') ? [built] : [...new Set([built, SITE, OLD_SITE])];

/** GitHub può indicare http finché il certificato non è pronto: i collegamenti nascono già https. */
export const secure = (site: string): string =>
  site.replace(/\/$/, '').replace(/^http:\/\/(?!localhost)/, 'https://');
