/** Archivio dei deputati e indici per consultarlo. */
import { computed, signal } from '@preact/signals';
import type { ChangeEntry, Dataset, Deputy, Group, Organ, SeatMap, Verification } from '../../core/types.ts';
import { LEGISLATURE } from '../../core/types.ts';
import { families, familyOf, groupColor, longName } from '../../core/groups.ts';
import { organLabel } from '../../core/organs.ts';
import { officialPhoto, photoFile } from '../../core/photos.ts';
import { compact, fold, fullName } from '../../core/text.ts';
import { href } from './router.ts';

export const dataset = signal<Dataset | null>(null);
export const seatMap = signal<SeatMap | null>(null);
export const loadError = signal(false);

const getJson = async <T>(file: string): Promise<T> => {
  const response = await fetch(href(`/dati/${file}`));
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  return (await response.json()) as T;
};

export async function loadData(): Promise<void> {
  loadError.value = false;
  try {
    const [data, map] = await Promise.all([getJson<Dataset>('deputati.json'), getJson<SeatMap>('emiciclo.json')]);
    dataset.value = data;
    seatMap.value = map;
  } catch {
    if (!dataset.value) loadError.value = true;
  }
}

export const loadChanges = () => getJson<ChangeEntry[]>('novita.json');
export const loadVerification = () => getJson<Verification>('verifica.json');

export interface DeputyView extends Deputy {
  region: string;
  fullName: string;
  groupName: string;
  color: string;
  family: string;
  photoUrl: string;
  /** Se la prima manca, come per chi è appena entrato. */
  photoFallback: string;
  /** Testo senza accenti in cui cerca la casella unica. */
  haystack: string;
}

/** Le copie ridotte stanno nel sito; l'app Android le prende da lì, così i suoi aggiornamenti restano leggeri. */
const PHOTO_ROOT = __APP__ ? `${__SITE__}/` : new URL(import.meta.env.BASE_URL, location.origin).href;
export const officialPage = (id: string): string => `https://www.camera.it/deputati/elenco/${LEGISLATURE}-${id}`;

const UNKNOWN: Group = { id: '', code: '', name: 'Gruppo non indicato', color: '#87929a', mixed: false };

export const groupsById = computed(() => new Map(dataset.value?.groups.map((g) => [g.id, g])));
export const organsById = computed(() => new Map(dataset.value?.organs.map((o) => [o.id, { ...o, label: organLabel(o.name) }])));

export const deputies = computed<DeputyView[]>(() => dataset.value?.deputies.map((d) => {
  const group = groupsById.value.get(d.group) ?? UNKNOWN;
  const name = fullName(d);
  const groupName = longName(group);
  const organs = d.organs.map((m) => `${organsById.value.get(m.o)?.label ?? ''} ${m.r ?? ''}`);
  return {
    ...d, fullName: name, groupName, color: groupColor(group), family: familyOf(group),
    region: regionOf(d.constituency), photoUrl: d.photo || PHOTO_ROOT + photoFile(d.id), photoFallback: officialPhoto(d.id),
    haystack: ` ${fold([name, `${d.name} ${d.surname}`, compact(d.surname), groupName, group.code, d.constituency, d.groupRole ?? '', ...organs, d.seat ? `seggio ${d.seat}` : ''].join(' '))}`,
  };
}) ?? []);

export const activeDeputies = computed(() => deputies.value.filter((d) => d.active));
export const deputiesById = computed(() => new Map(deputies.value.map((d) => [d.id, d])));
export const deputiesBySeat = computed(() => new Map(activeDeputies.value.filter((d) => d.seat !== null).map((d) => [d.seat!, d])));
export const familyList = computed(() => (dataset.value ? families(dataset.value) : []));
export const organList = computed<(Organ & { label: string })[]>(() => [...organsById.value.values()]);

/** "Abruzzo - U03" → "Abruzzo, collegio uninominale 3". */
export const constituencyLabel = (raw: string): string => raw
  .replace(/ - ([UP])0*(\d+)$/, (_, kind: string, n: string) => `, collegio ${kind === 'U' ? 'uninominale' : 'plurinominale'} ${n}`)
  .replace("D'Aosta", "d'Aosta").replace('Africa Asia Oceania Antartide', 'Africa, Asia, Oceania e Antartide')
  .replace(/^America (.+)$/, (_, part: string) => `America ${part.toLowerCase()}`);

/** Regione dal nome della circoscrizione: "Lazio 1 - P01" → "Lazio"; chi è eletto fuori dall'Italia sta in "Estero". */
export function regionOf(constituency: string): string {
  const name = constituency.split(' - ')[0]!.replace(/ \d+$/, '').replace("D'Aosta", "d'Aosta").trim();
  return /^(Europa|America|Africa)/.test(name) ? ABROAD : name;
}
const ABROAD = 'Estero';
export const regionList = computed(() =>
  [...new Set(activeDeputies.value.map((d) => d.region).filter(Boolean))].sort((a, b) => Number(a === ABROAD) - Number(b === ABROAD) || a.localeCompare(b, 'it')));

export interface Filter {
  text?: string;
  group?: string;
  organ?: string;
  region?: string;
  ended?: boolean;
}

/** Ogni parola cercata deve comparire all'inizio di una parola del deputato: "bos iv" trova Boschi, IV-CR. */
export function filterDeputies(list: DeputyView[], { text = '', group = '', organ = '', region = '', ended = false }: Filter): DeputyView[] {
  const words = fold(text).split(/[^a-z0-9+]+/).filter(Boolean).map((w) => new RegExp(`[^a-z0-9]${w.replaceAll('+', '\\+')}`));
  return list.filter((d) =>
    (ended || d.active) &&
    (!group || d.family === group) &&
    (!region || d.region === region) &&
    (!organ || d.organs.some((m) => m.o === organ)) &&
    words.every((w) => w.test(d.haystack)));
}

/** I due posti più vicini, per ricordare chi siede accanto a chi. */
export function neighbours(d: Deputy, count = 2): DeputyView[] {
  const seats = seatMap.value?.seats ?? [];
  const own = seats.find((s) => s[0] === d.seat);
  if (!own) return [];
  return seats
    .filter((s) => s[0] !== d.seat && deputiesBySeat.value.has(s[0]))
    .map((s) => ({ seat: s[0], far: Math.hypot(s[1] - own[1], s[2] - own[2]) }))
    .sort((a, b) => a.far - b.far)
    .slice(0, count)
    .map(({ seat }) => deputiesBySeat.value.get(seat)!);
}

/** Quanto è facile averlo già sentito nominare: guida la Camera o un gruppo, presiede una commissione, ha un incarico. */
export function prominence(d: Deputy): number {
  const roles = d.organs.filter((m) => m.r);
  const leads = (m: { r?: string }) => m.r === 'Presidente';
  const top = roles.some((m) => organsById.value.get(m.o)?.kind === 'presidenza' && leads(m));
  if (top || /^Presidente/.test(d.groupRole ?? '')) return 3;
  return roles.some(leads) ? 2 : roles.length || d.groupRole ? 1 : 0;
}

const dateFormat = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
export const formatDate = (iso: string): string => dateFormat.format(new Date(iso.length === 10 ? `${iso}T12:00:00` : iso));
