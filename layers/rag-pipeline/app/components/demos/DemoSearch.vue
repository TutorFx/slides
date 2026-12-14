<template>
  <div ref="rootEl" class="demo demo-search accent-green" :class="{ rm, snap }" style="width: 100%; height: 100%">
    <div class="top">
      <div class="qbox">
        <span class="ms">search</span>
        <input
          v-model="query"
          class="field"
          type="text"
          :placeholder="t('rag.search.placeholder')"
          spellcheck="false"
          autocomplete="off"
          :aria-label="t('rag.search.queryLabel')"
          @keydown="onKey"
        />
      </div>
      <div class="chips">
        <button
          v-for="q in SUGGESTIONS"
          :key="q"
          class="chip"
          :class="{ on: live && norm(q) === norm(query) }"
          type="button"
          :data-q="q"
          @mousedown.prevent
          @click="pick(q)"
        >
          {{ q }}
        </button>
      </div>
    </div>

    <div
      ref="boardEl"
      class="board"
      :class="{ hovering: hover != null }"
      @pointerover="onOver"
      @pointerleave="setHover(null)"
    >
      <svg
        ref="svgEl"
        class="links"
        :width="BOARD_W"
        :height="BOARD_H"
        :viewBox="`0 0 ${BOARD_W} ${BOARD_H}`"
        aria-hidden="true"
      >
        <g
          v-for="g in links"
          :key="g.key"
          :class="['link', g.side, { top: g.top, hl: g.doc === hover }]"
          :data-doc="g.doc"
          :data-key="g.key"
        >
          <path :d="g.d" />
          <circle r="4" :cx="g.x1" :cy="g.a" />
          <circle r="4" :cx="g.x2" :cy="g.b" />
        </g>
      </svg>
      <section
        v-for="c in COLS"
        :key="c.key"
        :class="['rcol', c.key, `accent-${c.accent}`]"
        :style="c.key === 'f' && live ? { height: fHeight } : null"
      >
        <header class="rhead">
          <div class="rname"><span class="dot" />{{ t(`rag.search.col.${c.key}`) }}</div>
          <div :class="c.key === 'f' ? 'rsub mono' : 'rsub'">
            <template v-for="(p, i) in subs[c.key]" :key="i"
              ><span v-if="p.span" :class="p.cls">{{ p.t }}</span><template v-else>{{ p.t }}</template></template
            >
          </div>
        </header>
        <div
          :ref="
            (el) => {
              if (el) listEls[c.key] = el
            }
          "
          class="list"
        >
          <div
            v-for="e in shown[c.key]"
            :key="e.doc"
            class="item"
            :class="{ first: e.rank === 1, hl: e.doc === hover }"
            :data-doc="e.doc"
          >
            <span class="rk">{{ e.rank }}</span>
            <div class="body">
              <div class="name">{{ DOCS[e.doc]!.short }}</div>
              <div class="meter">
                <div class="track">
                  <div class="fills">
                    <template v-if="c.key === 'f'">
                      <div class="fill fv" :style="fStyle(e).fv" />
                      <div class="fill fl" :style="fStyle(e).fl" />
                    </template>
                    <div
                      v-else
                      class="fill"
                      :style="{ width: pct(e.score / (c.key === 'v' ? 1 : res.lexical[0]?.score || 1)) }"
                    />
                  </div>
                </div>
                <span class="val">{{ c.key === 'f' ? nf4.format(e.score) : nf2.format(e.score) }}</span>
              </div>
            </div>
          </div>
        </div>
        <div
          :ref="
            (el) => {
              if (el) noneEls[c.key] = el
            }
          "
          class="none"
          :class="{ hidden: !notes[c.key] }"
        >
          {{ notes[c.key] }}
        </div>
      </section>
    </div>

    <div ref="insightEl" class="insight" aria-live="polite">
      <span class="ms">{{ iv.icon }}</span>
      <div class="itext">
        <template v-if="!iv.title"
          ><template v-for="(p, i) in iv.segs" :key="i"
            ><b v-if="p.k" :class="`k-${p.k}`">{{ p.t }}</b><template v-else>{{ p.t }}</template></template
          ></template
        ><template v-else
          >{{ iv.title
          }}<span class="fx"
            ><template v-for="(p, i) in iv.parts" :key="i"
              >{{ i ? ' + ' : '' }}<span :class="`k-${p.k}`">{{ p.t }}</span></template
            >
            = <b>{{ iv.score }}</b></span
          ><span v-if="iv.miss" class="miss">{{ iv.miss }}</span></template
        >
      </div>
    </div>
    <div class="cap">{{ t('rag.search.cap', { n: DOCS.length }) }}</div>
  </div>
