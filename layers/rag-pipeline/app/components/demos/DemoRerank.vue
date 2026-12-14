<template>
  <div class="demo demo-rerank accent-blue" style="width: 100%; height: 100%">
    <div ref="wrap" class="rr" :class="{ on: view.mode === 'ce', rm, nt }">
      <div class="rr-main">
        <div class="rr-top">
          <div class="rr-query"><span class="ms">search</span><span class="rr-qtext">{{ QUERY }}</span></div>
          <button class="btn btn-run" type="button" :data-state="view.mode" @click="toggle">
            <span class="ms">{{ view.mode === 'ce' ? 'undo' : 'swap_vert' }}</span>
            <span>{{ view.mode === 'ce' ? t('rag.rerank.btn.original') : t('rag.rerank.btn.apply') }}</span>
          </button>
        </div>

        <div class="rr-metrics">
          <div class="rr-metric good">
            <span class="rr-mlabel">{{ t('rag.rerank.metric.precision') }}</span>
            <span class="rr-mfrom">{{ base.precision }}%<span class="ms">arrow_forward</span></span>
            <span class="rr-mval"><span>{{ counters.prec.text }}</span></span>
          </div>
          <div class="rr-metric good">
            <span class="rr-mlabel">{{ t('rag.rerank.metric.relevant') }}</span>
            <span class="rr-mfrom">{{ base.relevant }}<span class="ms">arrow_forward</span></span>
            <span class="rr-mval"><span>{{ counters.rel.text }}</span></span>
          </div>
          <div class="rr-metric cost">
            <span class="rr-mlabel">{{ t('rag.rerank.metric.latency') }}</span>
            <span class="rr-mval">+<span>{{ counters.lat.text }}</span></span>
          </div>
        </div>

        <div class="rr-headrow">
          <span />
          <div class="rr-cols">
            <span><span ref="listHeadEl" class="rr-h">{{ t(texts.listHead) }}</span></span>
            <span />
            <span class="rr-h">{{ t('rag.rerank.head.relevance') }}</span>
            <span><span ref="scoreHeadEl" class="rr-h">{{ t(texts.scoreHead) }}</span></span>
          </div>
        </div>

        <div ref="listEl" class="rr-list">
          <div
            v-for="(c, i) in CANDIDATES"
            :key="'slot' + i"
            class="rr-slot"
            :class="{ ctx: i < CONTEXT_K }"
            :style="{ gridRow: String(slotRow(i)) }"
          >
            {{ i + 1 }}
          </div>
          <div class="rr-cut"><span class="ms">arrow_upward</span>{{ t('rag.rerank.cut', { k: CONTEXT_K }) }}</div>
          <div
            v-for="c in CANDIDATES"
            :key="c.id"
            :ref="(el) => setRow(c.id, el)"
            class="rr-row rr-cols"
            :data-id="c.id"
            :style="{ gridRow: String(slotRow(view.pos[c.id]!)), zIndex: view.moves[c.id]! > 0 ? '2' : '1' }"
          >
            <div class="rr-title">{{ c.title }}</div>
            <div class="rr-move" :class="moveCls(view.moves[c.id]!)">
              <span class="ms">{{ view.moves[c.id]! < 0 ? 'arrow_downward' : 'arrow_upward' }}</span>
              <span>{{ view.moves[c.id] ? String(Math.abs(view.moves[c.id]!)) : '' }}</span>
            </div>
            <span :class="RELEVANCE[c.rel].cls">{{ t(`rag.rerank.rel.${RELEVANCE[c.rel].key}`) }}</span>
            <div class="rr-score">
              <span :ref="(el) => setNum(c.id, el)" class="rr-num">{{ scoreLabel(c, texts.num[c.id]!, locale) }}</span>
              <div class="rr-track">
                <div class="rr-fill" :style="{ '--d': bars[c.id]!.d, width: bars[c.id]!.w }" />
              </div>
            </div>
          </div>
        </div>

        <div class="rr-caption">
          {{ t('rag.rerank.caption') }}
        </div>
      </div>

      <div class="rr-side">
        <div class="rr-enc rr-bi">
          <div class="rr-enc-head">
            <span class="rr-enc-name">Bi-encoder</span><span class="rr-enc-role">{{ t('rag.rerank.bi.role') }}</span>
          </div>
          <div class="rr-bi-grid">
            <div class="rr-box q">{{ t('rag.rerank.question') }}</div>
            <svg class="rr-arrow" width="34" height="14" viewBox="0 0 34 14"><path d="M2 7H31M26 2L31 7L26 12" /></svg>
            <div class="rr-vec"><i v-for="(t, k) in VEC_Q" :key="k" :style="{ background: `var(${t})` }" /></div>
            <svg class="rr-arrow rr-join" width="44" height="116" viewBox="0 0 44 116">
              <path d="M2 24C24 24 18 58 40 58" />
              <path d="M2 92C24 92 18 58 40 58" />
              <path d="M34 52L40 58L34 64" />
            </svg>
            <div class="rr-cos">{{ t('rag.rerank.bi.cosine') }}</div>
            <div class="rr-box d">{{ t('rag.rerank.document') }}</div>
            <svg class="rr-arrow" width="34" height="14" viewBox="0 0 34 14"><path d="M2 7H31M26 2L31 7L26 12" /></svg>
            <div class="rr-vec"><i v-for="(t, k) in VEC_D" :key="k" :style="{ background: `var(${t})` }" /></div>
          </div>
          <div class="rr-enc-note">
            {{ t('rag.rerank.bi.note') }}
          </div>
        </div>

        <div class="rr-enc rr-cross">
          <div class="rr-enc-head">
            <span class="rr-enc-name">Cross-encoder</span
            ><span class="rr-enc-role">{{ t('rag.rerank.cross.role') }}</span>
          </div>
          <div class="rr-flow">
            <div class="rr-tokens">
              <span class="rr-tok sp">[CLS]</span><span class="rr-tok q">{{ t('rag.rerank.question') }}</span
              ><span class="rr-tok sp">[SEP]</span><span class="rr-tok d">{{ t('rag.rerank.document') }}</span
              ><span class="rr-tok sp">[SEP]</span>
            </div>
            <svg class="rr-arrow rr-a1" width="14" height="26" viewBox="0 0 14 26">
              <path d="M7 2V23M2 18L7 23L12 18" />
            </svg>
            <div class="rr-tf"><b>transformer</b><span>{{ t('rag.rerank.cross.attention') }}</span></div>
            <svg class="rr-arrow rr-a2" width="14" height="26" viewBox="0 0 14 26">
              <path d="M7 2V23M2 18L7 23L12 18" />
            </svg>
            <div class="rr-out">{{ t('rag.rerank.cross.out') }}</div>
          </div>
          <div class="rr-enc-note">
            {{ t('rag.rerank.cross.note') }}
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import type { DemoCtx, DemoExposed } from '#layers/core/types/deck'
import type { RerankState, ScoreMode } from '../../lib/logic/rerank'
import {
  QUERY,
  CONTEXT_K,
  CANDIDATES,
  RELEVANCE,
  rerankState,
  slotRow,
  barFraction,
  scoreLabel,
} from '../../lib/logic/rerank'

