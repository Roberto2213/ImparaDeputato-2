/** Condivisione: il menu del telefono dove c'è, altrimenti gli appunti. */
export async function shareText(text: string): Promise<'condiviso' | 'copiato' | 'niente'> {
  if (__APP__) return (await import('./native.ts')).shareText(text).then(() => 'condiviso' as const);
  try {
    if ('share' in navigator) await navigator.share({ text });
    else {
      await (navigator as Navigator).clipboard.writeText(text);
      return 'copiato';
    }
    return 'condiviso';
  } catch {
    return 'niente'; // chiuso senza scegliere, o copia non permessa
  }
}
