const PATHS = {
  allenati: 'M12 3a9 9 0 1 0 9 9M12 8a4 4 0 1 0 4 4M12 12l8-8M16 4h4v4',
  deputati: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c.6-3.6 3.2-5.5 6.500-5.500s5.900 1.900 6.500 5.500M16 4.500a3.200 3.200 0 0 1 0 6M18.500 14.900c1.700.8 2.700 2.500 3 5.100',
  emiciclo: 'M3 19a9 9 0 0 1 18 0M7 19a5 5 0 0 1 10 0M12 19v.01',
  progressi: 'M4 20V11M10 20V4M16 20v-7M21 20H3',
  novita: 'M5 5h11v14H7a2 2 0 0 1-2-2V5ZM16 9h3v8a2 2 0 0 1-4 0M8 9h5M8 13h5',
  impostazioni: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5',
  cerca: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13ZM15.500 15.500 21 21',
  chiudi: 'M6 6l12 12M18 6 6 18',
  piu: 'M12 5v14M5 12h14',
  meno: 'M5 12h14',
  intero: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  si: 'M5 12.500 10 17.500 19 7',
  suono: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500H4ZM15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11',
  muto: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500H4ZM16 9.500l5 5M21 9.500l-5 5',
  lucchetto: 'M6 11h12v9H6v-9ZM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  fuori: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  modifica: 'M4 20l1-4L16.500 4.500l3 3L8 19l-4 1Z',
} as const;

export type IconName = keyof typeof PATHS;

export const Icon = ({ name }: { name: IconName }) => (
  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
);