const props = defineProps<{ ctx: DemoCtx }>()
const { t, locale } = useI18n()

type CounterKey = 'prec' | 'rel' | 'lat'
type ElRef = Element | ComponentPublicInstance | null

const EASE = 'cubic-bezier(.2,0,0,1)'
const EASE_EMPH = 'cubic-bezier(.05,.7,.1,1)'
const pct = (f: number) => (f * 100).toFixed(1) + '%'
const VEC_Q = ['--blue-600', '--blue-100', '--blue', '--blue-700', '--blue-100', '--blue']
const VEC_D = ['--grey-500', '--grey-300', '--grey-700', '--grey-300', '--grey-600', '--grey-400']

const motion = () => !props.ctx.reducedMotion
const base = rerankState(false)

/** What the slide shows: mode, slot of each row, rank moves (set by render, like the original DOM writes). */
const viewOf = (st: RerankState) => ({
  mode: st.mode,
  moves: st.moves,
  pos: Object.fromEntries(st.order.map((c, i) => [c.id, i])),
})
const view = shallowRef(viewOf(base))
const rm = ref(!motion())
const nt = ref(false)
const bars = reactive<Record<string, { w: string; d: string }>>(
  Object.fromEntries(CANDIDATES.map((c) => [c.id, { w: pct(barFraction(c, 'rrf')), d: '0ms' }])),
)
// cabeçalhos guardam a chave de i18n; números guardam o modo (o texto sai de scoreLabel no idioma atual)
const HEAD = {
  list: { rrf: 'rag.rerank.head.listRrf', ce: 'rag.rerank.head.listCe' },
  score: { rrf: 'rag.rerank.head.scoreRrf', ce: 'rag.rerank.head.scoreCe' },
} as const
const texts = reactive({
  listHead: HEAD.list.rrf as string,
  scoreHead: HEAD.score.rrf as string,
  num: Object.fromEntries(CANDIDATES.map((c) => [c.id, 'rrf' as ScoreMode])),
})
const counters = reactive<Record<CounterKey, { text: string; v: number }>>({
  prec: { text: base.precision + '%', v: base.precision },
  rel: { text: String(base.relevant), v: base.relevant },
  lat: { text: base.latency + ' ms', v: base.latency },
})

