export type Mode = 'carte' | 'classica' | 'volto' | 'gruppo' | 'manuale' | 'chi-siede' | 'seggio' | 'mappa';
/** Abilità allenata: riconoscere la persona, sapere il suo gruppo o dove siede. Ognuna ha il suo ripasso. */
export const SKILLS = ['volto', 'gruppo', 'seggio'] as const;
export type Skill = (typeof SKILLS)[number];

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
  { id: 'carte', name: 'Carte', level: 'Facile', description: 'Vedi la foto, prova a ricordare chi è, poi gira la carta e indica se lo sapevi.', question: 'Ti ricordi chi è?', skill: 'volto', choice: false },
  { id: 'classica', name: 'Classica', level: 'Facile', description: 'Vedi la foto, scegli il nome tra quattro.', question: 'Chi è?', skill: 'volto', choice: true },
  { id: 'volto', name: 'Trova il volto', level: 'Facile', description: 'Leggi il nome, scegli la foto giusta tra quattro.', question: 'Qual è il volto giusto?', skill: 'volto', choice: true },
  { id: 'gruppo', name: 'Di che gruppo è?', level: 'Media', description: 'Vedi foto e nome, scegli il gruppo parlamentare.', question: 'Di che gruppo è?', skill: 'gruppo', choice: false },
  { id: 'manuale', name: 'Manuale', level: 'Media', description: 'Vedi la foto, scrivi il cognome e indica il gruppo.', question: 'Chi è?', skill: 'volto', choice: false },
  { id: 'chi-siede', name: 'Chi siede qui?', level: 'Media', description: 'Un seggio si accende: scegli chi lo occupa, tra i vicini di banco.', question: 'Chi siede nel seggio acceso?', skill: 'seggio', choice: true },
  { id: 'seggio', name: 'Indovina il seggio', level: 'Difficile', description: 'Vedi la foto, scrivi il numero del seggio.', question: 'In quale seggio siede?', skill: 'seggio', choice: false },
  { id: 'mappa', name: 'Clicca il seggio', level: 'Esperta', description: 'Leggi il nome e tocca il suo posto nella mappa. Conta anche la vicinanza.', question: 'Dove siede?', skill: 'seggio', choice: false },
];

export const modeInfo = (mode: Mode): ModeInfo => MODES.find((m) => m.id === mode)!;
/** Modalità più semplice per allenare un'abilità. */
export const MODE_FOR: Record<Skill, Mode> = { volto: 'classica', gruppo: 'gruppo', seggio: 'chi-siede' };
export const SKILL_LABEL: Record<Skill, string> = { volto: 'Volti', gruppo: 'Gruppi', seggio: 'Seggi' };

export const isMode = (value: unknown): value is Mode => MODES.some((m) => m.id === value);
