/**
 * Contrato de uma apresentação. Cada layer exporta `export default defineDeck({...})` em app/deck.ts.
 * Tipos completos em layers/core/types/deck.d.ts:
 *  - slug: nome da pasta da layer = rota /<slug>; title: título da aba; footer?: rodapé (padrão: title)
 *  - slides: { id, type: 'title'|'agenda'|'divider'|'concept'|'demo'|'summary'|'end'|'custom', ...campos do tipo }
 *  - chromeless?: ids sem rodapé/numeração
 *  - demos?: { [id]: { meta: { accent, eyebrow, title }, component: () => import('...vue') } }
 *  - scene?: { base, models, orientation?, noShadow?, layout: { [slideId]: { [modelo]: [x, y, tamanho, { delay }?] } },
 *              motion?: { $stagger?, $enterAfterExit?, $moveAfterExit?, [modelo]: { parts?, enter?, exit?, move? } } }
 */

import type { Deck, DeckInput, DeckMotion, MotionClip, MotionTrack } from '../../types/deck'
import { CURVES } from '../lib/motion'

const TYPES = new Set<string>(['title', 'agenda', 'divider', 'concept', 'demo', 'summary', 'end', 'custom'])

type Warn = (m: string) => void
const CLIP_KINDS: ('enter' | 'exit' | 'move')[] = ['enter', 'exit', 'move']

/** Checagens leves só em dev: avisa no console, nunca quebra a apresentação. */
function check(d: Deck) {
  const w: Warn = (m) => console.warn(`[defineDeck:${d.slug}] ${m}`)
  const ids = new Set<string>()
  for (const s of d.slides || []) {
    if (!s?.id) {
      w(`slide sem id (type ${s?.type})`)
      continue
    }
    if (ids.has(s.id)) w(`id de slide duplicado: "${s.id}"`)
    ids.add(s.id)
    if (!TYPES.has(s.type)) w(`slide "${s.id}": tipo desconhecido "${s.type}"`)
    if (s.type === 'demo' && !d.demos[s.demo]) w(`slide "${s.id}": demo "${s.demo}" não existe em demos`)
    if (s.type === 'custom' && !s.component) w(`slide "${s.id}": type custom sem component`)
  }
  const refs = (list: string[], what: string) =>
    list.forEach((id) => id && !ids.has(id) && w(`${what} aponta para slide inexistente "${id}"`))
  refs(d.chromeless, 'chromeless')
  for (const s of d.slides || []) {
    if (s.type === 'agenda')
      refs(
        (s.cols || []).map((c) => c.go),
        `agenda "${s.id}" (go)`,
      )
    if (s.type === 'summary')
      refs(
        (s.flow || []).map((f) => f.target),
        `summary "${s.id}" (target)`,
      )
  }
  if (d.scene) {
    const models = new Set(d.scene.models)
    for (const [sid, placed] of Object.entries(d.scene.layout || {})) {
      if (!ids.has(sid)) w(`scene.layout: slide inexistente "${sid}"`)
      for (const [m, v] of Object.entries(placed)) {
        if (!models.has(m)) w(`scene.layout["${sid}"]: modelo "${m}" fora de scene.models`)
        if (v?.[3] != null && typeof v[3]?.delay !== 'number')
          w(`scene.layout["${sid}"].${m}: 4º elemento deve ser { delay: frames }`)
      }
    }
    checkMotion(d.scene.motion, models, w)
  }
}

/** motion: modelo fora de scene.models, peça não declarada, curva desconhecida, keyframes fora de ordem (clips e idle) */
function checkMotion(motion: DeckMotion | undefined, models: Set<string>, w: Warn) {
  const curves = new Set(CURVES)
  for (const [name, mo] of Object.entries(motion || {})) {
    if (name.startsWith('$')) {
      if (typeof mo !== 'number') w(`scene.motion.${name}: esperado número`)
      continue
    }
    if (!models.has(name)) w(`scene.motion: modelo "${name}" fora de scene.models`)
    if (!mo || typeof mo !== 'object') continue
    const clips: [kind: string, clip: Partial<MotionClip> | undefined, at: string][] = CLIP_KINDS.map((k) => [
      k,
      mo[k],
      `scene.motion.${name}.${k}`,
    ])
    if (mo.idle?.loop) clips.push(['loop', mo.idle.loop, `scene.motion.${name}.idle.loop`])
    ;(mo.idle?.beats || []).forEach((b, i) => clips.push(['beat', b, `scene.motion.${name}.idle.beats[${i}]`]))
    const ev = mo.idle?.every
    if (ev && !(Array.isArray(ev) && ev.length === 2 && ev[0] > 0 && ev[1] >= ev[0]))
      w(`scene.motion.${name}.idle.every: esperado [min, max] em segundos`)
    for (const [, clip, at] of clips) {
      if (!clip) continue
      const track = (tr: MotionTrack | undefined, where: string): void => {
        if (typeof tr === 'function') {
          if (!clip.dur) w(`${where}: track-função sem dur no clip (a duração não é inferida)`)
          return
        }
        if (!Array.isArray(tr)) return w(`${where}: track deve ser [[frame, valor, curva?], ...] ou função`)
        tr.forEach((k, i) => {
          if (!Array.isArray(k) || typeof k[0] !== 'number' || typeof k[1] !== 'number')
            return w(`${where}[${i}]: keyframe deve ser [frame, valor, curva?]`)
          const prev = tr[i - 1]
          if (i && prev && k[0] < prev[0])
            w(`${where}[${i}]: frame ${k[0]} antes do anterior (${prev[0]}): keyframes fora de ordem`)
          if (typeof k[2] === 'string' && !curves.has(k[2]))
            w(`${where}[${i}]: curva desconhecida "${k[2]}" (use ${CURVES.join(', ')})`)
        })
      }
      for (const [ch, tr] of Object.entries(clip.body || {})) track(tr, `${at}.body.${ch}`)
      if (
        Array.isArray(clip.body?.p) &&
        clip.body.p.some((k, i, p) => i && k[2] === 'emph' && Math.abs(k[1] - p[i - 1]![1]) > 0.3)
      )
        w(`${at}.body.p: curva 'emph' num trecho longo do deslocamento arranca ~40% no 1º frame (salto); prefira 'std'`)
      for (const [pn, p] of Object.entries(clip.parts || {})) {
        if (!mo.parts?.[pn]) w(`${at}.parts.${pn}: peça não declarada em scene.motion.${name}.parts`)
        for (const [ch, tr] of Object.entries(p?.tracks || {})) track(tr, `${at}.parts.${pn}.${ch}`)
      }
    }
  }
}

export function defineDeck(deck: DeckInput): Deck {
  if (!deck?.slug) throw new Error('defineDeck: slug obrigatório')
  const d: Deck = {
    demos: {},
    chromeless: [],
    footer: deck.title,
    ...deck,
    scene: deck.scene ? { orientation: {}, noShadow: null, ...deck.scene } : null,
  }
  if (import.meta.dev) check(d)
  return d
}