const moveCls = (mv: number) => (mv > 0 ? 'up' : mv < 0 ? 'down' : 'same')

// ---- template refs
const wrap = ref<HTMLElement | null>(null)
const listEl = ref<HTMLElement | null>(null)
const listHeadEl = ref<HTMLElement | null>(null)
const scoreHeadEl = ref<HTMLElement | null>(null)
const rowEls = new Map<string, HTMLElement>()
const numEls = new Map<string, HTMLElement>()
// refs de função em elementos nativos (<div>/<span>): sempre HTMLElement
const setRow = (id: string, el: ElRef) => {
  if (el) rowEls.set(id, el as HTMLElement)
  else rowEls.delete(id)
}
const setNum = (id: string, el: ElRef) => {
  if (el) numEls.set(id, el as HTMLElement)
  else numEls.delete(id)
}

/** Cross-fades a reactive text (old slides up, new slides in). get/set read and write the state behind `el`. */
function swapText(
  el: HTMLElement | null | undefined,
  get: () => string | undefined,
  set: (t: string) => void,
  text: string,
  animate: boolean,
) {
  el?.getAnimations().forEach((a) => a.cancel())
  if (!el || !animate || get() === text) {
    set(text)
    return
  }
  const out = el.animate(
    [
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform: 'translateY(-8px)' },
    ],
    { duration: 150, easing: 'cubic-bezier(.3,0,1,1)', fill: 'forwards' },
  )
  out.onfinish = () => {
    set(text)
    out.cancel()
    el.animate(
      [
        { opacity: 0, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 320, easing: EASE_EMPH },
    )
  }
}

// ---- count-ups (same math as ui.ts countUp; `v` mirrors its dataset.v)
const rafs: Record<string, number> = {}
function countTo(
  key: CounterKey,
  to: number,
  { duration = 600, suffix = '' }: { duration?: number; suffix?: string } = {},
) {
  const c = counters[key]
  const from = parseFloat(String(c.v ?? c.text)) || 0
  const t0 = performance.now()
  cancelAnimationFrame(rafs[key] ?? 0)
  const step = (now: number) => {
    const k = Math.min(1, (now - t0) / duration),
      e = 1 - Math.pow(1 - k, 3)
    c.text = (from + (to - from) * e).toFixed(0) + suffix
    if (k < 1) rafs[key] = requestAnimationFrame(step)
    else c.v = to
  }
  rafs[key] = requestAnimationFrame(step)
}
function setInt(key: CounterKey, v: number, suffix = '') {
  cancelAnimationFrame(rafs[key] ?? 0)
  counters[key].text = v + suffix
  counters[key].v = v
}

let reranked = false
let intro: Animation[] = []
let gen = 0 // bumps on every render: pending nextTick work from an older render is dropped