</template>

<script setup lang="ts">
// Demo · Busca híbrida — vetorial + léxica (BM25), fundidas com Reciprocal Rank Fusion.
// UI declarativa; a lógica pura (embed, bm25Scores, rrf, search, insight) vive em ../../lib/logic/search.ts.
import type { ComponentPublicInstance } from 'vue'
import type { DemoCtx, DemoExposed } from '#layers/core/types/deck'
import type { FusedDoc, RankedDoc, SearchResult } from '../../lib/logic/search'
import { DOCS, SUGGESTIONS, K_RRF, COS_MIN, search, insight, words, norm } from '../../lib/logic/search'

const props = defineProps<{ ctx: DemoCtx }>()
const ctx = props.ctx
const { t, locale } = useI18n()
const rm = !!ctx.reducedMotion

/** colunas: vetorial · fusão · léxica */
type ColKey = 'v' | 'f' | 'l'
type Shown = { v: RankedDoc[]; f: FusedDoc[]; l: RankedDoc[] }
/** linha entre a lista de entrada (side) e a fusão; a/b = y das pontas (texto, como vai no path) */
interface Link {
  key: string
  side: 'v' | 'l'
  doc: number
  d: string
  x1: number
  a: string
  x2: number
  b: string
  top: boolean
}
interface SubSeg {
  t: string
  span?: boolean
  cls?: string
}
interface RichSeg {
  k?: string
  t: string
}
interface Insight {
  icon: string
  segs?: RichSeg[]
  title?: string
  parts?: RichSeg[]
  score?: string
  miss?: string | null
}
type Timer = ReturnType<typeof setTimeout> | 0
type ElRef = Element | ComponentPublicInstance
// refs de função em <div> nativos e seus filhos .item (data-doc): sempre HTMLElement
const asEl = (r: ElRef | undefined) => r as HTMLElement | undefined
const docOf = (el: Element) => Number((el as HTMLElement).dataset.doc)

const TOP = 5
const DEFAULT_Q = 'erro 504 na api'
const BOARD_W = 1680,
  BOARD_H = 452
// colunas (px do board): vetorial 0–430 · fusão 610–1070 · léxica 1250–1680
const COLS: { key: ColKey; accent: string }[] = [
  { key: 'v', accent: 'blue' },
  { key: 'f', accent: 'green' },
  { key: 'l', accent: 'red' },
] // nomes em rag.search.col.<key>
const LINK_X: Record<'v' | 'l', [number, number]> = { v: [444, 596], l: [1236, 1084] } // [lado da lista de entrada, lado da fusão]
const EASE = 'cubic-bezier(.2, 0, 0, 1)'
const EASE_EMPH = 'cubic-bezier(.05, .7, .1, 1)'
const fmt = (d: number) =>
  computed(() => new Intl.NumberFormat(locale.value, { minimumFractionDigits: d, maximumFractionDigits: d }))
const nf2 = fmt(2),
  nf4 = fmt(4)
const pct = (x: number) => `${(Math.max(0, Math.min(1, x)) * 100).toFixed(2)}%`

/* ---- estado */
const rootEl = ref<HTMLElement | null>(null),
  boardEl = ref<HTMLElement | null>(null),
  svgEl = ref<SVGSVGElement | null>(null),
  insightEl = ref<HTMLElement | null>(null)
const listEls: Partial<Record<ColKey, ElRef>> = {},
  noneEls: Partial<Record<ColKey, ElRef>> = {}
const query = ref(DEFAULT_Q)
const res = shallowRef(search(DEFAULT_Q))
const pick5 = (r: SearchResult): Shown => ({
  v: r.vector.slice(0, TOP),
  f: r.fused.slice(0, TOP),
  l: r.lexical.slice(0, TOP),
})
const shown = shallowRef(pick5(res.value)) // já no 1º render (sem transição de altura do painel)
const hover = ref<number | null>(null)
const snap = ref(false)
// como na versão original, chips 'on' e altura do painel da fusão só entram depois do 1º cálculo de estilo (transição inicial)
const live = ref(false)
const links = shallowRef<Link[]>([]) // [{key, side, doc, d, x1, a, x2, b, top}] na ordem de criação (= ordem no SVG)

