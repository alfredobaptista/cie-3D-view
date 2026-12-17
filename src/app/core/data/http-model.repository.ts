import { Injectable } from '@angular/core';
import { API_BASE_URL } from '../config';
import { ModelRepository } from './model.repository';
import { ModelProject, ModelSummary, StoredFile } from './project.model';

/**
 * Implementação para o back-end. Contrato esperado:
 *  GET    /models            → ModelSummary[]
 *  GET    /models/:id        → ModelSummary + files: [{ name, type, size, url }]
 *  PUT    /models/:id        → multipart: "meta" (JSON) + "files" (N ficheiros)
 *  DELETE /models/:id
 * Autenticação: cookie de sessão (credentials: 'include') ou adicionar Authorization em headers().
 */
@Injectable()
export class HttpModelRepository extends ModelRepository {
  private async call(path: string, init: RequestInit = {}): Promise<Response> {
    const res = await fetch(API_BASE_URL + path, { credentials: 'include', ...init });
    if (!res.ok) throw new Error(`API ${res.status}: ${res.statusText}`);
    return res;
  }
  async list(): Promise<ModelSummary[]> { return (await this.call('/models')).json(); }

  async get(id: string): Promise<ModelProject | null> {
    const res = await fetch(`${API_BASE_URL}/models/${id}`, { credentials: 'include' });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`API ${res.status}`);
    const dto: ModelSummary & { files: (Omit<StoredFile, 'blob'> & { url: string })[] } = await res.json();
    const files = await Promise.all(dto.files.map(async f => ({ name: f.name, type: f.type, size: f.size, blob: await (await fetch(f.url, { credentials: 'include' })).blob() })));
    return { ...dto, files };
  }
  async save(p: ModelProject): Promise<void> {
    const { files, ...meta } = p;
    const body = new FormData();
    body.append('meta', JSON.stringify(meta));
    files.forEach(f => body.append('files', f.blob, f.name));
    await this.call(`/models/${p.id}`, { method: 'PUT', body });
  }
  async remove(id: string): Promise<void> { await this.call(`/models/${id}`, { method: 'DELETE' }); }
}
