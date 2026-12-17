import { Injectable, NgZone, computed, signal } from '@angular/core';

export interface User { id: string; name: string; email: string; picture?: string; provider: 'google' | 'local'; }

/** Obter em console.cloud.google.com → Credenciais → ID de cliente OAuth (Web). */
export const GOOGLE_CLIENT_ID = 'COLOCAR_CLIENT_ID.apps.googleusercontent.com';
const KEY = 'civicop.user';
const USERS = 'civicop.users';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const google: any;

/**
 * Fachada de autenticação. Hoje: Google Identity Services + sessão local (front-end).
 * Quando o back-end existir, só este ficheiro muda: enviar o ID token a /auth/google e guardar a sessão do servidor.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly _user = signal<User | null>(this.restore());
  readonly user = this._user.asReadonly();
  readonly isLoggedIn = computed(() => this._user() !== null);

  constructor(private zone: NgZone) {}

  async renderGoogleButton(host: HTMLElement, onDone: () => void): Promise<void> {
    await this.loadGsi();
    google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: (r: { credential: string }) => this.zone.run(() => { this.fromGoogle(r.credential); onDone(); }),
    });
    google.accounts.id.renderButton(host, { theme: 'filled_black', size: 'large', shape: 'pill', width: 320, locale: 'pt-PT' });
  }

  /**
   * TEMPORÁRIO (sem back-end): contas guardadas no navegador, palavra-passe com PBKDF2 + sal.
   * Em produção: POST /auth/register e POST /auth/login; a palavra-passe nunca fica no cliente.
   */
  async register(name: string, email: string, password: string): Promise<void> {
    const key = email.trim().toLowerCase();
    const users = this.users();
    if (users[key]) throw new Error('Já existe uma conta com este e-mail.');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const id = crypto.randomUUID();
    users[key] = { id, name: name.trim(), salt: this.hex(salt), hash: await this.hash(password, salt) };
    localStorage.setItem(USERS, JSON.stringify(users));
    this.set({ id, name: name.trim(), email: key, provider: 'local' });
  }

  async login(email: string, password: string): Promise<void> {
    const key = email.trim().toLowerCase();
    const u = this.users()[key];
    const ok = u && u.hash === (await this.hash(password, this.unhex(u.salt)));
    if (!u || !ok) throw new Error('E-mail ou palavra-passe incorretos.');
    this.set({ id: u.id, name: u.name, email: key, provider: 'local' });
  }

  private users(): Record<string, { id: string; name: string; salt: string; hash: string }> {
    try { return JSON.parse(localStorage.getItem(USERS) ?? '{}'); } catch { return {}; }
  }
  private hex(b: Uint8Array): string { return Array.from(b, x => x.toString(16).padStart(2, '0')).join(''); }
  private unhex(h: string): Uint8Array<ArrayBuffer> { return Uint8Array.from(h.match(/../g) ?? [], x => parseInt(x, 16)); }
  private async hash(pw: string, salt: Uint8Array<ArrayBuffer>): Promise<string> {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
    return this.hex(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, k, 256)));
  }

  logout(): void {
    this._user.set(null);
    localStorage.removeItem(KEY);
    if (typeof google !== 'undefined') google.accounts.id.disableAutoSelect();
  }

  private fromGoogle(jwt: string): void {
    const b64 = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const p = JSON.parse(new TextDecoder().decode(bytes));
    this.set({ id: p.sub, name: p.name, email: p.email, picture: p.picture, provider: 'google' });
  }

  private set(u: User): void { this._user.set(u); localStorage.setItem(KEY, JSON.stringify(u)); }

  private restore(): User | null {
    try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; }
  }

  private loadGsi(): Promise<void> {
    if (typeof google !== 'undefined') return Promise.resolve();
    return new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = () => ok(); s.onerror = () => fail(new Error('Não foi possível carregar o Google Sign-In'));
      document.head.appendChild(s);
    });
  }
}
