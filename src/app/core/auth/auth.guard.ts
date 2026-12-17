import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/** Usar em rotas que exigem sessão: { path: 'publicar', canActivate: [authGuard], ... } */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  return auth.isLoggedIn() || inject(Router).createUrlTree(['/entrar'], { queryParams: { returnUrl: state.url } });
};
