<template>
  <div class="demo demo-ingest accent-red" style="width: 100%; height: 100%">
    <div class="ctrl">
      <div class="seg">
        <button
          v-for="m in MODES"
          :key="m.id"
          :data-m="m.id"
          :class="{ on: m.id === state.mode }"
          :aria-pressed="m.id === state.mode"
          @click="
            (e) => {
              ;(e.currentTarget as HTMLElement).blur()
              setMode(m.id)
            }
          "
        >
          {{ t(m.label) }}
        </button>
      </div>
      <label class="sl">
        <span class="sl-lab">{{ t('rag.ingest.size') }}</span>
        <input
          type="range"
          class="range rng-size"
          :min="SIZE_MIN"
          :max="SIZE_MAX"
          step="1"
          :value="state.size"
          :style="{ '--p': pct(state.size, SIZE_MIN, SIZE_MAX) }"
          :aria-label="t('rag.ingest.sizeAria')"
          @input="onRange('size', $event)"
          @change="ctx.pulse()"
        />
        <span class="sl-val tabular"
          ><span>{{ state.size }}</span><span class="sl-unit">{{ t('rag.ingest.words') }}</span></span
        >
      </label>
      <label class="sl">
        <span class="sl-lab">{{ t('rag.ingest.overlap') }}</span>
        <input
          type="range"
          class="range rng-ov"
          :min="OV_MIN"
          :max="OV_MAX"
          step="1"
          :value="state.overlap"
          :style="{ '--p': pct(state.overlap, OV_MIN, OV_MAX) }"
          :aria-label="t('rag.ingest.overlapAria')"
          @input="onRange('overlap', $event)"
          @change="ctx.pulse()"
        />
        <span class="sl-val tabular"
          ><span>{{ state.overlap }}</span><span class="sl-unit">{{ t('rag.ingest.words') }}</span></span
        >
      </label>
    </div>
    <div class="main" :class="{ rm: still }">
      <div class="doc-card">
        <div
          ref="docEl"
          class="doc"
          :class="{ pre: intro.pre, nomarks: intro.nomarks, 'by-section': state.mode === 'section' }"
        >
          <section v-for="sec in doc.sections" :key="sec.start" class="sec">
            <h4 class="sec-title">
              <span>{{ sec.title }}</span>
              <span class="sec-cut"><span class="ms">content_cut</span></span>
            </h4>
            <p class="para">
              <span
                v-for="i in range(sec.start, sec.end)"
                :key="i"
                class="w"
                :class="marks[i]"
                :style="wordStyle[i]"
                :data-k="paintInfo.first[i]"
                ><span class="t">{{ doc.words[i]!.t }}</span>{{ i < sec.end - 1 ? ' ' : '' }}</span
              >
            </p>
          </section>
        </div>
      </div>
      <div class="side">
        <p class="desc">{{ desc }}</p>
        <div class="stats">
          <div v-for="k in STAT_KEYS" :key="k" class="stat" :class="[`stat-${k}`, statClass[k]]">
            <div class="stat-lab">{{ t(STAT_DEF[k].label) }}</div>
            <div class="stat-val">
              <span
                :ref="
                  (el) => {
                    if (el) numEls[k] = el
                  }
                "
                class="num"
                >0</span
              >
              <span v-if="STAT_DEF[k].unit" class="unit">{{ t(STAT_DEF[k].unit, { n: doc.sentences.length }) }}</span>
            </div>
          </div>
        </div>
        <div class="legend">
          <span class="lg"><span class="sw chunk" />{{ t('rag.ingest.legend.chunk') }}</span>
          <span class="lg"><span class="sw ov" />{{ t('rag.ingest.legend.overlap') }}</span>
          <span class="lg"><span class="sw mk" />{{ t('rag.ingest.legend.cut') }}</span>
          <span class="lg"><span class="sw mk bad" />{{ t('rag.ingest.legend.broken') }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import type { DemoCtx, DemoExposed } from '#layers/core/types/deck'
import type { Strategy } from '../../lib/logic/ingest'
import { countUp, type CountUpEl } from '#layers/core/app/lib/ui'
import { DOC, analyze, STRATEGIES, chunkStats, MODES, DESC } from '../../lib/logic/ingest'

const props = defineProps<{ ctx: DemoCtx }>()
const ctx = props.ctx
const { t } = useI18n()

type StatKey = 'count' | 'avg' | 'red' | 'cut'
/** .num animado: countUp guarda o rAF em curso em _raf */
type NumEl = CountUpEl
/** refs de função (:ref="(el) => ...") em <span> nativos: sempre HTMLElement */
const asNum = (r: Element | ComponentPublicInstance | undefined) => r as NumEl | undefined

const SIZE_MIN = 30,
  SIZE_MAX = 80,
  OV_MIN = 0,
  OV_MAX = 15
const TINT = ['--blue-50', '--red-50', '--yellow-50', '--green-50']
const TINT2 = ['--blue-100', '--red-100', '--yellow-100', '--green-100']
const LINE = ['--blue', '--red', '--yellow-600', '--green']
const cssVar = (name: string | undefined) => `var(${name})`
const pct = (v: number | string, min: number, max: number) => ((+v - min) / (max - min)) * 100 + '%'
const range = (a: number, b: number) => Array.from({ length: b - a }, (_, j) => a + j)

const doc = analyze(DOC)
const still = !!ctx.reducedMotion
const state = reactive<{ mode: Strategy; size: number; overlap: number }>({ mode: 'fixed', size: 40, overlap: 5 })

const STAT_KEYS: StatKey[] = ['count', 'avg', 'red', 'cut']
const STAT_DEF: Record<StatKey, { label: string; unit: string }> = {
  count: { label: 'rag.ingest.stat.count', unit: '' },
  avg: { label: 'rag.ingest.stat.avg', unit: 'rag.ingest.words' },
  red: { label: 'rag.ingest.stat.red', unit: '' },
  cut: { label: 'rag.ingest.stat.cut', unit: 'rag.ingest.stat.cutOf' }, // unit: chave de i18n ({n} = total de frases)
}
const numEls: Partial<Record<StatKey, Element | ComponentPublicInstance>> = {}

// ---- derived chunking (same algorithm as the original paint())
const chunks = computed(() => STRATEGIES[state.mode](doc, state.size, state.overlap))
const st = computed(() => chunkStats(doc, chunks.value))
const paintInfo = computed(() => {
  const first: number[] = Array(doc.n).fill(-1),
    lastK: number[] = Array(doc.n).fill(-1)
  chunks.value.forEach((c, k) => {
    for (let i = c.start; i < c.end; i++) {
      if (first[i]! < 0) first[i] = k
      lastK[i] = k
    }
  })
  return { first, lastK }
})
// intro: staggered transition-delay per chunk while it runs
const STAGGER = 70,
  T0 = 150,
  FADE = 380 // FADE = .w transition
const intro = reactive({ on: false, pre: false, nomarks: false, delays: false })
let introTimer: ReturnType<typeof setTimeout> | 0 = 0

const wordStyle = computed(() => {
  const { first, lastK } = paintInfo.value
  return first.map((f, i) => {
    const a = f % 4,
      b = lastK[i]! % 4,
      ov = f !== lastK[i]
    const o: Record<string, string> = {
      '--b1': cssVar(ov ? TINT2[a] : TINT[a]), // top half
      '--b2': cssVar(ov ? TINT2[b] : TINT[b]), // bottom half
      '--l1': ov ? cssVar(LINE[a]) : 'transparent',
      '--l2': cssVar(LINE[b]),
    }
    if (intro.delays) o.transitionDelay = `${T0 + f * STAGGER}ms`
    return o
  })
})
const marks = computed(() => {
  const m: (string | null)[] = Array(doc.n).fill(null)
  for (const c of st.value.cuts) m[c.pos - 1] = c.broken ? 'cut bad' : 'cut'
  return m
})
const desc = computed(() => {
  const d = DESC[state.mode](state.size, state.overlap)
  return t(d.key, d.params)
})
const statClass = computed((): Partial<Record<StatKey, Record<string, boolean>>> => ({
  cut: { bad: st.value.cut > 0, good: st.value.cut === 0 },
}))

// ---- count-ups (imperative rAF on the .num elements, as in the original)
function setNum(el: NumEl | undefined, to: number, suffix: string, animate: boolean, duration: number) {
  if (!el) return
  el.dataset.v = String(parseFloat(el.textContent ?? '') || 0) // count from what is on screen now
  if (!animate || still) {
    cancelAnimationFrame(el._raf ?? 0)
    el.textContent = to + suffix
    el.dataset.v = String(to)
    return
  }
  countUp(el, to, { duration, suffix })
}
function paint(animate = true, duration = 450) {
  const s = st.value
  setNum(asNum(numEls.count), s.count, '', animate, duration)
  setNum(asNum(numEls.avg), Math.round(s.avg), '', animate, duration)
  setNum(asNum(numEls.red), Math.round(s.redundancy * 100), '%', animate, duration)
  setNum(asNum(numEls.cut), s.cut, '', animate, duration)
}

function onRange(key: 'size' | 'overlap', e: Event) {
  endIntro()
  state[key] = +(e.target as HTMLInputElement).value
  paint()
}
function setMode(id: Strategy) {
  if (id === state.mode) return
  endIntro()
  state.mode = id
  paint()
  ctx.pulse()
}

const docEl = ref<HTMLElement | null>(null)
onMounted(() => paint(false))

function endIntro() {
  if (!intro.on) return
  intro.on = false
  clearTimeout(introTimer)
  intro.delays = false
  intro.pre = false
  intro.nomarks = false
}
let enterSeq = 0
async function enter() {
  endIntro()
  if (still) {
    paint(false)
    return
  }
  const seq = ++enterSeq
  intro.on = true
  intro.pre = true
  intro.nomarks = true
  await nextTick() // render .pre before the reflow, like the original sync classList.add
  if (seq !== enterSeq || !intro.on) return
  void docEl.value?.offsetWidth
  for (const k of STAT_KEYS) {
    const el = asNum(numEls[k])!
    el.textContent = k === 'red' ? '0%' : '0'
    el.dataset.v = '0'
  }
  const total = T0 + chunks.value.length * STAGGER + FADE
  paint(true, total)
  intro.delays = true
  intro.pre = false
  introTimer = setTimeout(endIntro, total)
}
function leave() {
  enterSeq++
  endIntro()
}

onBeforeUnmount(() => {
  clearTimeout(introTimer)
  for (const k of STAT_KEYS) if (numEls[k]) cancelAnimationFrame(asNum(numEls[k])!._raf ?? 0)
})

defineExpose({ enter, leave } satisfies DemoExposed)
</script>

<style>
.demo-ingest {
  display: flex;
  flex-direction: column;
  gap: 22px;
}
.demo-ingest .ctrl {
  display: flex;
  align-items: center;
  gap: 56px;
  height: 56px;
  flex: none;
}
.demo-ingest .sl {
  display: flex;
  align-items: center;
  gap: 20px;
}
.demo-ingest .sl-lab {
  font: 500 20px/1 var(--font);
  color: var(--muted);
}
.demo-ingest .sl .range {
  width: 230px;
}
.demo-ingest .sl-val {
  font: 400 24px/1 var(--font);
  color: var(--ink);
  min-width: 128px;
  white-space: nowrap;
}
.demo-ingest .sl-unit {
  font-size: 19px;
  color: var(--muted);
  margin-left: 6px;
}

.demo-ingest .main {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: 1fr 360px;
  gap: 40px;
}
.demo-ingest .doc-card {
  border: 1px solid var(--line);
  border-radius: var(--r-l);
  padding: 20px 34px 0;
  min-height: 0;
  overflow: hidden;
}
.demo-ingest .sec + .sec {
  margin-top: 10px;
}
.demo-ingest .sec-title {
  display: flex;
  align-items: center;
  gap: 16px;
  font: 500 22px/1.3 var(--font);
  color: var(--ink);
  margin-bottom: 6px;
}
/* Por seção: every heading is a hard cut */
.demo-ingest .sec-cut {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--grey-500);
  opacity: 0;
  transform: translateX(-12px);
  transition:
    opacity 300ms var(--ease),
    transform 300ms var(--ease);
}
.demo-ingest .sec-cut::before {
  content: '';
  flex: 1;
  border-top: 2px dashed var(--grey-400);
}
.demo-ingest .sec-cut .ms {
  font-size: 22px;
}
.demo-ingest .doc.by-section .sec-cut {
  opacity: 1;
  transform: none;
}
.demo-ingest .para {
  font: 400 23px/1.76 var(--font);
  color: var(--ink-2);
}

