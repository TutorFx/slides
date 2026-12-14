// Globals que o deck expõe no navegador e que os scripts leem/escrevem dentro de page.evaluate(...).
// Espelho mínimo do que o core define (DeckPlayer.vue, SceneModels.vue), sem depender dos .d.ts do Nuxt:
// os scripts são checados por scripts/tsconfig.json, isolado do app.

/** API da cena 3D (SceneModels.vue) exposta em window.__deck.scene. */
interface DeckSceneApi {
  /** há clip/entrada/saída/move/flutuação em andamento */
  busy(): boolean
  /** nome do modelo sob o ponto (px do palco 1920×1080), ou null */
  pick(sx: number, sy: number): string | null
  dragStart(name: string): void
  dragBy(dx: number, dy: number): void
  dragEnd(): void
  pulse(name: string): void
}

/** window.__deck (DeckPlayer.vue): controle e estado do deck aberto. */
interface DeckHandle {
  slug: string
  /** navega para o slide n (0-based) */
  go(n: number): void
  readonly index: number
  ids: string[]
  readonly scene: DeckSceneApi | null
}

/** ajustes por modelo aplicados por window.__s3d.set (?det=1 / ?freeze=1) */
interface ModelFx {
  pulse: number
  hover: number
  rotU: number
  tiltU: number
}

/** subconjunto de THREE.WebGLRenderer['info'] lido por perf.ts */
interface RendererInfo {
  autoReset: boolean
  render: { calls: number; triangles: number }
  memory: { geometries: number; textures: number }
  programs: unknown[] | null
}

/** instrumentação de perf.ts (addInitScript) */
interface PerfProbe {
  js: number
  frames: number[]
  jsPer: number[]
  rec: boolean
  lt: number
  p0?: number
}

interface Window {
  __deck?: DeckHandle
  __s3dReady?: boolean
  __s3d?: { set(name: string, v: Partial<ModelFx>): void; models: Record<string, unknown> }
  __r3d?: { renderer: { info: RendererInfo }; scene: unknown }
  /** tempo 3D congelado (?freeze=1) */
  __t3d?: number
  /** frames do clip atual (?freeze=1), escrito por deck-clock.ts */
  __clipF?: number
  /** performance.now() do clique (markGo) */
  __goT?: number
  /** instante em que cada animação CSS/WAAPI apareceu (deck-clock.ts) */
  __born?: WeakMap<Animation, number>
  /** chamadas espionadas da cena (qa-deck.ts) */
  __qa?: { calls: unknown[][] }
  __pf?: PerfProbe
}