let raf = 0,
  until = 0,
  settleT: Timer = 0,
  snapT: Timer = 0,
  introT: Timer = 0,
  fadeLinks = false
let intro: Animation[] = [],
  introSeq = 0
const lateKeys = new Set<string>() // linhas novas que ainda vão receber .top
let enteredAt = -Infinity

/* ---- derivados */
function noteText(key: ColKey, total: number) {
  const r = res.value
  if (!words(r.query).length || total >= TOP) return ''
  if (!total)
    return key === 'v'
      ? t('rag.search.note.vNone', { min: nf2.value.format(COS_MIN) })
      : key === 'l'
        ? t('rag.search.note.lNone')
        : t('rag.search.note.fNone')
  return t('rag.search.note.rest', { n: DOCS.length - total })
}
const notes = computed(() => ({
  v: noteText('v', res.value.vector.length),
  f: noteText('f', res.value.fused.length),
  l: noteText('l', res.value.lexical.length),
}))
// o painel da fusão acompanha a coluna mais longa (sem metade vazia com poucos resultados)
const fHeight = computed(() => {
  const rows = Math.max(...COLS.map(({ key }) => shown.value[key].length + (notes.value[key] ? 1 : 0)))
  return `${18 + 70 + Math.max(3, rows) * 70 + 16}px`
})
const subs = computed((): Record<ColKey, SubSeg[]> => {
  const qt = res.value.terms
  return {
    v: [{ t: t('rag.search.sub.v', { min: nf2.value.format(COS_MIN) }) }],
    f: [{ t: `Σ 1/(${K_RRF} + rank)` }],
    l: [
      { t: t('rag.search.sub.terms') },
      ...(qt.length
        ? qt.flatMap((x, i) => [...(i ? [{ t: ' · ' }] : []), { span: true, cls: x.hit ? 'hit' : '', t: x.t }])
        : [{ t: t('rag.search.sub.noTerms') }]),
    ],
  }
})
// barra empilhada: contribuição vetorial (azul) + léxica (vermelho); cheia = 1º nas duas listas
function fStyle(e: RankedDoc & Partial<Pick<FusedDoc, 'vPart' | 'lPart'>>) {
  const max = 2 / (res.value.k + 1)
  const a = ((e.vPart || 0) / max) * 100,
    b = ((e.lPart || 0) / max) * 100
  return {
    fv: { width: `${a.toFixed(2)}%` },
    fl: {
      left: a ? `calc(${a.toFixed(2)}% + 2px)` : '0%',
      width: a && b ? `calc(${b.toFixed(2)}% - 2px)` : `${b.toFixed(2)}%`,
    },
  }
}
// [v:…] [l:…] [f:…] → segmentos destacados na cor da coluna
const richText = (markup: string) =>
  markup
    .split(/(\[[vlf]:[^\]]*\])/g)
    .filter(Boolean)
    .map((p): RichSeg => {
      const m = /^\[([vlf]):([^\]]*)\]$/.exec(p)
      return m ? { k: m[1]!, t: m[2]! } : { t: p }
    })
const insightText = (r: SearchResult) => {
  const m = insight(r)
  return t(`rag.search.insight.${m.key}`, { min: nf2.value.format(COS_MIN), ...m.params })
}
const iv = computed((): Insight => {
  const r = res.value,
    doc = hover.value
  const e = doc != null ? r.fused.find((x) => x.doc === doc) : null
  if (!e) return { icon: 'lightbulb', segs: richText(insightText(r)) }
  const parts: RichSeg[] = []
  if (e.vRank) parts.push({ k: 'v', t: `1/(${r.k}+${e.vRank})` })
  if (e.lRank) parts.push({ k: 'l', t: `1/(${r.k}+${e.lRank})` })
  return {
    icon: 'functions',
    title: DOCS[e.doc]!.title,
    parts,
    score: nf4.value.format(e.score),
    miss: !e.vRank ? t('rag.search.miss.v') : !e.lRank ? t('rag.search.miss.l') : null,
  }
})

