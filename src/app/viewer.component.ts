import { AfterViewInit, Component, ElementRef, HostListener, NgZone, inject, OnDestroy, ViewChild, ViewChildren, QueryList, signal, computed } from '@angular/core';
import * as THREE from 'three';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
import { ModelRepository } from './core/data/model.repository';
import { SeoService } from './core/seo/seo.service';
import { MAX_UPLOAD_MB } from './core/config';
import { CATEGORIES, ModelProject, PartMeta } from './core/data/project.model';
import { ACCEPT, BONE, boneMaterial, loadAssets, LoadReport } from './core/three/asset-loader';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/** Cor de fundo padrão, igual à do visualizador do Sketchfab. Ajuste este valor se for diferente. */
const FUNDO_PADRAO = '#1c1c1f';

interface Part { id: number; key: string; group: string; name: string; description: string; mesh: THREE.Mesh; tris: number; marker: THREE.Vector3 | null; }

@Component({
  selector: 'app-viewer',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="layout">
      <div class="stage" #host [class.naming]="naming()" [class.fake-full]="fakeFull()" [style.background]="bg()" (dragover)="$event.preventDefault()" (drop)="onDrop($event)">
        <div class="bar">
          <button class="chip" [class.on]="wire()" (click)="toggleWire()">Malha</button>
          <button class="chip" [class.on]="spin()" (click)="toggleSpin()">Rotação</button>
          <button class="chip" [class.on]="showGrid()" (click)="toggleGrid()">Grelha</button>
          <button class="chip" [class.on]="pinsOn()" (click)="pinsOn.set(!pinsOn())">Marcadores</button>
          @if (editable()) { <button class="chip" [class.on]="naming()" (click)="naming.set(!naming())">Nomear parte</button> }
          <button class="chip" (click)="frame()">Enquadrar</button>
          <button class="chip" [class.on]="fullOn()" (click)="toggleFullscreen()">{{ fullOn() ? 'Sair do ecrã inteiro' : 'Ecrã inteiro' }}</button>
          <label class="chip cor" title="Cor de fundo da visualização"><input type="color" [value]="bg()" (input)="bg.set($any($event.target).value)" aria-label="Cor de fundo da visualização" /> Fundo</label>
          @if (bg() !== fundoPadrao) { <button class="chip" (click)="bg.set(fundoPadrao)">Fundo padrão</button> }
          @if (canEdit()) { <a class="chip" [routerLink]="['/modelo', pid(), 'editar']">Editar</a> }
          <button class="chip" [class.on]="isolate()" (click)="toggleIsolateMode()">Isolar ao clicar</button>
          @if (selectedId() !== null) { <button class="chip on" (click)="showAll()">Mostrar montagem</button> }
        </div>
        @for (p of marked(); track p.id; let i = $index) {
          <button class="pin" #pin [attr.data-id]="p.id" [class.on]="selectedId() === p.id" [class.off]="!pinsOn()" [attr.aria-label]="p.name"
            (click)="select(selectedId() === p.id ? null : p.id)">{{ i + 1 }}</button>
        }
        @if (selected(); as s) {
          @if (!cardHidden()) {
          <div class="vcard" #card>
            <header>
              @if (s.marker) { <span class="num">{{ partNumber(s.id) }}</span> }
              @if (editable()) { <input class="f nm" type="text" placeholder="Nome da parte" [value]="s.name" (input)="renamePart(s.id, $any($event.target).value)" /> }
              @else { <b class="nm">{{ s.name }}</b> }
              <button class="x" (click)="cardHidden.set(true)" aria-label="Fechar">✕</button>
            </header>
            @if (editable()) { <textarea class="f" rows="3" placeholder="Descrição desta parte" [value]="s.description" (input)="describePart(s.id, $any($event.target).value)"></textarea> }
            @else if (s.description) { <p class="d">{{ s.description }}</p> }
            @if (editable()) {
              @if (s.marker) { <button class="btn" (click)="removeMarker(s.id)">Remover círculo</button> }
              @else { <small>Para colocar um círculo, use «Nomear parte» e clique no modelo.</small> }
            }
            <small>{{ s.tris }} triângulos · {{ share(s) }} do modelo</small>
          </div>
          }
        }
        @if (naming()) { <div class="tip">Clique na parte do modelo que quer nomear</div> }
        @if (loading()) { <div class="busy">A processar o modelo…<small>Ficheiros grandes podem demorar alguns segundos.</small></div> }
        @if (editable() && !parts().length) { <div class="hint">Arraste aqui os ficheiros do modelo</div> }
        @if (error()) { <div class="err">{{ error() }}<button (click)="error.set('')" aria-label="Fechar">✕</button></div> }
      </div>
      <aside>
        <div class="scroll">
          @if (editable()) {
          <section>
            <h3>Ficheiros</h3>
            <label class="btn primary drop">Carregar ficheiros 3D
              <input type="file" multiple hidden [accept]="accept" (change)="onPick($event)" />
            </label>
            <small>OBJ + MTL + JPG, STL, GLB, GLTF, PLY (máx. {{ maxMb }} MB por ficheiro). Seleccione os ficheiros em conjunto ou arraste-os para o visualizador.</small>
          </section>
          }
          <section>
            <h3>Peças <em>{{ parts().length }}</em></h3>
            <div class="list">
              @for (p of parts(); track p.id; let i = $index) {
                <button class="item" [class.on]="selectedId() === p.id" (click)="select(selectedId() === p.id ? null : p.id)"><span>@if (p.marker) { <i class="n">{{ partNumber(p.id) }}</i> }{{ p.name }}</span><small>{{ p.tris }} tri</small></button>
              }
            </div>
            @if (selected(); as s) {
              <div class="sel">
                <b class="t">{{ s.name }}</b>
                <small>{{ s.tris }} triângulos · {{ share(s) }} do modelo</small>
              </div>
            } @else { <small>Clique numa peça (na lista ou no modelo) para a seleccionar.</small> }
          </section>
          <section>
            <h3>Estatística</h3>
            <div class="stats"><span>Peças</span><b>{{ parts().length }}</b><span>Triângulos</span><b>{{ totalTris() }}</b><span>Média por peça</span><b>{{ avgTris() }}</b></div>
            @if (editable()) { <textarea class="f" rows="3" placeholder="Nota estatística (amostra, contagem, variação…)" [value]="statNote()" (input)="statNote.set($any($event.target).value)"></textarea> }
            @else if (statNote()) { <p class="d">{{ statNote() }}</p> }
          </section>
          <section>
            <h3>Corte transversal</h3>
            <label class="row"><input type="checkbox" [checked]="clipOn()" (change)="setClip($any($event.target).checked, clipT())" /> Activar plano de corte</label>
            <input type="range" min="0" max="1" step="0.01" [value]="clipT()" [disabled]="!clipOn()" (input)="setClip(true, +$any($event.target).value)" />
          </section>
          <section>
            <h3>Detalhes do modelo</h3>
            @if (editable()) {
            <input class="f" type="text" placeholder="Título" [value]="title()" (input)="title.set($any($event.target).value)" />
            <textarea class="f" rows="4" placeholder="Descrição geral" [value]="description()" (input)="description.set($any($event.target).value)"></textarea>
            <select class="f" [value]="category()" (change)="category.set($any($event.target).value)">
              @for (c of categories; track c) { <option [value]="c">{{ c }}</option> }
            </select>
            } @else {
              <b class="t">{{ title() }}</b>
              <small>{{ author() }} · {{ created() }} · {{ category() }}</small>
              <p class="d">{{ description() || 'Sem descrição.' }}</p>
              <small>{{ totalTris() }} triângulos · {{ parts().length }} peça(s)</small>
            }
          </section>
        </div>
        @if (editable()) { <div class="foot"><button class="btn primary" [disabled]="saving()" (click)="save()">{{ saving() ? 'A guardar…' : 'Guardar no acervo' }}</button></div> }
      </aside>
    </div>`,
  styles: [`
    .layout { display: grid; grid-template-columns: 1fr 360px; height: 100%; }
    .stage { 
      position: relative; 
      background: var(--bg); 
      overflow: hidden; min-width: 0; 
    }
    .bar { max-width: calc(100% - 16px); overflow-x: auto; scrollbar-width: none; position: absolute; bottom: 20px; left: 50%; transform: translateX(-50%); display: flex; gap: 6px; z-index: 2; background: rgba(24,24,29,.92); padding: 6px; border-radius: 999px; border: 1px solid var(--border); backdrop-filter: blur(8px); }
    .bar .chip { flex: none; white-space: nowrap; border-color: transparent; background: transparent; } .bar .chip.on { background: var(--surface-2); border-color: var(--border); }
    .err { position: absolute; top: 16px; left: 16px; right: 16px; background: #3a1c20; border: 1px solid #7a3340; padding: 10px 14px; border-radius: var(--radius); z-index: 2; display: flex; justify-content: space-between; gap: 12px; }
    .err button { background: none; border: 0; }
    aside { background: var(--surface); border-left: 1px solid var(--border); display: flex; flex-direction: column; min-height: 0; }
    .scroll { flex: 1; overflow-y: auto; }
    section { padding: 18px 20px; border-bottom: 1px solid var(--border); display: grid; gap: 10px; }
    h3 { font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; display: flex; justify-content: space-between; }
    h3 em { font-style: normal; color: var(--text-2); font-weight: 500; }
    small { color: var(--text-2); line-height: 1.4; } .drop { text-align: center; }
    .list { display: grid; gap: 6px; max-height: 220px; overflow-y: auto; }
    .item { display: flex; justify-content: space-between; gap: 8px; background: var(--surface-2); border: 1px solid transparent; border-radius: 6px; padding: 9px 12px; text-align: left; }
    .item.on { border-color: var(--accent); }
    .f { width: 100%; background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius); padding: 10px 12px; color: var(--text); font: inherit; outline: none; }
    .f:focus { border-color: var(--accent); } textarea.f { resize: vertical; min-height: 96px; }
    .row { display: flex; gap: 8px; align-items: center; color: var(--text-2); } input[type=range] { width: 100%; accent-color: var(--accent); }
    .sel { display: grid; gap: 8px; border-top: 1px solid var(--border); padding-top: 10px; }
    .stats { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; color: var(--text-2); } .stats b { color: var(--text); }
    .pin { position: absolute; left: 0; top: 0; z-index: 3; display: none; place-items: center; width: 26px; height: 26px; padding: 0; border-radius: 50%; background: var(--accent); color: #fff; border: 2px solid #fff; font-size: 12px; font-weight: 700; box-shadow: 0 2px 8px rgba(0,0,0,.5); will-change: transform; }
    .pin.on { background: #fff; color: var(--accent); } .pin.off { display: none !important; }
    .vcard { position: absolute; left: 0; top: 0; z-index: 4; width: 280px; transform: translate(-9999px, -9999px); background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 12px; display: grid; gap: 8px; box-shadow: 0 8px 24px rgba(0,0,0,.5); }
    .vcard header { display: flex; align-items: center; gap: 8px; } .vcard .nm { flex: 1; min-width: 0; padding: 6px 8px; font-weight: 700; }
    .num { display: grid; place-items: center; min-width: 24px; height: 24px; border-radius: 50%; background: var(--accent); font-size: 12px; font-weight: 700; }
    .x { background: none; border: 0; color: var(--text-2); font-size: 14px; }
    .n { display: inline-grid; place-items: center; width: 20px; height: 20px; margin-right: 8px; border-radius: 50%; background: var(--accent); font-style: normal; font-size: 11px; font-weight: 700; }
    .busy { position: absolute; inset: 0; z-index: 5; display: grid; place-content: center; gap: 6px; text-align: center; background: rgba(16,16,20,.72); font-size: 16px; }
    .stage.naming { cursor: crosshair; }
    .stage:fullscreen, .stage:-webkit-full-screen { width: 100%; height: 100%; }
    .stage.fake-full { position: fixed; inset: 0; z-index: 100; width: 100vw; height: 100vh; height: 100dvh; }
    .cor { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
    .cor input { width: 26px; height: 26px; padding: 0; border: 0; background: none; cursor: pointer; }
    .tip { position: absolute; top: 16px; left: 50%; transform: translateX(-50%); z-index: 4; background: var(--accent); padding: 8px 16px; border-radius: 999px; font-weight: 600; pointer-events: none; }
    @media (pointer: coarse) { .pin { width: 34px; height: 34px; font-size: 14px; } }
    .hint { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; gap: 6px; font-size: 18px; color: var(--text-2); pointer-events: none; }
    .t { font-size: 18px; } .d { color: var(--text-2); white-space: pre-wrap; line-height: 1.5; }
    .foot { padding: 14px 20px; border-top: 1px solid var(--border); background: var(--surface); } .foot .btn { width: 100%; padding: 11px; }
    @media (max-width: 860px) { .layout { grid-template-columns: 1fr; grid-template-rows: 62vh auto; grid-template-rows: 62dvh auto; height: auto; } aside { border-left: 0; border-top: 1px solid var(--border); } .scroll { overflow: visible; } .foot { position: sticky; bottom: 0; } }`],
})
export class ViewerComponent implements AfterViewInit, OnDestroy {
  @ViewChild('host', { static: true }) host!: ElementRef<HTMLDivElement>;
  @ViewChildren('pin') pins?: QueryList<ElementRef<HTMLElement>>;
  @ViewChild('card') cardRef?: ElementRef<HTMLElement>;
  pinsOn = signal(true);
  loading = signal(false);
  naming = signal(false);
  readonly fundoPadrao = FUNDO_PADRAO;
  bg = signal<string>(FUNDO_PADRAO);
  cardHidden = signal(false); // fechar o cartão não altera o isolamento nem a vista
  fullOn = signal(false);
  fakeFull = signal(false); // fallback para iPhone, sem API de ecrã inteiro para elementos
  marked = computed(() => this.parts().filter(p => p.marker));
  partNumber = (id: number) => this.marked().findIndex(p => p.id === id) + 1;
  private tmp = new THREE.Vector3();
  readonly accept = ACCEPT;
  parts = signal<Part[]>([]);
  isolated = signal<number | null>(null);
  wire = signal(false);
  spin = signal(false);
  error = signal('');
  title = signal(''); description = signal(''); category = signal(CATEGORIES[0]);
  saving = signal(false); clipOn = signal(false); clipT = signal(1);
  readonly categories = CATEGORIES;
  readonly maxMb = MAX_UPLOAD_MB;
  editable = signal(false); canEdit = signal(false); pid = signal<string | null>(null);
  author = signal(''); created = signal('');
  totalTris = () => this.parts().reduce((n, p) => n + p.tris, 0);
  avgTris = () => (this.parts().length ? Math.round(this.totalTris() / this.parts().length) : 0);
  share = (p: Part) => (this.totalTris() ? ((p.tris / this.totalTris()) * 100).toFixed(1) + '%' : '0%');
  isolate = signal(true);
  selectedId = signal<number | null>(null);
  selected = computed(() => this.parts().find(p => p.id === this.selectedId()) ?? null);
  statNote = signal('');
  private savedParts: PartMeta[] = [];
  private files: File[] = [];
  private projectId: string | null = null;
  private grid = new THREE.GridHelper(10, 20, 0x3a3a46, 0x24242c);
  showGrid = signal(false); // opcional: desligada por omissão
  private clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  private yRange: [number, number] = [0, 1];
  private repo = inject(ModelRepository);
  private seo = inject(SeoService);
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  private renderer!: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 1, 0.01, 1000);
  private controls!: OrbitControls;
  private root = new THREE.Group();
  private ro!: ResizeObserver;
  private raf = 0;
  private nextId = 1;
  private down = { x: 0, y: 0 };

  constructor(private zone: NgZone) {}


  ngAfterViewInit(): void {
    const el = this.host.nativeElement;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.localClippingEnabled = true;
    this.grid.visible = this.showGrid();
    (this.grid.material as THREE.Material).transparent = true;
    (this.grid.material as THREE.Material).opacity = 0.55;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1.5 : 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.scene.add(this.root, new THREE.AmbientLight(0xfff8eb, 0.9), this.grid);
    const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(5, 8, 6); this.scene.add(key);
    const rim = new THREE.DirectionalLight(BONE, 0.6); rim.position.set(-5, 3, -5); this.scene.add(rim);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', e => (this.down = { x: e.clientX, y: e.clientY }));
    dom.addEventListener('pointerup', e => this.onClick(e));
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(el);
    this.resize();
    this.editable.set(this.route.snapshot.data['mode'] === 'edit');
    const id = this.route.snapshot.paramMap.get('id');
    if (id) void this.open(id);
    this.zone.runOutsideAngular(() => {
      const loop = () => {
        this.raf = requestAnimationFrame(loop);
        this.controls.autoRotate = this.spin();
        this.controls.update();
        this.renderer.render(this.scene, this.camera);
        this.updateOverlay();
      };
      loop();
    });
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    this.controls?.dispose();
    this.root.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.isMesh) { m.geometry.dispose(); [m.material].flat().forEach(x => x.dispose()); }
    });
    this.renderer?.dispose();
    this.renderer?.domElement.remove();
  }

  /** Projecta cada âncora 3D para o ecrã e posiciona os círculos numerados e o vcard (sem passar pelo Angular). */
  private updateOverlay(): void {
    const w = this.host.nativeElement.clientWidth, h = this.host.nativeElement.clientHeight;
    const sel = this.selectedId(), parts = this.parts();
    let selXY: [number, number] | null = null;
    for (const ref of this.pins ?? []) {
      const b = ref.nativeElement, id = Number(b.dataset['id']), part = parts.find(p => p.id === id);
      if (!part?.marker || !part.mesh.visible) { b.style.display = 'none'; continue; }
      this.tmp.copy(part.marker); this.root.localToWorld(this.tmp); this.tmp.project(this.camera);
      if (this.tmp.z > 1) { b.style.display = 'none'; continue; }
      const x = (this.tmp.x * 0.5 + 0.5) * w, y = (-this.tmp.y * 0.5 + 0.5) * h;
      b.style.display = 'grid';
      b.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      if (id === sel) selXY = [x, y];
    }
    const card = this.cardRef?.nativeElement;
    if (card && w < 720) { // telemóvel: o cartão fica fixo por cima da barra de ferramentas
      card.style.width = `${w - 16}px`;
      card.style.transform = `translate(8px, ${Math.max(8, h - card.offsetHeight - 72)}px)`;
      return;
    }
    if (card) card.style.width = '';

    if (card && !selXY) card.style.transform = 'translate(16px, 16px)';

    if (card && selXY) {
      const cx = Math.min(Math.max(selXY[0] + 20, 8), w - card.offsetWidth - 8);
      const cy = Math.min(Math.max(selXY[1] - 20, 8), h - card.offsetHeight - 80);
      card.style.transform = `translate(${cx}px, ${cy}px)`;
    }
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.host.nativeElement;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Cada malha (mesh) do ficheiro é uma peça independente: seleccionável, isolável e com nome/descrição próprios. */
  private addPart(group: string, obj: THREE.Object3D): void {
    this.root.add(obj);
    const meshes: THREE.Mesh[] = [];
    obj.traverse(o => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    const added = meshes.map((m, i): Part => {
      if (!m.geometry.attributes['normal']) m.geometry.computeVertexNormals();
      const g = m.geometry;
      const key = `${group}::${i}`;
      const meta = this.savedParts.find(x => x.key === key);
      const id = this.nextId++;
      m.userData['pid'] = id;
      return {
        id, key, group, mesh: m,
        tris: Math.floor((g.index ? g.index.count : g.attributes['position'].count) / 3),
        name: meta?.name || m.name || (meshes.length > 1 ? `${group} #${i + 1}` : group),
        description: meta?.description ?? '',
        marker: meta?.marker ? new THREE.Vector3(...meta.marker) : null,
      };
    });
    this.parts.update(p => [...p, ...added]);
  }

  private finishLoad(): void {
    // Centra sem alterar a escala original (o protótipo normalizava tudo para 3 unidades).
    this.root.position.set(0, 0, 0);
    const box = new THREE.Box3().setFromObject(this.root);
    if (!box.isEmpty()) this.root.position.sub(box.getCenter(new THREE.Vector3()));
    const b = new THREE.Box3().setFromObject(this.root);
    this.yRange = [b.min.y, b.max.y];
    
    // Grelha sempre ABAIXO do modelo (antes cruzava-o por estar em y=0) e dimensionada à sua escala.
    const sz = b.getSize(new THREE.Vector3());
    const span = Math.max(sz.x, sz.y, sz.z) || 1;
    this.grid.scale.setScalar(span * 0.4);
    this.grid.position.y = b.min.y - span * 0.003;
    this.setClip(this.clipOn(), this.clipT());
    this.frame();
  }

  frame(target: THREE.Object3D = this.root): void {
    const box = new THREE.Box3().setFromObject(target);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3()).length() || 1;
    const dist = size / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2));
    const c = box.getCenter(new THREE.Vector3());
    this.controls.target.copy(c);
    this.camera.position.copy(c).add(new THREE.Vector3(0.55, 0.4, 0.72).normalize().multiplyScalar(dist * 1.1));
    this.camera.near = size / 1000; this.camera.far = size * 100;
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  private onClick(e: PointerEvent): void {
    if (e.button !== 0 || Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > (e.pointerType === 'touch' ? 12 : 5)) return;
    const r = this.renderer.domElement.getBoundingClientRect();

    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);

    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, this.camera);

    const hit = ray.intersectObjects(this.root.children, true).find(h => h.object.visible);

    this.zone.run(() => {
      if (this.naming()) { 
        if (hit) this.placeMarker(hit.object.userData['pid'], hit.point); return; 
      }
      this.select(hit ? hit.object.userData['pid'] : null);
    });
  }

  select(id: number | null, isolateIt = this.isolate()): void {
    if (id !== null) this.cardHidden.set(false);
    this.selectedId.set(id);
    const iso = id !== null && isolateIt;
    this.isolated.set(iso ? id : null);
    this.parts().forEach(p => { 
      p.mesh.visible = !iso || p.id === id; this.tint(p.mesh, p.id === id && !iso); 
    });
    const target = this.parts().find(p => p.id === id)?.mesh;
    if (target && iso) this.frame(target); else if (id === null) this.frame();
  }
  /** Cria (ou move) o círculo da parte no ponto clicado e abre o cartão para escrever o nome. */
  private placeMarker(id: number, world: THREE.Vector3): void {
    const local = this.root.worldToLocal(world.clone());
    this.parts.update(l => l.map(p => (p.id === id ? { ...p, marker: local } : p)));
    this.naming.set(false);
    this.pinsOn.set(true);
    this.select(id, false);
    setTimeout(() => this.cardRef?.nativeElement.querySelector<HTMLInputElement>('input.nm')?.select(), 80);
  }
  removeMarker(id: number): void { this.parts.update(l => l.map(p => (p.id === id ? { ...p, marker: null } : p))); }

  toggleIsolateMode(): void { 
    this.isolate.update(v => !v); this.select(this.selectedId()); 
  }

  showAll(): void { this.select(null); }

  renamePart(id: number, name: string): void { 
    this.parts.update(l => l.map(p => (p.id === id ? { ...p, name } : p))); 
  }

  describePart(id: number, description: string): void { 
    this.parts.update(l => l.map(p => (p.id === id ? { ...p, description } : p))); 
  }
  /** Realce da peça seleccionada quando o isolamento está desligado. */
  private tint(m: THREE.Mesh, on: boolean): void {
    [m.material].flat().forEach(x => { const e = (x as THREE.MeshStandardMaterial).emissive; if (e) e.setHex(on ? 0x12304f : 0x000000); });
  }

  /** Ecrã inteiro do visualizador. Usa a API nativa; sem suporte (ex.: iPhone), usa uma sobreposição que ocupa o ecrã. */
  toggleFullscreen(): void {
    if (this.fakeFull()) { this.fakeFull.set(false); this.fullOn.set(false); return; }
    const doc = document as Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      (doc.exitFullscreen ?? doc.webkitExitFullscreen)?.call(doc);
      return;
    }
    const el = this.host.nativeElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    const req = el.requestFullscreen?.bind(el) ?? el.webkitRequestFullscreen?.bind(el);
    const fallback = () => { this.fakeFull.set(true); this.fullOn.set(true); };
    if (!req) { fallback(); return; }
    try { Promise.resolve(req()).catch(fallback); } catch { fallback(); }
  }

  @HostListener('document:fullscreenchange')
  @HostListener('document:webkitfullscreenchange')
  onFullscreenChange(): void {
    const d = document as Document & { webkitFullscreenElement?: Element | null };
    this.fullOn.set(!!(document.fullscreenElement || d.webkitFullscreenElement) || this.fakeFull());
  }

  toggleWire(): void {
    this.wire.update(v => !v);
    this.root.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.isMesh) [m.material].flat().forEach(x => ((x as THREE.MeshStandardMaterial).wireframe = this.wire()));
    });
  }
  toggleGrid(): void { this.showGrid.update(v => !v); this.grid.visible = this.showGrid(); }
  toggleSpin(): void { this.spin.update(v => !v); }

  onPick(e: Event): void {
    const input = e.target as HTMLInputElement;
    void this.loadFiles(Array.from(input.files ?? []));
    input.value = '';
  }
  onDrop(e: DragEvent): void { e.preventDefault(); if (!this.editable()) return; void this.loadFiles(Array.from(e.dataTransfer?.files ?? [])); }

  setClip(on: boolean, t: number): void {
    this.clipOn.set(on); this.clipT.set(t);
    this.clip.constant = this.yRange[0] + t * (this.yRange[1] - this.yRange[0]);
    this.root.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.isMesh) [m.material].flat().forEach(x => { x.clippingPlanes = on ? [this.clip] : []; x.needsUpdate = true; });
    });
  }

  private async open(id: string): Promise<void> {
    try {
      const p = await this.repo.get(id);
      if (!p) { this.error.set('Modelo não encontrado.'); return; }
      if (this.editable() && p.ownerId !== this.auth.user()?.id) { await this.router.navigate(['/modelo', p.id]); return; }
      this.pid.set(p.id); this.author.set(p.author); this.created.set(new Date(p.createdAt).toLocaleDateString('pt-PT'));
      this.canEdit.set(!this.editable() && p.ownerId === this.auth.user()?.id);
      this.projectId = p.id; this.savedParts = p.parts ?? []; this.statNote.set(p.statNote ?? '');
      if (!this.editable()) this.seo.set({
        title: p.title, description: (p.description || `Modelo 3D (${p.category}) do acervo do CIE-UAN.`).slice(0, 160),
        jsonLd: { '@context': 'https://schema.org', '@type': '3DModel', name: p.title, description: p.description, dateCreated: p.createdAt, genre: p.category, author: { '@type': 'Person', name: p.author } },
      }); this.title.set(p.title); this.description.set(p.description); this.category.set(p.category);
      await this.loadFiles(p.files.map(f => new File([f.blob], f.name, { type: f.type })));
    } catch { this.error.set('Falha ao abrir o modelo do acervo.'); }
  }

  async save(): Promise<void> {
    const u = this.auth.user();
    if (!u) { await this.router.navigate(['/entrar'], { queryParams: { returnUrl: this.router.url } }); return; }
    if (!this.title().trim() || !this.files.length) { this.error.set('Indique um título e carregue os ficheiros antes de guardar.'); return; }
    this.saving.set(true);
    try {
      this.renderer.render(this.scene, this.camera);
      const project: ModelProject = {
        id: this.projectId ?? crypto.randomUUID(), title: this.title().trim(), description: this.description().trim(),
        author: u.name, ownerId: u.id, category: this.category(), createdAt: new Date().toISOString(),
        tris: this.totalTris(),
        parts: this.parts().map(({ key, name, description, marker }) => ({ key, name, description, marker: marker ? ([marker.x, marker.y, marker.z] as [number, number, number]) : undefined })), statNote: this.statNote(),
        thumbnail: this.renderer.domElement.toDataURL('image/jpeg', 0.7),
        files: this.files.map(f => ({ name: f.name, type: f.type, size: f.size, blob: f })),
      };
      await this.repo.save(project);
      await this.router.navigate(['/modelo', project.id]);
    } catch { this.error.set('Falha ao guardar no acervo.'); } finally { this.saving.set(false); }
  }

  private async loadFiles(files: File[]): Promise<void> {
    if (!files.length) return;
    this.error.set('');
    this.loading.set(true);
    await new Promise(r => setTimeout(r, 50)); // deixa o aviso aparecer antes do processamento pesado
    let report: LoadReport;
    try { report = await loadAssets(files, MAX_UPLOAD_MB * 1048576); } finally { this.loading.set(false); }
    if (report.assets.length) {
      this.files = files;
      this.root.clear();
      this.parts.set([]); this.isolated.set(null); this.selectedId.set(null);
      report.assets.forEach(a => this.addPart(a.name, a.object));
      this.finishLoad();
    }
    if (report.issues.length) this.error.set(report.issues.join(' · '));
  }
}
