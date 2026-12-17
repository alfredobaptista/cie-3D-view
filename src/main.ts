import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';
import { ModelRepository } from './app/core/data/model.repository';
import { IndexedDbModelRepository } from './app/core/data/indexeddb-model.repository';
// import { HttpModelRepository } from './app/core/data/http-model.repository';

bootstrapApplication(AppComponent, {
  providers: [
    provideRouter(routes),
    // Ao ligar o back-end: useClass: HttpModelRepository
    { provide: ModelRepository, useClass: IndexedDbModelRepository },
  ],
}).catch(console.error);