function render(animate: boolean) {
  const g = ++gen
  const st = rerankState(reranked)
  const anim = animate && motion()
  rm.value = !motion()
  nt.value = false
  intro.forEach((a) => a.finish())
  intro = []

  const place = () => {
    rowEls.forEach((el) => el.getAnimations().forEach((a) => a.cancel())) // restart cleanly from the measured position
    view.value = viewOf(st)
  }
  if (anim) {
    // FLIP (same math as ui.ts flip): First measured now, Last after Vue has patched the grid rows
    const first = new Map([...rowEls.values()].map((el) => [el, el.getBoundingClientRect()]))
    place()
    nextTick(() => {
      if (g !== gen || !listEl.value) return
      const scale = props.ctx.scale()
      for (const [el, a] of first) {
        const b = el.getBoundingClientRect()
        const dx = (a.left - b.left) / scale,
          dy = (a.top - b.top) / scale
        if (dx || dy)
          el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
            duration: 600,
            easing: EASE,
          })
      }
    })
  } else place()

  for (const c of CANDIDATES) {
    swapText(
      numEls.get(c.id),
      () => texts.num[c.id],
      (m) => {
        texts.num[c.id] = m as ScoreMode
      },
      st.mode,
      anim,
    )
    bars[c.id]!.d = '0ms'
    bars[c.id]!.w = pct(barFraction(c, st.mode))
  }
  swapText(
    listHeadEl.value,
    () => texts.listHead,
    (key) => {
      texts.listHead = key
    },
    HEAD.list[st.mode],
    anim,
  )
  swapText(
    scoreHeadEl.value,
    () => texts.scoreHead,
    (key) => {
      texts.scoreHead = key
    },
    HEAD.score[st.mode],
    anim,
  )

  if (anim) {
    countTo('prec', st.precision, { suffix: '%' })
    countTo('rel', st.relevant)
    countTo('lat', st.latency, { suffix: ' ms' })
  } else {
    setInt('prec', st.precision, '%')
    setInt('rel', st.relevant)
    setInt('lat', st.latency, ' ms')
  }
}

function toggle() {
  reranked = !reranked
  render(true)
  props.ctx.pulse()
}

