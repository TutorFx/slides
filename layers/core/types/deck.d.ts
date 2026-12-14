// Tipos do contrato de apresentação (usados por defineDeck.ts, pelo motor do core e pelos templates do módulo decks).
import type { Component } from 'vue'
// globais de window (__deck, __s3d, …): reexportados para que quem importa estes tipos também carregue globals.d.ts
export type { S3dModelView, S3dTweak } from './globals'

/** Cor de destaque do design system (classes accent-*). */
export type Accent = 'blue' | 'red' | 'yellow' | 'green' | (string & {})
/** [cor, rótulo] — tags, itens e passos com bolinha colorida. */
export type Dot = [accent: Accent, label: string]

interface SlideBase {
  id: string
  accent?: Accent
}
export interface TitleSlide extends SlideBase {
  type: 'title'
  kicker?: string
  title: string
  lede?: string
  tags?: Dot[]
}
export interface AgendaSlide extends SlideBase {
  type: 'agenda'
  kicker?: string
  title: string
  cols: { go: string; n: string; title: string; items: Dot[] }[] // go = id do slide de destino
}
export interface DividerSlide extends SlideBase {
  type: 'divider'
  num: string
  title: string
  sub?: string
  steps?: Dot[]
}
export interface ConceptSlide extends SlideBase {
  type: 'concept'
  accent: Accent
  eyebrow: string
  title: string
  lede?: string
  points: [title: string, text: string][]
}
export interface DemoSlide extends SlideBase {
  type: 'demo'
  demo: string // demo = chave em deck.demos
  autoplay?: boolean // liga o roteiro deck.demos[demo].autoplay neste slide
}
export interface SummarySlide extends SlideBase {
  type: 'summary'
  kicker?: string
  title: string
  lede?: string
  flow: { model: string; label: string; cap: string; accent: Accent; target: string }[] // target = id do slide
  flowX: number[] // x (px do palco) de cada nó do fluxo
}
export interface EndSlide extends SlideBase {
  type: 'end'
  title: string
  lede?: string
}
export interface CustomSlide extends SlideBase {
  type: 'custom'
  component: Component // recebe props { slide, active } e emite 'go'
  [k: string]: unknown
}
export type Slide =
  | TitleSlide
  | AgendaSlide
  | DividerSlide
  | ConceptSlide
  | DemoSlide
  | SummarySlide
  | EndSlide
  | CustomSlide
export type SlideType = Slide['type']

export interface DemoMeta {
  accent: Accent
  eyebrow: string
  title: string
}

/* ------------------------------------------------------------------ autoplay das demos (composables/useAutoplay) */
/** Um passo do roteiro: uma ação (a primeira presente, nesta ordem) + legenda/pausa opcionais. */
export interface AutoplayStep {
  click?: string // seletor (relativo à raiz da demo) a clicar
  hover?: string // seletor a "sobrevoar" (pointerover/enter + mouseover/enter)
  input?: [selector: string, value: string | number] // define o valor (dispara input + change, como o v-model espera)
  type?: [selector: string, text: string, cps?: number] // digita o texto (cps = caracteres/s, padrão 14)
  run?: (root: HTMLElement) => void // ação livre sobre a raiz da demo
  caption?: string // legenda exibida a partir deste passo
  wait?: number // ms de pausa DEPOIS do passo (padrão 1400)
}
export interface AutoplayScript {
  steps: AutoplayStep[]
  startDelay?: number // ms antes do 1º passo (padrão 1200)
  loopDelay?: number // ms entre o fim e o recomeço (padrão 2600)
  loop?: boolean // padrão true
}

/** Contexto que o motor passa às demos (prop `ctx`). */
export interface DemoCtx {
  accent: Accent
  reducedMotion: boolean
  scale: () => number // escala atual do palco (px da tela por px do palco)
  pulse: () => void // pulsa o modelo 3D do slide
}
/** API que um componente de demo pode expor (defineExpose): chamada quando o slide fica ativo/inativo. */
export interface DemoExposed {
  enter?: () => void
  leave?: () => void
}
export interface DemoEntry {
  meta: DemoMeta
  component: () => Promise<{ default: Component }>
  autoplay?: AutoplayScript // roteiro do slideshow (ligado por slide com DemoSlide.autoplay)
}

/** [x, y, tamanho, { delay }?] em px do palco 1920×1080; tamanho = maior dimensão do modelo na tela.
 *  delay = frames (@60fps) extras antes do clip deste modelo neste slide. */
