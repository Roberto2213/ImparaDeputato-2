/** Solo nell'app Android: promemoria di ripasso, vibrazione e scorciatoie sull'icona. */
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Haptics, NotificationType } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { effect } from '@preact/signals';
import { modeInfo } from '../../quiz/modes.ts';
import type { Skill } from '../../quiz/modes.ts';
import { dueIds, reminderPlan } from '../../quiz/reminder.ts';
import type { Reminder } from '../../quiz/reminder.ts';
import { setupProblem } from '../../quiz/session.ts';
import { activeDeputies, seatMap } from './data.ts';
import { nativeFeatures } from './offline.ts';
import { navigate } from './router.ts';
import { progress, quizSetup, settings, today } from './store.ts';
import { finished, pool, session, startReview, startTraining } from './training.ts';

const CHANNEL = 'ripasso';
type Action = 'ripassa' | 'allenati' | 'cerca';

export function startDevice(): void {
  // Un APK precedente può ricevere questo codice come aggiornamento: non ha i componenti, e si fa senza.
  const reminder = Capacitor.isPluginAvailable('LocalNotifications');
  nativeFeatures.value = { reminder, vibration: Capacitor.isPluginAvailable('Haptics') };
  void App.addListener('appUrlOpen', ({ url }) => {
    const action = /^imparadeputato:\/\/apri\/(ripassa|allenati|cerca)$/.exec(url)?.[1] as Action | undefined;
    if (action) whenReady(() => run(action));
  });
  if (!reminder) return;
  void LocalNotifications.addListener('localNotificationActionPerformed', () => whenReady(() => run('ripassa')));
  effect(() => {
    if (!activeDeputies.value.length) return;
    const { reminder: on, reminderTime } = settings.value;
    const ids = activeDeputies.value.map((d) => d.id);
    queue(on ? reminderPlan(progress.value, ids, reminderTime, new Date()) : []);
  });
}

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