/* ---- util de DOM */
const scaleNow = () => {
  const root = rootEl.value
  const r = root?.getBoundingClientRect()
  return r?.width && root!.offsetWidth ? r.width / root!.offsetWidth : ctx.scale ? ctx.scale() : 1
}
const itemsOf = (key: ColKey) =>
  new Map([...(asEl(listEls[key])?.children || [])].map((el) => [docOf(el), el as HTMLElement]))

/* ---- linhas entre colunas */
// visual=true: posição na tela (inclui o transform do FLIP) — só no loop de acompanhamento.
// visual=false: posição de layout (offsetTop; .rcol tem top 0 no board) — estado final exato.
function drawLines(visual = false) {
  const board = boardEl.value
  if (!board || !board.offsetWidth) return false // fora de layout: enter() redesenha
  let yOf = (el: HTMLElement) => el.offsetTop + el.offsetHeight / 2
  if (visual) {
    const br = board.getBoundingClientRect()
    if (!br.width) return false
    const sc = br.width / board.offsetWidth
    yOf = (el: HTMLElement) => {
      const r = el.getBoundingClientRect()
      return (r.top + r.height / 2 - br.top) / sc
    }
  }
  const items = { v: itemsOf('v'), f: itemsOf('f'), l: itemsOf('l') }
  const prev = new Set(links.value.map((g) => g.key))
  const next = new Map<string, Link>(),
    fresh: string[] = [],
    lateTop: string[] = []
  const topDoc = shown.value.f[0]?.doc
  for (const e of shown.value.f) {
    const fEl = items.f.get(e.doc)
    if (!fEl) continue
    const yF = yOf(fEl)
    for (const side of ['v', 'l'] as const) {
      const el = items[side].get(e.doc)
      if (!el) continue
      const key = side + e.doc
      const [x1, x2] = LINK_X[side],
        xm = (x1 + x2) / 2,
        a = yOf(el).toFixed(1),
        b = yF.toFixed(1)
      // linha nova nasce sem .top e o recebe depois de ter estilo (como na versão original: transição .5 → 1)
      const top = e.doc === topDoc,
        late = top && (!prev.has(key) || lateKeys.has(key))
      next.set(key, {
        key,
        side,
        doc: e.doc,
        d: `M${x1} ${a} C${xm} ${a} ${xm} ${b} ${x2} ${b}`,
        x1,
        a,
        x2,
        b,
        top: top && !late,
      })
      if (late && !lateKeys.has(key)) {
        lateKeys.add(key)
        lateTop.push(key)
      }
      if (!prev.has(key) && fadeLinks) fresh.push(key)
    }
  }
  // ordem do SVG: as que já existiam mantêm a posição; as novas entram no fim
  links.value = [
    ...links.value.filter((g) => next.has(g.key)).map((g) => next.get(g.key)!),
    ...[...next.values()].filter((g) => !prev.has(g.key)),
  ]
  if (lateTop.length) {
    afterLinks.push(() => {
      for (const key of lateTop) {
        const el = svgEl.value?.querySelector(`g[data-key="${key}"]`)
        if (el) void getComputedStyle(el).opacity
        lateKeys.delete(key)
      }
      links.value = links.value.map((g) =>
        lateTop.includes(g.key) && g.doc === shown.value.f[0]?.doc ? { ...g, top: true } : g,
      )
    })
  }
  if (fresh.length) {
    afterLinks.push(() => {
      for (const key of fresh) {
        const el = svgEl.value?.querySelector(`g[data-key="${key}"]`)
        el?.animate([{ opacity: 0 }, {}], { duration: 320, delay: 120, easing: EASE, fill: 'backwards' })
      }
    })
  }
  return true
}
// trabalho que precisa dos <g> já no DOM (roda depois do patch das linhas)
let afterLinks: (() => void)[] = []
watch(
  links,
  () => {
    const jobs = afterLinks
    afterLinks = []
    for (const f of jobs) f()
  },
  { flush: 'post' },
)
// acompanha os itens enquanto o FLIP os move
function track(ms: number) {
  until = Math.max(until, performance.now() + ms)
  if (!raf) {
    const step = () => {
      drawLines(true)
      raf = performance.now() < until ? requestAnimationFrame(step) : 0
    }
    raf = requestAnimationFrame(step)
  }
}