export type ModelPlacement =
  | [x: number, y: number, size: number]
  | [x: number, y: number, size: number, opts: { delay?: number } | undefined]

/* ------------------------------------------------------------------ animação dos modelos (lib/motion.ts) */
/** Curvas nomeadas de lib/motion.ts (EASE), ou uma função t∈[0,1] → [0,1]. */
/** grav = t² (queda livre) · in2 = quadrática in · exit = saídas (arranca cedo e acelera). `in` (easeInCirc) e `accel`
 *  continuam válidas, mas "pairam" demais em quedas/saídas. */
export type MotionCurveName =
  | 'linear'
  | 'hold'
  | 'std'
  | 'emph'
  | 'out'
  | 'in'
  | 'accel'
  | 'inOut'
  | 'sine'
  | 'back'
  | 'grav'
  | 'in2'
  | 'exit'
export type MotionCurve = MotionCurveName | ((t: number) => number)
/** Keyframe [frame @60fps, valor, curva do trecho que CHEGA nesta chave (padrão 'inOut')]. Frames em ordem crescente. */
export type MotionKey = [frame: number, value: number, curve?: MotionCurve]
/** Track: keyframes, ou função do frame (ex. settle() de lib/motion.ts). Fora do intervalo segura a 1ª/última chave. */
export type MotionTrack = MotionKey[] | ((frame: number) => number)
/** Canais do corpo. Unidades: fração do tamanho do modelo; graus nas rotações; y positivo = para cima.
 *  s escala 0..1 · x, y offset · sq squash/stretch (pivô na base) · rz inclinação na base · rx, ry giro no centro
 *  · o opacidade · p progresso do deslocamento entre slides (só no clip move). */
export type MotionBodyChannel = 's' | 'x' | 'y' | 'sq' | 'rz' | 'rx' | 'ry' | 'o' | 'p'
/** Canais por peça: x, y, z, rx, ry, rz, s, sx (escala só em x), sq, c (colapso: 0 repouso, 1 no ponto-âncora). */
export type MotionPartChannel = 'x' | 'y' | 'z' | 'rx' | 'ry' | 'rz' | 's' | 'sx' | 'sq' | 'c'
export interface pMotionPartTracks {
  delay?: number // frames até a peça começar (somado ao delay do clip)
  stagger?: number // frames entre nós de uma peça `each`
  reverse?: boolean // inverte a ordem da cascata (`each`)
  pick?: number | number[] // só estes nós (índices) de uma peça `each`; o stagger segue contando na ordem de todos
  tracks: Partial<Record<MotionPartChannel, MotionTrack>>
}
export interface MotionClip {
  dur?: number // frames; obrigatório se houver tracks-função (senão: a última chave)
  delay?: number // frames antes do clip começar
  blend?: number // frames de mistura ao interromper outro clip (padrão 12)
  mirror?: boolean // false: não espelha x/ry/rz ao navegar para trás
  arc?: number // só move: abaulamento da trajetória (fração da distância)
  body?: Partial<Record<MotionBodyChannel, MotionTrack>>
  parts?: Record<string, MotionPartTracks> // chave = nome em ModelMotion.parts
}
/** Sub-peça animável: nome(s) de nó do GLB, RegExp, ou objeto.
 *  each: um pivô por nó (permite stagger) · pivot: posição do pivô na caixa da peça (-1..1 por eixo; padrão centro)
 *  · anchor: nó cujo centro é o ponto de colapso do canal c (padrão: centro do modelo). */
export interface MotionPartObject {
  match: string | string[] | RegExp
  each?: boolean
  pivot?: [number, number, number]
  anchor?: string
}
export type MotionPartDef = string | string[] | RegExp | MotionPartObject
/**
 * Idle ("moving hold"): só roda sem clip (entrada/saída/move têm prioridade; hover/arrasto suspendem os beats),
 * desligado em prefers-reduced-motion, sem efeito no ?freeze=1. Todos os valores são DESVIOS do repouso, somados
 * à pose parada (escalas s/sx: 1.1 = +10%); tracks devem começar e terminar no repouso (s 1, demais 0).
 */
