import { Component, inject } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from './core/auth/auth.service';
import { SeoService } from './core/seo/seo.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header>
      <a class="logo" routerLink="/" aria-label="CIE-Civicop 3D, página inicial"><img src="assets/cie-logo.jpeg" alt="CIE-UAN" /><b>Civicop <span>3D</span></b></a>
      <nav aria-label="Principal">
        <a routerLink="/" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: true }">Descobrir</a>
        <a routerLink="/biblioteca" routerLinkActive="on">Minha biblioteca</a>
        <a routerLink="/publicar" routerLinkActive="on">Publicar</a>
      </nav>
      <input class="search" type="search" placeholder="Pesquisar modelos..." aria-label="Pesquisar" enterkeyhint="search" (keydown.enter)="search($any($event.target).value)" (search)="search($any($event.target).value)" />
      @if (auth.user(); as u) {
        <div class="user">
          @if (u.picture) { <img class="av" [src]="u.picture" [alt]="u.name" referrerpolicy="no-referrer" /> } @else { <span class="av">{{ u.name[0] }}</span> }
          <button class="chip" (click)="auth.logout()">Sair</button>
        </div>
      } @else { <a class="chip" routerLink="/criar-conta">Criar conta</a><a class="btn primary" routerLink="/entrar">Entrar</a> }
    </header>
    <main><router-outlet /></main>`,
  styles: [`
    :host { display: flex; flex-direction: column; height: 100vh; height: 100dvh; }
    header { flex: none; min-height: 56px; display: flex; align-items: center; flex-wrap: wrap; gap: 8px 24px; padding: 6px max(24px, env(safe-area-inset-right)) 6px max(24px, env(safe-area-inset-left)); background: var(--bg); border-bottom: 1px solid var(--border); z-index: 20; }
    .logo { display: flex; align-items: center; gap: 10px; font-size: 16px; } .logo img { height: 40px; border-radius: 6px; } .logo span { color: var(--accent); }
    nav { display: flex; gap: 20px; } nav a { color: var(--text-2); font-weight: 500; padding: 14px 0; border-bottom: 2px solid transparent; white-space: nowrap; }
    nav a:hover, nav a.on { color: var(--text); } nav a.on { border-color: var(--accent); }
    .search { margin-left: auto; width: min(420px, 36vw); background: var(--surface-2); border: 1px solid var(--border); border-radius: 999px; padding: 8px 16px; color: var(--text); outline: none; }
    .search:focus { border-color: var(--accent); } .user { display: flex; align-items: center; gap: 10px; }
    .av { width: 32px; height: 32px; border-radius: 50%; background: var(--accent); display: grid; place-items: center; font-weight: 700; object-fit: cover; }
    main { flex: 1; min-height: 0; overflow-y: auto; }
    @media (max-width: 720px) {
      header { padding: 8px 12px; gap: 6px 12px; }
      nav { order: 3; width: 100%; overflow-x: auto; gap: 20px; scrollbar-width: none; } nav a { padding: 8px 0; }
      .search { order: 4; width: 100%; margin: 0; }
      .user, header > .chip { margin-left: auto; }
    }`],
})
export class AppComponent {
  auth = inject(AuthService);
  private router = inject(Router);
  private seo = inject(SeoService);

  constructor() {
    // Aplica o SEO definido em `data.seo` da rota activa (páginas dinâmicas sobrepõem depois).
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => {
      let r = this.router.routerState.snapshot.root;
      while (r.firstChild) r = r.firstChild;
      if (r.data['seo']) this.seo.set(r.data['seo']);
    });
  }

  /** Enter (ou limpar com o X) navega para a página inicial com ?q=termo. */
  search(q: string): void { void this.router.navigate(['/'], { queryParams: { q: q.trim() || null } }); }
}