function setHover(doc: number | null) {
  if (doc === hover.value) return
  hover.value = doc
}
function onOver(e: Event) {
  const tg = e.target as Element // alvo de pointerover; o teste de closest cobre nós sem ele
  const it = tg.closest ? tg.closest('.item') : null
  setHover(it ? docOf(it) : null)
}

/* ---- render: aplica `res` às colunas */
function render(animate: boolean) {
  cancelIntro()
  // nos primeiros 300 ms após enter() a troca é aplicada sem animação (nada a "reordenar" ainda)
  const snapNow = animate && !rm && performance.now() - enteredAt < 300
  const anim = animate && !rm && !snapNow
  if (snapNow) snap.value = true
  const next = pick5(res.value)
  if (hover.value != null && !COLS.some((c) => next[c.key].some((e) => e.doc === hover.value))) setHover(null)
  const scale = anim ? scaleNow() : 1
  // FLIP: posições antes da troca
  const first: Partial<Record<ColKey, Map<number, DOMRect>>> = {},
    had: Partial<Record<ColKey, Set<number>>> = {}
  for (const { key } of COLS) {
    const items = itemsOf(key)
    had[key] = new Set(items.keys())
    if (anim) first[key] = new Map([...items].map(([doc, el]) => [doc, el.getBoundingClientRect()]))
  }
  clearTimeout(settleT)
  pending = { anim, snapNow, scale, first, had }
  shown.value = next // → watcher pós-flush abaixo (DOM já atualizado)
}
let pending: {
  anim: boolean
  snapNow: boolean
  scale: number
  first: Partial<Record<ColKey, Map<number, DOMRect>>>
  had: Partial<Record<ColKey, Set<number>>>
} | null = null
watch(
  shown,
  () => {
    if (!pending) return
    const { anim, snapNow, scale, first, had } = pending
    pending = null
    for (const { key } of COLS) {
      const list = asEl(listEls[key])
      if (!list) continue
      // como o replaceChildren da versão original: itens reinseridos começam sem estilo anterior (sem transição de largura)
      if (anim) list.replaceChildren(...list.childNodes) // mesmos nós, mesma ordem (inclui as âncoras do v-for)
      if (!anim) continue
      for (const el of list.children) {
        const doc = docOf(el),
          a = first[key]!.get(doc) // anim ⇒ first medido para todas as colunas
        if (!a) continue
        const b = el.getBoundingClientRect()
        const dx = (a.left - b.left) / scale,
          dy = (a.top - b.top) / scale
        if (dx || dy)
          el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
            duration: 560,
            easing: EASE,
          })
      }
      for (const el of list.children) {
        if (had[key]!.has(docOf(el))) continue
        el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: 140, easing: EASE, fill: 'backwards' })
        el.querySelector('.fills')!.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)' }], {
          duration: 560,
          delay: 180,
          easing: EASE_EMPH,
          fill: 'backwards',
        })
      }
    }
    fadeLinks = anim
    drawLines(anim) // animando: parte das posições antigas e acompanha o FLIP
    if (anim) track(620)
    if (anim) {
      settleT = setTimeout(() => {
        fadeLinks = false
        // garante o estado final mesmo se o navegador pulou quadros (no-op quando já terminou)
        for (const a of rootEl.value?.getAnimations({ subtree: true }) || []) a.finish()
        drawLines()
      }, 800)
    } else fadeLinks = false
    if (snapNow) {
      void rootEl.value?.offsetWidth // estilos finais calculados já sem transição
      clearTimeout(snapT)
      snapT = setTimeout(() => {
        snap.value = false
      }, 60)
    }
  },
  { flush: 'post' },
)

function update(animate: boolean) {
  res.value = search(query.value)
  render(animate)
}