/* one span per word; the trailing space lives inside it, so highlights are continuous */
.demo-ingest .w {
  --b1: transparent;
  --b2: transparent;
  --l1: transparent;
  --l2: transparent;
  padding: 3px 0 5px;
  background-color: var(--b2);
  box-shadow:
    inset 0 -2px 0 var(--l2),
    inset 0 2px 0 var(--l1),
    inset 0 0.78em 0 var(--b1);
  transition:
    background-color 380ms var(--ease),
    box-shadow 380ms var(--ease);
}
.demo-ingest .t {
  position: relative;
}
/* cut point = end of a chunk; red pin = the cut leaves a sentence that no chunk has whole */
.demo-ingest .w.cut .t::after {
  content: '';
  position: absolute;
  top: -6px;
  bottom: -9px;
  right: calc(-0.13em - 1.5px);
  width: 3px;
  border-radius: 2px;
  background: var(--grey-600);
  transition: opacity 250ms var(--ease);
}
.demo-ingest .w.cut.bad .t::after {
  background: var(--red-600);
}
.demo-ingest .w.cut.bad .t::before {
  content: '';
  position: absolute;
  top: -12px;
  right: calc(-0.13em - 5.5px);
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: var(--red-600);
  box-shadow: 0 0 0 2px #fff;
  transition: opacity 250ms var(--ease);
}
.demo-ingest .doc.pre .w {
  transition: none;
  background-color: transparent;
  box-shadow: none;
}
.demo-ingest .doc.nomarks .t::before,
.demo-ingest .doc.nomarks .t::after {
  opacity: 0;
}
.demo-ingest .rm .w,
.demo-ingest .rm .t::before,
.demo-ingest .rm .t::after,
.demo-ingest .rm .sec-cut {
  transition: none !important;
}

