import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';

export interface LoadedAsset { name: string; object: THREE.Object3D; }
export interface LoadReport { assets: LoadedAsset[]; issues: string[]; }

export const MODEL_EXT = ['stl', 'obj', 'glb', 'gltf', 'ply'];
export const SIDECAR_EXT = ['mtl', 'jpg', 'jpeg', 'png', 'webp'];
export const ACCEPT = [...MODEL_EXT, ...SIDECAR_EXT].map(e => '.' + e).join(',');
export const BONE = 0xe3d5b8;

const ext = (n: string) => n.split('.').pop()?.toLowerCase() ?? '';
const base = (n: string) => n.replace(/\.[^.]+$/, '');
const leaf = (p: string) => p.split(/[\\/]/).pop()!.trim().toLowerCase();

export function boneMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: BONE, roughness: 0.55, metalness: 0.08, side: THREE.DoubleSide });
}

/** Carrega um conjunto de ficheiros (ex.: OBJ + MTL + JPG) e devolve um asset por modelo. */
export async function loadAssets(files: File[], maxBytes = 200 * 1024 * 1024): Promise<LoadReport> {
  const issues: string[] = [];
  const assets: LoadedAsset[] = [];
  const images = new Map<string, string>(); // nome → blob URL
  const mtls = new Map<string, File>();
  for (const f of files) {
    if (['jpg', 'jpeg', 'png', 'webp'].includes(ext(f.name))) images.set(f.name.toLowerCase(), URL.createObjectURL(f));
    if (ext(f.name) === 'mtl') mtls.set(f.name.toLowerCase(), f);
  }
  for (const f of files.filter(x => MODEL_EXT.includes(ext(x.name)))) {
    if (f.size > maxBytes) { issues.push(`${f.name}: excede ${maxBytes / 1048576} MB`); continue; }
    try {
      const object = await parseModel(f, images, mtls, issues);
      object.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) [m.material].flat().forEach(x => (x.side = THREE.DoubleSide)); });
      assets.push({ name: base(f.name), object });
    } catch (e) {
      issues.push(`${f.name}: ${e instanceof Error ? e.message : 'ficheiro inválido'}`);
    }
  }
  if (!assets.length && !issues.length) issues.push('Nenhum modelo 3D encontrado (STL, OBJ, GLB, GLTF, PLY).');
  return { assets, issues };
}

async function parseModel(f: File, images: Map<string, string>, mtls: Map<string, File>, issues: string[]): Promise<THREE.Object3D> {
  switch (ext(f.name)) {
    case 'stl': return new THREE.Mesh(new STLLoader().parse(await f.arrayBuffer()), boneMaterial());
    case 'ply': {
      const g = new PLYLoader().parse(await f.arrayBuffer());
      const m = boneMaterial();
      if (g.attributes['color']) { m.vertexColors = true; m.color.set(0xffffff); }
      return new THREE.Mesh(g, m);
    }
    case 'glb':
    case 'gltf': {
      const data = ext(f.name) === 'glb' ? await f.arrayBuffer() : await f.text();
      return new Promise((ok, fail) => new GLTFLoader().parse(data, '', g => ok(g.scene), e => fail(e)));
    }
    case 'obj': {
      const text = await f.text();
      const wanted = /^mtllib\s+(.+)$/im.exec(text)?.[1];
      const mtlFile = (wanted && mtls.get(leaf(wanted))) || mtls.get(base(f.name).toLowerCase() + '.mtl') || (mtls.size === 1 ? [...mtls.values()][0] : undefined);
      const loader = new OBJLoader();
      if (mtlFile) {
        const manager = new THREE.LoadingManager();
        // Resolve texturas por nome; se só existir uma imagem, usa-a (ex.: MTL aponta para nome ligeiramente diferente).
        manager.setURLModifier(u => images.get(leaf(u)) ?? (images.size === 1 ? [...images.values()][0] : u));
        // Texturas referenciadas pelo MTL mas não carregadas: removemos a referência (senão a peça fica preta) e avisamos.
        const has = (n: string) => images.has(leaf(n)) || images.size === 1;
        const missing = new Set<string>();
        const cleaned = (await mtlFile.text()).split(/\r?\n/).filter(line => {
          const m = /^\s*map_Kd\s+(.+?)\s*$/i.exec(line);
          if (m && !has(m[1])) { missing.add(leaf(m[1])); return false; }
          return true;
        }).join('\n');
        if (missing.size) issues.push(`Texturas em falta (${missing.size}): ${[...missing].join(', ')}. Essas peças usam material neutro; carregue também esses JPG.`);
        const mats = new MTLLoader(manager).parse(cleaned, '');
        mats.preload();
        Object.values(mats.materials).forEach(m => { const mm = m as THREE.MeshPhongMaterial; if (!mm.map) mm.color.setHex(BONE); });
        loader.setMaterials(mats);
      } else {
        issues.push(`${f.name}: sem ficheiro .mtl — material neutro aplicado`);
      }
      const obj = loader.parse(text);
      if (!mtlFile) obj.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.material = boneMaterial(); });
      return obj;
    }
    default: throw new Error('formato não suportado');
  }
}
