/** Solo nell'app Android: promemoria di ripasso, vibrazione e scorciatoie sull'icona. */
import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Haptics, NotificationType } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { effect } from '@preact/signals';
import { modeInfo } from '../../quiz/modes.ts';
import type { Skill } from '../../quiz/modes.ts';
import { dueIds, dueCalendar, reminderPlan, widgetIds } from '../../quiz/reminder.ts';
import type { Reminder } from '../../quiz/reminder.ts';
import { setupProblem } from '../../quiz/session.ts';
import { activeDeputies, deputiesById, seatMap } from './data.ts';
import { appUrl, nativeFeatures } from './offline.ts';
import { navigate } from './router.ts';
import { progress, quizSetup, settings, today } from './store.ts';
import { finished, pool, session, startReview, startTraining } from './training.ts';

const CHANNEL = 'ripasso';
const STORE = 'https://play.google.com/store/apps/details?id=io.github.roberto2213.imparadeputato';

/** Componente scritto per quest'app (DevicePlugin.java); manca negli APK prima dell'1.4. */
const Device = registerPlugin<{
  info(): Promise<{ fromStore: boolean; canPin: boolean }>;
  pinWidget(options: { name: Widget }): Promise<void>;
}>('Dispositivo');
export type Widget = 'chi-e' | 'ripasso';
type Action = 'ripassa' | 'allenati' | 'cerca';

export function startDevice(): void {
  // Un APK precedente può ricevere questo codice come aggiornamento: non ha i componenti, e si fa senza.
  const reminder = Capacitor.isPluginAvailable('LocalNotifications');
  nativeFeatures.value = { reminder, vibration: Capacitor.isPluginAvailable('Haptics'), widget: false };
  if (Capacitor.isPluginAvailable('Dispositivo')) {
    void Device.info().then(({ fromStore, canPin }) => {
      nativeFeatures.value = { ...nativeFeatures.value, widget: canPin };
      if (fromStore) appUrl.value = STORE;
    });
  }
  void App.addListener('appUrlOpen', ({ url }) => {
    const action = /^imparadeputato:\/\/apri\/(ripassa|allenati|cerca)$/.exec(url)?.[1] as Action | undefined;
    if (action) whenReady(() => run(action));
    const deputy = /^imparadeputato:\/\/apri\/deputato\/(\d+)$/.exec(url)?.[1];
    if (deputy) whenReady(() => navigate(`/deputati?scheda=${deputy}`));
  });
  effect(writeWidgets);
  if (!reminder) return;
  void LocalNotifications.addListener('localNotificationActionPerformed', () => whenReady(() => run('ripassa')));
  effect(() => {
    if (!activeDeputies.value.length) return;
    const { reminder: on, reminderTime } = settings.value;
    const ids = activeDeputies.value.map((d) => d.id);
    queue(on ? reminderPlan(progress.value, ids, reminderTime, new Date()) : []);
  });
}

/** I widget leggono da qui: le foto fra cui pescare e quanti ripassi ci sono giorno per giorno. */
function writeWidgets(): void {
  if (!activeDeputies.value.length) return;
  const active = activeDeputies.value.map((d) => d.id);
  const ids = widgetIds(progress.value, active, today());
  const list = ids.map((id) => {
    const d = deputiesById.value.get(id)!;
    return { id, name: d.fullName, group: d.groupName, seat: d.seat, photo: d.photoUrl };
  });
  save('widget.json', list);
  save('ripasso.json', dueCalendar(progress.value, active, today()));
}

const save = (path: string, content: unknown): void =>
  void Filesystem.writeFile({ path, data: JSON.stringify(content), directory: Directory.Data, encoding: Encoding.UTF8 })
    .catch(() => { /* il widget tiene i dati di prima */ });

/** Android mostra la sua richiesta di conferma. */
export const addWidget = (name: Widget): Promise<void> => Device.pinWidget({ name });

function whenReady(task: () => void): void {
  let done = false;
  const stop = effect(() => {
    if (done || !activeDeputies.value.length || !seatMap.value) return;
    done = true;
    queueMicrotask(() => {
      stop();
      task();
    });
  });
}

function run(action: Action): void {
  if (action === 'cerca') {
    navigate('/deputati');
    setTimeout(() => document.getElementById('cerca')?.focus(), 100);
    return;
  }
  // Una partita a metà non si butta via.
  if (session.value && !finished.value) return navigate('/allenamento');
  if (action === 'allenati') return setupProblem(pool.value, quizSetup.value.mode) ? navigate('/') : startTraining();
  const ids = activeDeputies.value.map((d) => d.id);
  const current = modeInfo(quizSetup.value.mode).skill;
  const other: Skill = current === 'volto' ? 'seggio' : 'volto';
  for (const skill of [current, other]) {
    const due = dueIds(progress.value, ids, skill, today());
    if (!due.length) continue;
    if (skill !== current) quizSetup.value = { ...quizSetup.value, mode: skill === 'volto' ? 'classica' : 'chi-siede' };
    return startReview(due.slice(0, quizSetup.value.rounds));
  }
  navigate('/');
}

let last: Promise<void> = Promise.resolve();
/** Le riprogrammazioni vanno una dopo l'altra: conta l'ultima. */
const queue = (plan: Reminder[]): void => {
  last = last.then(() => schedule(plan)).catch(() => { /* senza permesso o senza servizio: niente promemoria */ });
};

async function schedule(plan: Reminder[]): Promise<void> {
  const { notifications } = await LocalNotifications.getPending();
  if (notifications.length) await LocalNotifications.cancel({ notifications });
  if (!plan.length || (await LocalNotifications.checkPermissions()).display !== 'granted') return;
  await LocalNotifications.createChannel({ id: CHANNEL, name: 'Promemoria di ripasso', importance: 3 });
  await LocalNotifications.schedule({
    notifications: plan.map(({ at, count }, i) => ({
      id: i + 1,
      title: 'È ora di ripassare',
      body: count === 1 ? 'Hai 1 deputato da ripassare.' : `Hai ${count} deputati da ripassare.`,
      channelId: CHANNEL,
      // Qualche minuto di tolleranza non conta: così non serve il permesso per gli allarmi esatti.
      isExactNotification: false,
      schedule: { at, allowWhileIdle: true },
    })),
  });
}

export async function askReminderPermission(): Promise<boolean> {
  return (await LocalNotifications.requestPermissions()).display === 'granted';
}

export function vibrate(correct: boolean): void {
  if (nativeFeatures.value.vibration) void Haptics.notification({ type: correct ? NotificationType.Success : NotificationType.Error }).catch(() => {});
}
