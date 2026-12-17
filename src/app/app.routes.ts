import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
import { DiscoverComponent } from './discover.component';
import { LoginComponent } from './login.component';
import { ViewerComponent } from './viewer.component';

const priv = (title: string) => ({ title, description: 'Área reservada do CIE-Civicop 3D.', noindex: true });

export const routes: Routes = [
  { path: '', component: DiscoverComponent, data: { seo: { title: 'Acervo 3D', description: 'Acervo 3D da Universidade Agostinho Neto: visualize modelos de engenharia e digitalizações directamente no navegador.' } } },
  { path: 'biblioteca', component: DiscoverComponent, canActivate: [authGuard], data: { mine: true, seo: priv('Minha biblioteca') } },
  { path: 'modelo/:id', component: ViewerComponent, data: { mode: 'view', seo: { title: 'Modelo 3D', description: 'Visualizador 3D interactivo do acervo do CIE-UAN.' } } },
  { path: 'modelo/:id/editar', component: ViewerComponent, canActivate: [authGuard], data: { mode: 'edit', seo: priv('Editar modelo') } },
  { path: 'publicar', component: ViewerComponent, canActivate: [authGuard], data: { mode: 'edit', seo: priv('Publicar modelo') } },
  { path: 'entrar', component: LoginComponent, data: { seo: priv('Iniciar sessão') } },
  { path: 'criar-conta', component: LoginComponent, data: { register: true, seo: priv('Criar conta') } },
  { path: '**', redirectTo: '' },
];