export interface MotionIdle {
  /** tracks periódicas (ex. respiração sq ±0.015 em ~3,5 s); período = dur ou a última chave; fase por modelo */
  loop?: Pick<MotionClip, 'dur' | 'body' | 'parts'>
  /** mini-clips (formato de enter: body/parts/stagger/pick/reverse/mirror/dur), um sorteado a cada intervalo.
   *  mirror ≠ false: espelhado ao acaso. Interrompido por clip/hover/arrasto, decai em 12 frames. */
  beats?: MotionClip[]
  every?: [min: number, max: number] // segundos entre beats (padrão [4, 9]); semente fixa por modelo
  /** fator de amplitude em tamanho pequeno (≤196 px: canto/summary), interpolado até 1 em 560 px (padrão 0.4;
   *  os beats usam o fator ao quadrado). false = amplitude cheia sempre. */
  scaleSmall?: number | false
  bob?: number // peso da flutuação/balanço do core (padrão 1; 0 = só este idle)
}
/** Movimento de um modelo (um arquivo motion/<modelo>.ts). Clip ausente = preset do core. */
export interface ModelMotion {
  parts?: Record<string, MotionPartDef>
  enter?: MotionClip
  exit?: MotionClip
  move?: MotionClip
  idle?: MotionIdle
}
/** deck.scene.motion: { $opções, <modelo>: ModelMotion }. */
export type DeckMotion = {
  $stagger?: number // frames entre modelos numa cascata de entradas (padrão 5)
  $enterAfterExit?: number // a entrada espera esta fração da saída mais longa (padrão 0.7)
  $moveAfterExit?: number // frames que um move espera quando uma saída cruza o caminho dele (caixas em px; padrão 10)
} & { [model: string]: ModelMotion | number | undefined }
export interface DeckScene {
  base: string // URL dos .glb, ex. '/rag-pipeline/models/'
  models: string[] // nomes dos .glb (sem extensão)
  orientation?: Record<string, [tiltX: number, spinY: number]> // repouso por modelo
  noShadow?: RegExp | null // malhas que não projetam sombra
  layout: Record<string, Record<string, ModelPlacement>> // id do slide → modelo → posição
  motion?: DeckMotion // animação procedural de entradas/saídas/moves (docs/CRIAR-APRESENTACAO.md, "Animação dos modelos")
}

/* ------------------------------------------------------------------ API da cena 3D (SceneModels → DeckPlayer) */
/** Mapa de layout de um slide: modelo → posição. */
export type SceneLayoutMap = Record<string, ModelPlacement>
/** API emitida pela cena (evento ready do SceneCanvas) e exposta em window.__deck.scene. */
export interface DeckSceneApi {
  /** true enquanto algum modelo toca um clip ou a flutuação ainda está voltando */
  busy: () => boolean
  /** posiciona os modelos do slide; os fora do mapa saem. dir: +1 avançando, -1 voltando */
  layout: (map: SceneLayoutMap, opts?: { dir?: number }) => void
  pulse: (name: string) => void
  hover: (name: string | null) => void
  /** nome do modelo sob o ponto (sx, sy) do palco, ou null */
  pick: (sx: number, sy: number) => string | null
  dragStart: (name: string) => void
  dragBy: (dx: number, dy: number) => void
  dragEnd: () => void
  has: (name: string) => boolean
}
/** Ganchos de depuração do DeckPlayer (window.__deck), usados pelas checagens headless. */
export interface DeckDebugHandle {
  slug: string
  go: (n: number) => void
  readonly index: number
  ids: string[]
  readonly scene: DeckSceneApi | null
}

/** Entrada de defineDeck(). */
export interface DeckInput {
  slug: string // = nome da pasta da layer = rota /<slug>
  title: string // título da aba
  footer?: string // rodapé (padrão: title)
  slides: Slide[]
  chromeless?: string[] // ids de slides sem rodapé/numeração
  demos?: Record<string, DemoEntry>
  scene?: DeckScene
}
/** Saída de defineDeck(): padrões preenchidos. */
export interface Deck extends Omit<DeckInput, 'scene'> {
  footer: string
  chromeless: string[]
  demos: Record<string, DemoEntry>
  scene: (DeckScene & { orientation: NonNullable<DeckScene['orientation']>; noShadow: RegExp | null }) | null
}
/** deck.scene depois de defineDeck() (padrões preenchidos), como a cena 3D recebe. */
export type ResolvedDeckScene = NonNullable<Deck['scene']>

/** Metadados do diretório (app.config → decks[slug]). */
export interface DeckMeta {
  title: string
  description?: string
  date?: string // AAAA-MM-DD
  tags?: string[]
  cover?: string // URL em /<slug>/...
  slides?: number
}
