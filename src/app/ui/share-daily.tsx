import { useState } from 'preact/hooks';
import { formatDate } from '../state/data.ts';
import { shareText } from '../state/share.ts';
import type { DailyResult } from '../state/store.ts';
import { Icon } from './icon.tsx';

/** Il risultato senza nomi: chi lo riceve può ancora giocare la stessa sfida. */
export const dailyText = ({ day, answers }: DailyResult): string => [
  `ImparaDeputato, sfida del ${formatDate(day)}: ${answers.filter(Boolean).length} su ${answers.length}`,
  answers.map((a) => (a ? '🟩' : '🟥')).join(''),
  __SITE__,
].join('\n');

export function ShareDaily({ result }: { result: DailyResult }) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <button type="button" class="btn btn-outline-primary" onClick={async () => setCopied((await shareText(dailyText(result))) === 'copiato')}>
        <Icon name="condividi" /> Condividi
      </button>
      <span role="status">{copied && 'Copiato'}</span>
    </>
  );
}
