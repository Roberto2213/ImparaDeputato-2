export type Mode = 'classica' | 'volto' | 'manuale' | 'chi-siede' | 'seggio' | 'mappa';
/** Abilità allenata: riconoscere la persona o sapere dove siede. Ognuna ha il suo ripasso. */
export type Skill = 'volto' | 'seggio';

export interface ModeInfo {
  id: Mode;
  name: string;
  level: 'Facile' | 'Media' | 'Difficile' | 'Esperta';
  description: string;
  question: string;
  skill: Skill;
  /** Risposta tra quattro opzioni: servono almeno quattro deputati. */
  choice: boolean;
}

export const MODES: ModeInfo[] = [
  { id: 'classica', name: 'Classica', level: 'Facile', description: 'Vedi la foto, scegli il nome tra quattro.', question: 'Chi è?', skill: 'volto', choice: true },
  { id: 'volto', name: 'Trova il volto', level: 'Facile', description: 'Leggi il nome, scegli la foto giusta tra quattro.', question: 'Qual è il volto giusto?', skill: 'volto', choice: true },
  { id: 'manuale', name: 'Manuale', level: 'Media', description: 'Vedi la foto, scrivi il cognome e indica il gruppo.', question: 'Chi è?', skill: 'volto', choice: false },
  { id: 'chi-siede', name: 'Chi siede qui?', level: 'Media', description: 'Un seggio si accende: scegli chi lo occupa, tra i vicini di banco.', question: 'Chi siede nel seggio acceso?', skill: 'seggio', choice: true },
  { id: 'seggio', name: 'Indovina il seggio', level: 'Difficile', description: 'Vedi la foto, scrivi il numero del seggio.', question: 'In quale seggio siede?', skill: 'seggio', choice: false },
  { id: 'mappa', name: 'Clicca il seggio', level: 'Esperta', description: 'Leggi il nome e tocca il suo posto nella mappa. Conta anche la vicinanza.', question: 'Dove siede?', skill: 'seggio', choice: false },
];

export const modeInfo = (mode: Mode): ModeInfo => MODES.find((m) => m.id === mode)!;
export const isMode = (value: unknown): value is Mode => MODES.some((m) => m.id === value);