function enter() {
  reranked = false
  render(false)
  if (!motion()) return
  const g = gen
  // bars grow from zero, rows settle in, top to bottom
  nt.value = true
  CANDIDATES.forEach((c) => {
    bars[c.id]!.w = '0%'
  })
  nextTick(() => {
    if (g !== gen || !wrap.value) return
    void wrap.value.offsetWidth // commit width 0 with transitions off
    nt.value = false
    base.order.forEach((c, i) => {
      bars[c.id]!.d = 250 + 60 * i + 'ms'
      bars[c.id]!.w = pct(barFraction(c, 'rrf'))
    })
  })
  intro = base.order.map((c, i) =>
    rowEls.get(c.id)!.animate(
      [
        { opacity: 0, transform: 'translateY(14px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 450, delay: 60 * i, easing: EASE_EMPH, fill: 'backwards' },
    ),
  )
}

function leave() {
  render(false) // snap to the final look of the current state; stops FLIP, count-ups, intro
}

onMounted(() => render(false))
onBeforeUnmount(() => {
  gen++
  Object.values(rafs).forEach(cancelAnimationFrame)
})

defineExpose({ enter, leave } satisfies DemoExposed)
</script>

<style>
.demo-rerank .rr {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 520px;
  column-gap: 56px;
}
.demo-rerank .rr-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.demo-rerank .rr-top {
  display: flex;
  align-items: center;
  gap: 20px;
}
.demo-rerank .rr-query {
  flex: 1;
  min-width: 0;
  height: 72px;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 0 28px 0 22px;
  border: 1px solid var(--line);
  border-radius: var(--r-pill);
  background: #fff;
}
.demo-rerank .rr-query .ms {
  font-size: 30px;
  color: var(--muted);
}
.demo-rerank .rr-qtext {
  font: 400 27px/1 var(--font);
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.demo-rerank .btn-run {
  min-width: 248px;
}

.demo-rerank .rr-metrics {
  display: flex;
  gap: 12px;
  margin-top: 24px;
}
.demo-rerank .rr-metric {
  display: flex;
  align-items: center;
  height: 52px;
  padding: 0 20px;
  border-radius: var(--r-s);
  background: var(--surface);
}
.demo-rerank .rr-mlabel {
  font: 400 18px/1 var(--font);
  color: var(--muted);
  margin-right: 14px;
  white-space: nowrap;
}
.demo-rerank .rr-mfrom {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 0;
  opacity: 0;
  overflow: hidden;
  white-space: nowrap;
  font: 400 20px/1 var(--font);
  color: var(--faint);
  font-variant-numeric: tabular-nums;
  transition:
    max-width var(--dur-l) var(--ease),
    opacity var(--dur) var(--ease),
    margin var(--dur-l) var(--ease);
}
.demo-rerank .rr-mfrom .ms {
  font-size: 20px;
}
.demo-rerank .rr.on .rr-mfrom {
  max-width: 90px;
  opacity: 1;
  margin-right: 8px;
}
.demo-rerank .rr-mval {
  font: 500 24px/1 var(--font);
  color: var(--ink);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  transition: color var(--dur) var(--ease);
}
.demo-rerank .rr.on .rr-metric.good .rr-mval {
  color: var(--green-700);
}
.demo-rerank .rr.on .rr-metric.cost .rr-mval {
  color: var(--yellow-700);
}

.demo-rerank .rr-headrow {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr);
  column-gap: 12px;
  margin-top: 30px;
}
.demo-rerank .rr-cols {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 60px 132px 196px;
  column-gap: 16px;
  align-items: center;
  padding: 0 20px 0 24px;
}
.demo-rerank .rr-h {
  display: inline-block;
  font: 500 18px/1.2 var(--font);
  color: var(--faint);
  white-space: nowrap;
}
.demo-rerank .rr-list {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr);
  grid-template-rows: repeat(3, 60px) 44px repeat(3, 60px);
  column-gap: 12px;
  row-gap: 8px;
  margin-top: 10px;
}
.demo-rerank .rr-slot {
  grid-column: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  font: 500 22px/1 var(--font);
  color: var(--faint);
  font-variant-numeric: tabular-nums;
}
.demo-rerank .rr-slot.ctx {
  color: var(--accent-text);
}
.demo-rerank .rr-row {
  grid-column: 2;
  position: relative;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: var(--r-m);
}
.demo-rerank .rr-title {
  font: 400 22px/1.2 var(--font);
  color: var(--ink-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.demo-rerank .rr-move {
  display: flex;
  align-items: center;
  gap: 1px;
  font: 500 18px/1 var(--font);
  opacity: 0;
  transition: opacity var(--dur) var(--ease);
}
.demo-rerank .rr-move .ms {
  font-size: 20px;
}
.demo-rerank .rr-move.up {
  color: var(--green-700);
}
.demo-rerank .rr-move.down {
  color: var(--faint);
}
.demo-rerank .rr.on .rr-move {
  opacity: 1;
  transition-delay: 500ms;
}
.demo-rerank .rr.on .rr-move.same {
  opacity: 0;
}
.demo-rerank .tag {
  font-size: 18px;
  height: 34px;
  padding: 0 14px;
  justify-self: start;
}
.demo-rerank .rr-score {
  display: flex;
  align-items: center;
  gap: 14px;
}
.demo-rerank .rr-num {
  display: inline-block;
  width: 72px;
  flex: none;
  font: 400 20px/1 var(--mono);
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
}
.demo-rerank .rr-track {
  flex: 1;
  height: 6px;
  border-radius: 3px;
  background: var(--line-soft);
  overflow: hidden;
}
.demo-rerank .rr-fill {
  height: 100%;
  width: 0;
  border-radius: 3px;
  background: var(--grey-400);
  transition:
    width 600ms var(--ease) var(--d, 0ms),
    background-color var(--dur) var(--ease);
}
.demo-rerank .rr.on .rr-fill {
  background: var(--accent);
}
.demo-rerank .rr.nt .rr-fill,
.demo-rerank .rr.rm,
.demo-rerank .rr.rm * {
  transition: none !important;
}
.demo-rerank .rr-cut {
  grid-column: 1 / -1;
  grid-row: 4;
  display: flex;
  align-items: center;
  gap: 12px;
  font: 500 18px/1 var(--font);
  color: var(--accent-text);
  white-space: nowrap;
}
.demo-rerank .rr-cut::before {
  content: '';
  width: 30px;
  border-top: 2px dashed var(--accent);
}
.demo-rerank .rr-cut::after {
  content: '';
  flex: 1;
  border-top: 2px dashed var(--accent);
}
.demo-rerank .rr-cut .ms {
  font-size: 20px;
  margin-right: -6px;
}
.demo-rerank .rr-caption {
  margin-top: auto;
  font: 400 18px/1.4 var(--font);
  color: var(--faint);
}

.demo-rerank .rr-side {
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-height: 0;
}
.demo-rerank .rr-cross {
  flex: 1;
  display: flex;
  flex-direction: column;
}
.demo-rerank .rr-cross .rr-flow {
  flex: 1;
  justify-content: center;
}
.demo-rerank .rr-enc {
  border: 1px solid var(--line);
  border-radius: var(--r-l);
  padding: 22px 24px 20px;
  background: #fff;
  transition:
    opacity 400ms var(--ease),
    border-color var(--dur) var(--ease),
    box-shadow var(--dur) var(--ease);
}
.demo-rerank .rr-enc-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
}
.demo-rerank .rr-enc-name {
  font: 500 26px/1.2 var(--font);
  color: var(--ink);
}
.demo-rerank .rr-enc-role {
  font: 500 18px/1.2 var(--font);
  color: var(--muted);
  transition: color var(--dur) var(--ease);
}
.demo-rerank .rr-enc-note {
  margin-top: 16px;
  font: 400 18px/1.4 var(--font);
  color: var(--muted);
}
.demo-rerank .rr.on .rr-bi {
  opacity: 0.42;
}
.demo-rerank .rr.on .rr-cross {
  border-color: var(--accent);
  box-shadow: inset 0 0 0 1px var(--accent);
}
.demo-rerank .rr.on .rr-cross .rr-enc-role {
  color: var(--accent-text);
}
.demo-rerank .rr-arrow {
  display: block;
  flex: none;
  overflow: visible;
}
.demo-rerank .rr-arrow path {
  fill: none;
  stroke: var(--grey-500);
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: stroke var(--dur) var(--ease);
}
.demo-rerank .rr-bi-grid {
  display: grid;
  grid-template-columns: 124px 34px auto 44px auto;
  grid-template-rows: 48px 48px;
  row-gap: 20px;
  column-gap: 8px;
  align-items: center;
  justify-content: start;
}
.demo-rerank .rr-box {
  height: 48px;
  padding: 0 14px;
  border-radius: var(--r-s);
  display: flex;
  align-items: center;
  justify-content: center;
  font: 500 20px/1 var(--font);
  white-space: nowrap;
}
.demo-rerank .rr-box.q,
.demo-rerank .rr-tok.q {
  background: var(--blue-50);
  color: var(--blue-700);
}
.demo-rerank .rr-box.d,
.demo-rerank .rr-tok.d {
  background: var(--surface-2);
  color: var(--ink-2);
}
.demo-rerank .rr-vec {
  display: flex;
  gap: 4px;
}
.demo-rerank .rr-vec i {
  width: 12px;
  height: 28px;
  border-radius: 3px;
}
.demo-rerank .rr-join {
  grid-column: 4;
  grid-row: 1 / 3;
}
.demo-rerank .rr-cos {
  grid-column: 5;
  grid-row: 1 / 3;
  height: 48px;
  padding: 0 18px;
  border: 1px solid var(--line);
  border-radius: var(--r-pill);
  display: flex;
  align-items: center;
  font: 500 20px/1 var(--font);
  color: var(--ink-2);
}
.demo-rerank .rr-flow {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
.demo-rerank .rr-tokens {
  display: flex;
  gap: 6px;
}
.demo-rerank .rr-tok {
  height: 40px;
  padding: 0 10px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  font: 500 20px/1 var(--font);
  white-space: nowrap;
}
.demo-rerank .rr-tok.sp {
  padding: 0 8px;
  font: 400 18px/1 var(--mono);
  color: var(--muted);
  box-shadow: inset 0 0 0 1px var(--line);
}
.demo-rerank .rr-tf {
  width: 340px;
  padding: 12px 0;
  border: 1px solid var(--line);
  border-radius: var(--r-m);
  background: #fff;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  transition:
    border-color var(--dur) var(--ease),
    background-color var(--dur) var(--ease);
}
.demo-rerank .rr-tf b {
  font: 500 22px/1.2 var(--font);
  color: var(--ink);
}
.demo-rerank .rr-tf span {
  font: 400 18px/1.2 var(--font);
  color: var(--muted);
}
.demo-rerank .rr-out {
  height: 48px;
  padding: 0 22px;
  border-radius: var(--r-pill);
  border: 1px solid var(--line);
  background: #fff;
  display: flex;
  align-items: center;
  font: 500 20px/1 var(--font);
  color: var(--ink-2);
  transition:
    background-color var(--dur) var(--ease),
    border-color var(--dur) var(--ease),
    color var(--dur) var(--ease);
}
.demo-rerank .rr.on .rr-cross .rr-a1 path {
  transition-delay: 80ms;
}
.demo-rerank .rr.on .rr-cross .rr-a2 path {
  transition-delay: 260ms;
}
.demo-rerank .rr.on .rr-cross .rr-arrow path {
  stroke: var(--accent-strong);
}
.demo-rerank .rr.on .rr-tf {
  border-color: var(--accent);
  background: var(--accent-soft);
  transition-delay: 170ms;
}
.demo-rerank .rr.on .rr-out {
  background: var(--accent-strong);
  border-color: var(--accent-strong);
  color: var(--on-accent);
  transition-delay: 340ms;
}
</style>
