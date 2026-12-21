import { href } from './router.ts';
import { settings } from './store.ts';

const FILES = { inizio: 'inizio.mp3', giusto: 'corretto.mp3', sbagliato: 'sbagliato.mp3' };
const cache = new Map<string, HTMLAudioElement>();

export function play(sound: keyof typeof FILES): void {
  if (!settings.value.sounds) return;
  let audio = cache.get(sound);
  if (!audio) cache.set(sound, (audio = new Audio(href(`/audio/${FILES[sound]}`))));
  audio.currentTime = 0;
  // Il browser può vietare l'audio: il gioco prosegue in silenzio.
  audio.play().catch(() => {});
}

export function preloadSounds(): void {
  if (settings.value.sounds) for (const file of Object.values(FILES)) void fetch(href(`/audio/${file}`)).catch(() => {});
}
