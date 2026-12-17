import { AfterViewInit, Component, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from './core/auth/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="page">
      <div class="brand">
        <img src="assets/cie-logo.jpeg" alt="CIE-UAN" />
        <h2>Acervo 3D da Universidade Agostinho Neto</h2>
        <p>Visualize, publique e partilhe modelos de engenharia e digitalizações.</p>
      </div>
    <section class="box">
      <h1>{{ register ? 'Criar conta' : 'Iniciar sessão' }}</h1>
      <div #google class="g"></div>
      <div class="or"><span>ou</span></div>
      @if (register) { <input type="text" placeholder="Nome completo" autocomplete="name" (input)="f.name = val($event)" /> }
      <input type="email" placeholder="E-mail" autocomplete="email" (input)="f.email = val($event)" />
      <input type="password" placeholder="Palavra-passe" [attr.autocomplete]="register ? 'new-password' : 'current-password'" (input)="f.pw = val($event)" (keydown.enter)="submit()" />
      @if (register) { <input type="password" placeholder="Repetir palavra-passe" autocomplete="new-password" (input)="f.pw2 = val($event)" (keydown.enter)="submit()" /> }
      @if (msg()) { <small class="err">{{ msg() }}</small> }
      <button class="btn primary" [disabled]="busy()" (click)="submit()">{{ register ? 'Criar conta' : 'Entrar' }}</button>
      @if (register) { <small>Já tem conta? <a routerLink="/entrar" [queryParams]="qp">Iniciar sessão</a></small> }
      @else { <small>Ainda não tem conta? <a routerLink="/criar-conta" [queryParams]="qp">Criar conta</a></small> }
    </section>
    </div>`,
  styles: [`
    .page { height: 100%; overflow-y: auto; display: grid; grid-template-columns: 1fr minmax(380px, 460px); }
    .brand { display: grid; place-content: center; justify-items: start; gap: 14px; padding: 48px; max-width: 520px; margin-left: auto;
      background: radial-gradient(circle at 20% 30%, #0b3a78 0%, transparent 60%); }
    .brand img { width: 200px; border-radius: 12px; } .brand h2 { font-size: 28px; line-height: 1.2; } .brand p { color: var(--text-2); }
    .box { align-self: center; justify-self: center; width: min(400px, 92%); padding: 8px 0; display: grid; gap: 12px; }
    h1 { font-size: 24px; margin-bottom: 4px; } .g { min-height: 44px; display: flex; justify-content: center; }
    input { width: 100%; background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius); padding: 10px 12px; color: var(--text); outline: none; }
    input:focus { border-color: var(--accent); } .btn { width: 100%; padding: 11px; } small { color: var(--text-2); text-align: center; } .err { color: #ff8a8a; } a { color: var(--accent); }
    .or { text-align: center; color: var(--text-2); border-top: 1px solid var(--border); line-height: 0; margin: 4px 0; } .or span { background: var(--bg); padding: 0 10px; }
    @media (max-width: 860px) { .page { grid-template-columns: 1fr; } .brand { display: none; } }`],
})
export class LoginComponent implements AfterViewInit {
  @ViewChild('google', { static: true }) g!: ElementRef<HTMLElement>;
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  register = !!this.route.snapshot.data['register'];
  qp = { returnUrl: this.route.snapshot.queryParamMap.get('returnUrl') };
  f = { name: '', email: '', pw: '', pw2: '' };
  val = (e: Event) => (e.target as HTMLInputElement).value;
  msg = signal('');
  busy = signal(false);

  ngAfterViewInit(): void {
    this.auth.renderGoogleButton(this.g.nativeElement, () => this.done()).catch(() => this.msg.set('Google Sign-In indisponível (verifique o ID de cliente e a ligação).'));
  }

  async submit(): Promise<void> {
    const { name, email, pw, pw2 } = this.f;
    this.msg.set('');
    if (!/^\S+@\S+\.\S+$/.test(email)) return this.msg.set('Indique um e-mail válido.');
    if (this.register && name.trim().length < 2) return this.msg.set('Indique o seu nome.');
    if (pw.length < 8) return this.msg.set('A palavra-passe deve ter pelo menos 8 caracteres.');
    if (this.register && pw !== pw2) return this.msg.set('As palavras-passe não coincidem.');
    this.busy.set(true);
    try {
      if (this.register) await this.auth.register(name, email, pw); else await this.auth.login(email, pw);
      this.done();
    } catch (e) { this.msg.set(e instanceof Error ? e.message : 'Falha na autenticação.'); }
    finally { this.busy.set(false); }
  }
  private done(): void { void this.router.navigateByUrl(this.route.snapshot.queryParamMap.get('returnUrl') ?? '/'); }
}
