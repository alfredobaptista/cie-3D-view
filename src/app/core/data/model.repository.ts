import { ModelProject, ModelSummary } from './project.model';

/**
 * Contrato único de acesso ao acervo. Os componentes dependem APENAS desta classe;
 * trocar IndexedDB por API REST é mudar uma linha em main.ts.
 */
export abstract class ModelRepository {
  abstract list(): Promise<ModelSummary[]>;
  abstract get(id: string): Promise<ModelProject | null>;
  abstract save(project: ModelProject): Promise<void>;
  abstract remove(id: string): Promise<void>;
}
