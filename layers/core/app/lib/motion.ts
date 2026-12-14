// Motion 3D: curvas nomeadas, tracks pose-to-pose (keyframes em FRAMES @60fps), springs e avaliação de clips.
// Um clip descreve uma ação (enter | exit | move) de um modelo: canais do corpo + canais por sub-peça.
//
//   clip = { delay?, mirror?, blend?, body: { canal: track }, parts: { peça: { delay?, stagger?, reverse?, pick?, tracks: { canal: track } } } }
//   (pick = índice ou índices dos nós de uma peça `each` que a track afeta; o stagger conta na ordem de todos)
//   track = [[frame, valor, curva?], ...]  (a curva vale para o trecho que CHEGA na chave)  ou  (frame) => valor
//
// Canais do corpo (unidades = fração do tamanho do modelo; graus nas rotações; y positivo = para cima):
//   s (escala 0..1), x, y, sq (squash/stretch com volume preservado, pivô na base), rz (inclinação no pivô da base),
//   rx, ry (giro no centro), o (opacidade), p (progresso do deslocamento entre slides, só no clip move).
// Canais por peça: x, y, z, rx, ry, rz, s, sx (escala só em x: "escrever" linhas), sq, c (colapso: 0 = repouso, 1 = no ponto-âncora da peça).
//
// Camadas: o runtime avalia o CORPO e as PEÇAS de um modelo como camadas separadas. Quando um move interrompe
// uma entrada em andamento, o corpo passa a tocar o move enquanto as peças terminam a cascata da entrada; as
// tracks de peças do move entram por cima como camada aditiva (layer()).

import type { MotionClip, MotionCurve, MotionCurveName, MotionTrack } from '../../types/deck'

export const FPS = 60

/** curva de easing: t∈[0,1] → [0,1] */
export type Ease = (t: number) => number
/** pose plana avaliada: { 'b:s': .., 'b:rz': .., '<pivô>:y': .. } */
export type Pose = Record<string, number>
/** pivôs das peças: { peça: [idPivô, ...] } */
export type Pivots = Record<string, string[]>
/** clip que pode tocar sem estar num ModelMotion (ex. idle.loop) */
export type ClipLike = Pick<MotionClip, 'dur' | 'body' | 'parts'> & Partial<MotionClip>

/** Object.entries de um registro parcial: o TS tipa os valores como V | undefined, mas as chaves presentes nos
 *  clips sempre guardam um valor (mesmo comportamento de Object.entries(o || {})). */
const entries = <V>(o: Partial<Record<string, V>> | undefined): [string, V][] =>
  Object.entries(o || {}) as [string, V][]

/** cubic-bezier(x1, y1, x2, y2) como função t → y (Newton + bisseção, igual ao CSS) */
export function bezier(x1: number, y1: number, x2: number, y2: number): Ease {
  const cx = 3 * x1,
    bx = 3 * (x2 - x1) - cx,
    ax = 1 - cx - bx
  const cy = 3 * y1,
    by = 3 * (y2 - y1) - cy,
    ay = 1 - cy - by
  const X = (t: number) => ((ax * t + bx) * t + cx) * t,
    Y = (t: number) => ((ay * t + by) * t + cy) * t,
    dX = (t: number) => (3 * ax * t + 2 * bx) * t + cx
  return (x: number) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 6; i++) {
      const e = X(t) - x,
        d = dX(t)
      if (Math.abs(e) < 1e-5) return Y(t)
      if (Math.abs(d) < 1e-6) break
      t -= e / d
    }
    let lo = 0,
      hi = 1
    t = x
    for (let i = 0; i < 24; i++) {
      const v = X(t)
      if (Math.abs(v - x) < 1e-5) break
      if (v < x) lo = t
      else hi = t
      t = (lo + hi) / 2
    }
    return Y(t)
  }
}

/** Curvas nomeadas (mesmos nomes do SPEC.md). std/emph = tokens --ease/--ease-emph do CSS do deck. */
export const EASE: Record<MotionCurveName, Ease> = {
  linear: (t) => t,
  hold: (t) => (t < 1 ? 0 : 1), // pose-to-pose "stepped": segura a pose até a chave
  std: bezier(0.2, 0, 0, 1), // --ease: padrão do deck
  emph: bezier(0.05, 0.7, 0.1, 1), // --ease-emph: desaceleração enfática (texto .anim)
  out: bezier(0.22, 1, 0.36, 1), // slow-out forte: chegadas
  in: bezier(0.55, 0, 1, 0.45), // easeInCirc: "paira" e dispara no fim — prefira grav (quedas) / exit (saídas)
  accel: bezier(0.3, 0, 0.8, 0.15), // aceleração enfática (MD3); tardia para saídas (0,15 na metade) — prefira exit
  inOut: bezier(0.65, 0, 0.35, 1), // slow-in/slow-out: antecipações e settles
  sine: bezier(0.37, 0, 0.63, 1), // inOut suave: oscilações pequenas
  back: bezier(0.34, 1.56, 0.64, 1), // overshoot embutido (~10%)
  grav: (t) => t * t, // queda livre (t²): velocidade cresce linear, sem "pairar e teleportar"
  in2: bezier(0.11, 0, 0.5, 0), // quadrática in (easeInQuad): aceleração moderada
  exit: bezier(0.4, 0, 0.9, 0.6), // saídas: arranca cedo e acelera (accel/in demoram demais a sair do lugar)
}

