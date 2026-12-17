export interface StoredFile { name: string; type: string; size: number; blob: Blob; }

export interface PartMeta { key: string; name: string; description: string; marker?: [number, number, number]; } // marker: ponto do círculo, em coordenadas do modelo

export interface ModelProject {
  id: string;
  title: string;
  description: string;
  author: string;
  ownerId: string;
  category: string;
  createdAt: string; // ISO 8601
  tris: number;
  thumbnail?: string; // data URL (JPEG)
  parts: PartMeta[]; // nome e descrição de cada peça (chave estável: ficheiro::índice)
  statNote: string;
  files: StoredFile[]; // OBJ + MTL + textura, STL, GLB…
}
export type ModelSummary = Omit<ModelProject, 'files'>;
export const CATEGORIES = ['Engenharia Mecânica', 'Anatomia', 'Protótipos CIE-UAN', 'Património', 'Civicop'];
