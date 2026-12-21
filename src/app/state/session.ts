/** Accesso dell'amministratore: vale per la sola scheda del browser aperta. */
import { signal } from '@preact/signals';

export interface AdminUser {
  token: string;
  repo: string;
  branch: string;
  login: string;
}

const KEY = 'amministratore';

const restore = (): AdminUser | null => {
  try {
    const raw = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Partial<AdminUser> | null;
    return raw?.token && raw.repo && raw.branch ? { token: raw.token, repo: raw.repo, branch: raw.branch, login: raw.login ?? '' } : null;
  } catch {
    return null;
  }
};

export const adminUser = signal<AdminUser | null>(restore());

export function setAdminUser(user: AdminUser | null): void {
  adminUser.value = user;
  try {
    if (user) sessionStorage.setItem(KEY, JSON.stringify(user));
    else sessionStorage.removeItem(KEY);
  } catch { /* resta valido finché la pagina è aperta */ }
}
