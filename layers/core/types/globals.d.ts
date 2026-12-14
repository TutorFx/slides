// Ganchos globais de depuração/captura expostos pelo motor do core em window (checagens headless em scripts/).
// Referenciado por deck.d.ts: quem importa os tipos do deck enxerga estes globais.
import type { Scene, WebGLRenderer } from 'three'
import type { DeckDebugHandle } from './deck'

/** Estado de um modelo 3D visível pelos scripts de captura (window.__s3d.models[nome]); subconjunto do runtime. */
export interface S3dModelView {
  readonly name: string
  pulse: number
  hover: number
  rotU: number // giro do arrasto
  tiltU: number // inclinação do arrasto
  readonly on: boolean
  readonly cur: { x: number; y: number; s: number; S: number }
  readonly pose: Record<string, number>
}
/** Ajustes aceitos por window.__s3d.set(nome, {...}). */
export type S3dTweak = Partial<Pick<S3dModelView, 'pulse' | 'hover' | 'rotU' | 'tiltU'>>

declare global {
  interface Window {
    /** DeckPlayer montado (slug, go(n), index, ids, scene) */
    __deck?: DeckDebugHandle
    /** só com ?det=1 / ?freeze=1: acesso aos modelos para capturas determinísticas */
    __s3d?: { set: (name: string, v: S3dTweak) => void; models: Readonly<Record<string, S3dModelView>> }
    /** true quando os GLB carregaram e a cena emitiu ready */
    __s3dReady?: boolean
    /** ?freeze=1: frame (@60fps) em que os clips são amostrados ("esfrega" o clip atual) */
    __clipF?: number
    /** ?freeze=1: tempo da cena (s) usado pela flutuação */
    __t3d?: number
    /** só com ?perf: renderer e cena (scripts/perf: renderer.info) */
    __r3d?: { renderer: WebGLRenderer; scene: Scene }
  }
}
