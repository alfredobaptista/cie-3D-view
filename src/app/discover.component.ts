import { Component, OnInit, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
import { ModelRepository } from './core/data/model.repository';
import { CATEGORIES, ModelSummary } from './core/data/project.model';

@Component({
  selector: 'app-discover',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="hero">
      <div>
        <small>Acervo digital</small>
        <h1>Acervo 3D da Universidade Agostinho Neto</h1>
        <p>Visualize, isole peças e publique modelos de engenharia e digitalizações directamente no navegador.</p>
        <a class="btn primary" routerLink="/publicar">Publicar modelo</a>
      </div>
    </section>
    <div class="wrap">
      <aside class="filters">
        <h3>Categorias</h3>
        @for (c of cats; track c) { <button class="cat" [class.on]="c === cat()" (click)="cat.set(c)"><span>{{ c }}</span><small>{{ count(c) }}</small></button> }
      </aside>
      <div class="main">
      @if (q()) { <h2 class="h">Resultados para «{{ q() }}»</h2> }
      @if (mine) { <h2 class="h">Minha biblioteca</h2> }
      @if (error()) { <p class="empty">{{ error() }}</p> }
      <div class="topbar">
        <h2 class="h">{{ filtered().length }} modelo(s)</h2>
        <select class="sort" (change)="sort.set($any($event.target).value)">
          <option value="recent">Mais recentes</option><option value="title">Título (A–Z)</option><option value="tris">Mais triângulos</option>
        </select>
      </div>
      <div class="grid">
        @for (m of filtered(); track m.id) {
          <a class="card" [routerLink]="['/modelo', m.id]">
            <div class="thumb" [style.background-image]="m.thumbnail ? 'url(' + m.thumbnail + ')' : null"><span>{{ m.category }}</span></div>
            <div class="meta">
              <b>{{ m.title }}</b>
              <small>{{ m.author }} · {{ m.tris }} triângulos</small>
              @if (m.ownerId === auth.user()?.id) { <button class="chip del" (click)="remove($event, m)">Eliminar</button> }
            </div>
          </a>
        } @empty { @if (!error()) { <p class="empty">Ainda não há modelos nesta categoria. Publique o primeiro em «Publicar».</p> } }
      </div>
      </div>
    </div>`,
  styles: [`
    .hero { height: 300px; display: flex; align-items: flex-end; padding: 40px 48px; background: radial-gradient(circle at 75% 20%, #0b3a78, var(--bg) 65%); }
    .hero div { max-width: 560px; display: grid; gap: 12px; justify-items: start; } .hero small { color: var(--text-2); text-transform: uppercase; letter-spacing: .08em; }
    h1 { font-size: 32px; line-height: 1.15; } .hero p { color: var(--text-2); }
    .h { font-size: 22px; margin-bottom: 16px; }
    .wrap { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 32px; padding: 24px 48px 64px; } .chips { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 24px; }
    .filters { position: sticky; top: 16px; align-self: start; display: grid; gap: 2px; }
    .filters h3 { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: var(--text-2); margin-bottom: 6px; }
    .cat { display: flex; justify-content: space-between; background: none; border: 0; padding: 8px 10px; border-radius: 6px; text-align: left; color: var(--text-2); }
    .cat:hover, .cat.on { background: var(--surface-2); color: var(--text); }
    .topbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; } .topbar .h { margin: 0; }
    .sort { background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius); color: var(--text); padding: 8px 12px; }
    @media (max-width: 900px) { .wrap { grid-template-columns: 1fr; padding: 16px 16px 48px; gap: 16px; } .filters { position: static; display: flex; overflow-x: auto; gap: 8px; scrollbar-width: none; } .filters h3 { display: none; } .cat { flex: none; white-space: nowrap; border: 1px solid var(--border); border-radius: 999px; } .hero { height: auto; min-height: 220px; padding: 24px 16px; } h1 { font-size: 24px; } }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 20px; } .empty { color: var(--text-2); }
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); overflow: hidden; transition: .15s; }
    .card:hover { transform: translateY(-3px); border-color: var(--text-2); }
    .thumb { aspect-ratio: 16/10; position: relative; background: #1d1d24 center/cover; } .thumb span { position: absolute; top: 10px; left: 10px; background: rgba(0,0,0,.65); border-radius: 4px; padding: 2px 8px; font-size: 11px; font-weight: 600; }
    @media (max-width: 900px) { .grid { grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 12px; } .meta { padding: 10px; } }
    .meta { padding: 12px 14px; display: grid; gap: 4px; justify-items: start; } .meta small { color: var(--text-2); } .del { padding: 2px 10px; font-size: 12px; margin-top: 4px; }`],
})
export class DiscoverComponent implements OnInit {
  private repo = inject(ModelRepository);
  private route = inject(ActivatedRoute);
  mine = !!this.route.snapshot.data['mine'];
  q = toSignal(this.route.queryParamMap.pipe(map(p => p.get('q') ?? '')), { initialValue: '' });
  private norm = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  auth = inject(AuthService);
  cats = ['Tudo', ...CATEGORIES];
  cat = signal('Tudo');
  items = signal<ModelSummary[]>([]);
  sort = signal('recent');
  count = (c: string) => this.items().filter(m => c === 'Tudo' || m.category === c).length;
  error = signal('');
  filtered = () => this.items().filter(m => (this.cat() === 'Tudo' || m.category === this.cat()) && (!this.mine || m.ownerId === this.auth.user()?.id) && this.matches(m)).sort((a, b) => this.sort() === 'title' ? a.title.localeCompare(b.title) : this.sort() === 'tris' ? b.tris - a.tris : b.createdAt.localeCompare(a.createdAt));
  private matches(m: ModelSummary): boolean {
    const words = this.norm(this.q()).split(/\s+/).filter(Boolean);
    const hay = this.norm(`${m.title} ${m.description} ${m.author} ${m.category}`);
    return words.every(w => hay.includes(w));
  }

  async ngOnInit(): Promise<void> { await this.load(); }
  private async load(): Promise<void> {
    try { this.items.set(await this.repo.list()); } catch { this.error.set('Não foi possível carregar o acervo.'); }
  }
  async remove(e: Event, m: ModelSummary): Promise<void> {
    e.preventDefault(); e.stopPropagation();
    if (!confirm(`Eliminar "${m.title}"?`)) return;
    try { await this.repo.remove(m.id); await this.load(); } catch { this.error.set('Falha ao eliminar o modelo.'); }
  }
}