.demo-ingest .side {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.demo-ingest .desc {
  font: 400 21px/1.45 var(--font);
  color: var(--muted);
  height: 92px;
  margin-top: -4px;
}
.demo-ingest .stats {
  display: flex;
  flex-direction: column;
  margin-top: 14px;
}
.demo-ingest .stat {
  padding: 16px 0 15px;
  border-top: 1px solid var(--line-soft);
}
.demo-ingest .stat-lab {
  font: 500 20px/1.2 var(--font);
  color: var(--muted);
  white-space: nowrap;
}
.demo-ingest .stat-val {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-top: 8px;
  white-space: nowrap;
}
.demo-ingest .num {
  font: 400 50px/1 var(--font);
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.demo-ingest .unit {
  font: 400 20px/1 var(--font);
  color: var(--muted);
}
.demo-ingest .stat .num {
  transition: color 300ms var(--ease);
}
.demo-ingest .stat.bad .num {
  color: var(--red-600);
}
.demo-ingest .stat.good .num {
  color: var(--green-700);
}

.demo-ingest .legend {
  margin-top: auto;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px 20px;
  font: 400 18px/1.2 var(--font);
  color: var(--faint);
}
.demo-ingest .lg {
  display: flex;
  align-items: center;
  gap: 10px;
  white-space: nowrap;
}
.demo-ingest .sw {
  position: relative;
  width: 32px;
  height: 22px;
  border-radius: 2px;
  flex: none;
}
.demo-ingest .sw.chunk {
  background: var(--blue-50);
  box-shadow: inset 0 -2px 0 var(--blue);
}
.demo-ingest .sw.ov {
  background: var(--red-100);
  box-shadow:
    inset 0 -2px 0 var(--red),
    inset 0 2px 0 var(--blue),
    inset 0 11px 0 var(--blue-100);
}
.demo-ingest .sw.mk::after {
  content: '';
  position: absolute;
  left: 14.5px;
  top: -1px;
  bottom: -3px;
  width: 3px;
  border-radius: 2px;
  background: var(--grey-600);
}
.demo-ingest .sw.mk.bad::after {
  background: var(--red-600);
  top: 3px;
}
.demo-ingest .sw.mk.bad::before {
  content: '';
  position: absolute;
  left: 10px;
  top: -5px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--red-600);
}
</style>