/* ---- intro */
function cancelIntro() {
  introSeq++
  clearTimeout(introT)
  for (const a of intro) a.cancel()
  intro = []
}
function playIntro() {
  cancelIntro()
  if (rm) return
  const add = (a: Animation) => {
    intro.push(a)
    return a
  }
  const base: Record<ColKey, number> = { v: 0, l: 0, f: 720 } // entradas primeiro; a fusão chega com as linhas
  for (const { key } of COLS) {
    ;[...(asEl(listEls[key])?.children || [])].forEach((el, i) => {
      const d = base[key] + i * 70
      add(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: d, easing: EASE, fill: 'backwards' }))
      add(
        el.querySelector('.fills')!.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)' }], {
          duration: 600,
          delay: d + 60,
          easing: EASE_EMPH,
          fill: 'backwards',
        }),
      )
    })
    if (noneEls[key])
      add(
        asEl(noneEls[key])!.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 300,
          delay: base[key] + 380,
          easing: EASE,
          fill: 'backwards',
        }),
      )
  }
  let i = 0
  for (const g of svgEl.value?.querySelectorAll('g.link') || []) {
    // cada g.link tem 1 path + 2 circle (template)
    const [path, c1, c2] = [g.querySelector('path'), ...g.querySelectorAll('circle')] as [
      SVGPathElement,
      SVGCircleElement,
      SVGCircleElement,
    ]
    const len = path.getTotalLength()
    const d = 380 + i++ * 50
    path.style.strokeDasharray = `${len}px`
    const a = add(
      path.animate([{ strokeDashoffset: `${len}px` }, { strokeDashoffset: '0px' }], {
        duration: 560,
        delay: d,
        easing: EASE,
        fill: 'backwards',
      }),
    )
    const clear = () => {
      path.style.strokeDasharray = ''
    }
    a.onfinish = clear
    a.oncancel = clear
    add(c1.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: d, fill: 'backwards' }))
    add(c2.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: d + 500, fill: 'backwards' }))
  }
  if (insightEl.value) {
    add(
      insightEl.value.animate(
        [
          { opacity: 0, transform: 'translateY(8px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 420, delay: 1150, easing: EASE, fill: 'backwards' },
      ),
    )
  }
  introT = setTimeout(() => {
    for (const a of intro) a.finish()
    intro = []
  }, 1700)
}

/* ---- eventos */
watch(query, () => update(true), { flush: 'sync' }) // 'input' do campo (v-model)
function pick(q: string) {
  if (query.value !== q) query.value = q
  else update(true)
  ctx.pulse()
}
function onKey(e: KeyboardEvent) {
  const field = e.target as HTMLInputElement
  if (e.key === 'Enter') {
    ctx.pulse()
    field.blur()
  } else if (e.key === 'Escape') field.blur()
}

onMounted(() => {
  rootEl.value?.getBoundingClientRect()
  live.value = true
  render(false)
}) // estado inicial completo, já com as linhas
onBeforeUnmount(() => leave())

function enter() {
  enteredAt = performance.now()
  setHover(null)
  const seq = ++introSeq
  const go = () => {
    if (seq === introSeq) playIntro()
  }
  if (drawLines()) afterLinks.push(go) // linhas já no DOM com as posições finais
  else go()
}
function leave() {
  cancelIntro()
  cancelAnimationFrame(raf)
  raf = 0
  clearTimeout(settleT)
  clearTimeout(snapT)
  snap.value = false
  setHover(null)
}
defineExpose({ enter, leave } satisfies DemoExposed)
</script>

<style>
.demo-search .top {
  position: absolute;
  left: 0;
  top: 0;
  width: 1680px;
}
.demo-search .qbox {
  position: relative;
  width: 1070px;
}
.demo-search .qbox > .ms {
  position: absolute;
  left: 20px;
  top: 18px;
  font-size: 28px;
  color: var(--muted);
  pointer-events: none;
}
.demo-search .qbox > .field {
  padding-left: 62px;
}
.demo-search .qbox > .field:focus {
  padding-left: 61px;
}
.demo-search .chips {
  display: flex;
  gap: 12px;
  margin-top: 16px;
}

.demo-search .board {
  position: absolute;
  left: 0;
  top: 172px;
  width: 1680px;
  height: 452px;
}
.demo-search .links {
  position: absolute;
  left: 0;
  top: 0;
  overflow: visible;
  pointer-events: none;
}
.demo-search .rcol {
  position: absolute;
  top: 0;
  height: 452px;
  width: 430px;
  padding-top: 18px;
}
.demo-search .rcol.v {
  left: 0;
}
.demo-search .rcol.f {
  left: 610px;
  width: 460px;
  padding: 18px 20px 0;
  background: var(--accent-soft);
  border-radius: var(--r-l);
  transition: height var(--dur) var(--ease);
}
.demo-search .rcol.l {
  left: 1250px;
}
.demo-search .rhead {
  height: 60px;
  margin-bottom: 10px;
}
.demo-search .rname {
  display: flex;
  align-items: center;
  gap: 12px;
  font: 500 24px/30px var(--font);
  color: var(--accent-text);
}
.demo-search .rsub {
  margin-top: 4px;
  padding-left: 24px;
  font: 400 18px/24px var(--font);
  color: var(--faint);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.demo-search .rsub.mono {
  font-family: var(--mono);
}
.demo-search .rsub .hit {
  color: var(--accent-text);
  font-weight: 500;
}

.demo-search .list {
  display: flex;
  flex-direction: column;
}
.demo-search .item {
  height: 70px;
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr);
  column-gap: 14px;
  align-items: center;
  transition: opacity var(--dur-s) var(--ease);
}
.demo-search .rk {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--accent-soft);
  color: var(--accent-text);
  font: 500 19px/1 var(--font);
  font-variant-numeric: tabular-nums;
}
.demo-search .rcol.f .rk {
  background: #fff;
}
.demo-search .rcol.f .item.first .rk {
  background: var(--accent-strong);
  color: var(--on-accent);
}
.demo-search .name {
  font: 400 24px/30px var(--font);
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.demo-search .meter {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 6px;
}
.demo-search .track {
  position: relative;
  flex: 1 1 auto;
  height: 8px;
  border-radius: 4px;
  background: var(--accent-soft);
  overflow: hidden;
}
.demo-search .rcol.f .track {
  background: #fff;
}
.demo-search .fills {
  position: absolute;
  inset: 0;
}
.demo-search .fill {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 0;
  border-radius: 4px;
  background: var(--accent);
  transition:
    width var(--dur-l) var(--ease),
    left var(--dur-l) var(--ease);
}
.demo-search .fill.fv {
  background: var(--blue);
}
.demo-search .fill.fl {
  background: var(--red);
}
.demo-search .val {
  flex: none;
  width: 70px;
  text-align: right;
  font: 400 18px/20px var(--mono);
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
.demo-search .none {
  height: 70px;
  display: flex;
  align-items: center;
  padding-left: 50px;
  font: 400 18px/1.3 var(--font);
  color: var(--faint);
  white-space: nowrap;
}

.demo-search .link {
  opacity: 0.5;
  transition: opacity var(--dur-s) var(--ease);
}
.demo-search .link path {
  fill: none;
  stroke-width: 2;
  stroke-linecap: round;
  transition: stroke-width var(--dur-s) var(--ease);
}
.demo-search .link circle {
  stroke: #fff;
  stroke-width: 2;
}
.demo-search .link.v path {
  stroke: var(--blue);
}
.demo-search .link.v circle {
  fill: var(--blue);
}
.demo-search .link.l path {
  stroke: var(--red);
}
.demo-search .link.l circle {
  fill: var(--red);
}
.demo-search .link.top {
  opacity: 1;
}
.demo-search .board.hovering .link {
  opacity: 0.1;
}
.demo-search .board.hovering .link.hl {
  opacity: 1;
}
.demo-search .board.hovering .link.hl path {
  stroke-width: 3;
}
.demo-search .board.hovering .item {
  opacity: 0.28;
}
.demo-search .board.hovering .item.hl {
  opacity: 1;
}

.demo-search .insight {
  position: absolute;
  left: 0;
  top: 648px;
  width: 1680px;
  display: flex;
  align-items: center;
  gap: 14px;
  font: 400 26px/36px var(--font);
  color: var(--ink-2);
  white-space: nowrap;
}
.demo-search .insight > .ms {
  font-size: 30px;
  color: var(--accent-text);
}
.demo-search .itext b {
  font-weight: 500;
}
.demo-search .k-v {
  color: var(--blue-700);
}
.demo-search .k-l {
  color: var(--red-700);
}
.demo-search .k-f {
  color: var(--green-700);
}
.demo-search .fx {
  margin-left: 20px;
  font: 400 24px/36px var(--mono);
  color: var(--ink-2);
}
.demo-search .fx b {
  font-weight: 500;
  color: var(--ink);
}
.demo-search .miss {
  margin-left: 20px;
  font-size: 20px;
  color: var(--faint);
}
.demo-search .cap {
  position: absolute;
  right: 0;
  bottom: 0;
  font: 400 18px/24px var(--font);
  color: var(--faint);
}
.demo-search.rm *,
.demo-search.snap * {
  transition: none !important;
}
</style>