/** Resposta de mola subamortecida, normalizada (0 → 1). zeta = amortecimento, hz = frequência natural. */
export function springCurve(zeta = 0.4, hz = 3): (sec: number) => number {
  const w = 2 * Math.PI * hz,
    wd = w * Math.sqrt(1 - zeta * zeta)
  return (sec: number) => 1 - Math.exp(-zeta * w * sec) * (Math.cos(wd * sec) + ((zeta * w) / wd) * Math.sin(wd * sec))
}

/**
 * Track de settle por mola: parte de `from` no frame f0 e assenta em `to`. Útil para follow-through.
 * Ex.: rz: settle(18, -8, 0, { zeta: .35, hz: 2.4 })
 */
export function settle(
  f0: number,
  from: number,
  to: number,
  { zeta = 0.4, hz = 3 }: { zeta?: number; hz?: number } = {},
): (f: number) => number {
  const c = springCurve(zeta, hz)
  return (f: number) => (f <= f0 ? from : from + (to - from) * c((f - f0) / FPS))
}

/** nomes de curva aceitos nos keyframes (defineDeck avisa sobre nomes desconhecidos) */
export const CURVES = Object.keys(EASE)

const curve = (e: MotionCurve | undefined): Ease => (typeof e === 'function' ? e : EASE[e || 'inOut'] || EASE.inOut)

/** valor de um track no frame f (fora do intervalo: segura a primeira/última chave) */
// (índices dentro de 0..length-1: as asserções ! só dizem ao TS o que o laço já garante)
export function sample(track: MotionTrack, f: number): number {
  if (typeof track === 'function') return track(f)
  if (!track.length) return 0
  if (f <= track[0]![0]) return track[0]![1]
  for (let i = 1; i < track.length; i++) {
    const [f1, v1, e] = track[i]!
    if (f <= f1) {
      const [f0, v0] = track[i - 1]!
      return v0 + (v1 - v0) * curve(e)((f - f0) / Math.max(1e-6, f1 - f0))
    }
  }
  return track[track.length - 1]![1]
}
const trackEnd = (tr: MotionTrack) => (typeof tr === 'function' ? 0 : tr[tr.length - 1]?.[0] || 0)

export const DEF: Readonly<Record<string, number>> = {
  x: 0,
  y: 0,
  z: 0,
  s: 1,
  sx: 1,
  sq: 0,
  rx: 0,
  ry: 0,
  rz: 0,
  o: 1,
  c: 0,
  p: 1,
}
const MIRROR = new Set(['x', 'rz', 'ry'])

/** duração do clip em frames (ignora tracks-função, que devem vir com clip.dur explícito) */
export function clipDur(clip: ClipLike, counts: Record<string, number> = {}): number {
  if (clip.dur) return clip.dur
  let d = 0
  for (const [, tr] of entries(clip.body)) d = Math.max(d, trackEnd(tr))
  for (const [name, p] of entries(clip.parts)) {
    const n = counts[name] || 1
    for (const [, tr] of entries(p.tracks)) d = Math.max(d, trackEnd(tr) + (p.delay || 0) + (p.stagger || 0) * (n - 1))
  }
  return d
}

/** frames até o CORPO assentar (só tracks do corpo; tracks-função ou corpo vazio → clip.dur / clipDur) */
export function bodyDur(clip: ClipLike): number {
  const trs = entries(clip.body).map(([, tr]) => tr)
  if (!trs.length || trs.some((tr) => typeof tr === 'function')) return clip.dur || clipDur(clip)
  return Math.max(...trs.map(trackEnd))
}

/**
 * Avalia o clip no frame f → pose plana { 'b:s': .., 'b:rz': .., '<pivô>:y': .. }.
 * pivots: { peça: [idPivô, ...] } (peças "each" têm um pivô por nó, com stagger). dir < 0 espelha x/ry/rz.
 * which: 'body' | 'parts' avalia só uma das camadas (padrão: as duas).
 */
export function evalClip(
  clip: ClipLike,
  f: number,
  pivots: Pivots,
  dir = 1,
  out: Pose = {},
  which?: 'body' | 'parts',
): Pose {
  const m = dir < 0 && clip.mirror !== false ? -1 : 1
  if (which !== 'parts')
    for (const [ch, tr] of entries(clip.body)) out['b:' + ch] = sample(tr, f) * (MIRROR.has(ch) ? m : 1)
  if (which === 'body') return out
  for (const [name, p] of entries(clip.parts)) {
    const ids = pivots[name]
    if (!ids) continue
    const order = p.reverse ? ids.toReversed() : ids
    const pick = p.pick == null ? null : new Array<number>().concat(p.pick).map((k) => ids[k]) // só alguns nós de uma peça `each`
    order.forEach((id, i) => {
      if (pick && !pick.includes(id)) return
      const fl = f - (p.delay || 0) - (p.stagger || 0) * i
      for (const [ch, tr] of entries(p.tracks)) out[id + ':' + ch] = sample(tr, fl) * (MIRROR.has(ch) ? m : 1)
    })
  }
  return out
}

// (todo canal tem padrão em DEF: a asserção ! só reflete isso)
export const get = (pose: Pose, key: string): number => pose[key] ?? DEF[key.slice(key.lastIndexOf(':') + 1)]!

/** soma aditiva de camadas num canal: escalas (s, sx) multiplicam, o resto soma o desvio do repouso */
export function layer(key: string, base: number, over: number): number {
  const ch = key.slice(key.lastIndexOf(':') + 1)
  return ch === 's' || ch === 'sx' ? base * over : base + over - (DEF[ch] ?? 0)
}

/* ------------------------------------------------------------------ presets do core */
// Usados quando o deck não define motion para o modelo. Personalidade neutra: "pop" com squash discreto.
export const PRESETS = {
  enter: {
    body: {
      s: [
        [0, 0],
        [16, 1.08, 'out'],
        [26, 0.98, 'inOut'],
        [34, 1, 'inOut'],
      ],
      sq: [
        [0, 0.18],
        [12, 0.1, 'out'],
        [18, -0.08, 'inOut'],
        [26, 0.03, 'inOut'],
        [34, 0, 'inOut'],
      ],
      y: [
        [0, -0.12],
        [16, 0.02, 'out'],
        [26, 0, 'inOut'],
      ],
    },
  },
  exit: {
    body: {
      sq: [
        [0, 0],
        [4, -0.1, 'inOut'],
        [14, 0.16, 'exit'],
      ],
      s: [
        [0, 1],
        [4, 1.03, 'inOut'],
        [14, 0, 'exit'],
      ],
      y: [
        [0, 0],
        [4, -0.03, 'inOut'],
        [14, 0.12, 'exit'],
      ],
    },
  },
  move: {
    arc: 0.1, // abaulamento da trajetória (fração da distância percorrida)
    body: {
      // (p com 'std', não 'emph': o emph arranca com inclinação ~14 → ~40% do trajeto no 1º frame = salto visível)
      p: [
        [0, 0],
        [6, -0.025, 'inOut'],
        [30, 1.01, 'std'],
        [38, 1, 'inOut'],
      ],
      sq: [
        [0, 0],
        [6, -0.08, 'inOut'],
        [14, 0.06, 'inOut'],
        [30, -0.05, 'inOut'],
        [38, 0, 'inOut'],
      ],
      // sentido = deslocamento para a direita (espelhado se for para a esquerda): antecipa inclinando para a frente,
      // arranca com o topo "ficando para trás" (drag), freia com o topo seguindo adiante (follow-through)
      rz: [
        [0, 0],
        [6, -2, 'inOut'],
        [14, 5, 'inOut'],
        [28, -4, 'inOut'],
        [38, 1.5, 'inOut'],
        [46, 0, 'inOut'],
      ],
    },
  },
  // prefers-reduced-motion: sem squash, sem arco, sem overshoot — só opacidade e escala curta
  reduced: {
    enter: {
      mirror: false,
      body: {
        o: [
          [0, 0],
          [12, 1, 'std'],
        ],
        s: [
          [0, 0.94],
          [12, 1, 'std'],
        ],
      },
    },
    exit: {
      mirror: false,
      body: {
        o: [
          [0, 1],
          [8, 0, 'std'],
        ],
        s: [
          [0, 1],
          [8, 0.96, 'std'],
        ],
      },
    },
    move: {
      arc: 0,
      body: {
        p: [
          [0, 0],
          [20, 1, 'std'],
        ],
      },
    },
  },
} satisfies Record<'enter' | 'exit' | 'move', MotionClip> & { reduced: Record<'enter' | 'exit' | 'move', MotionClip> }
