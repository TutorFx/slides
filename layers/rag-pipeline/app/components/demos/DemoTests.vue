<template>
  <div class="demo demo-tests accent-green" style="width: 100%; height: 100%">
    <div class="ts" :class="{ rm }">
      <div class="ts-left">
        <div class="seg">
          <button
            v-for="c in CONFIGS"
            :key="c.key"
            type="button"
            :data-cfg="c.key"
            :class="{ on: sel === c.key }"
            @click="select(c.key, true)"
          >
            {{ t(`rag.tests.cfg.${c.key}`) }}
          </button>
        </div>
        <div class="ts-cards">
          <div v-for="(cd, i) in cards" :key="cd.m.key" class="ts-card">
            <div class="ts-clabel">
              <span class="dot" :class="'accent-' + cd.m.color" />{{ t(`rag.tests.metric.${cd.m.key}`) }}
            </div>
            <div class="ts-val">{{ num(vals[i]!) }}</div>
            <div class="ts-delta" :class="{ base: isBase }">
              <span class="ms">arrow_upward</span>
              <span class="ts-dnum">{{ isBase ? '' : fmtDelta(delta(sel, cd.m.key), locale) }}</span>
              <span class="ts-dtxt">{{ isBase ? t('rag.tests.baseline') : t('rag.tests.vsBaseline') }}</span>
            </div>
          </div>
        </div>
        <svg class="ts-chart" :width="L.W" :height="L.H" :viewBox="`0 0 ${L.W} ${L.H}`">
          <template v-for="v in TICKS" :key="v">
            <line :class="v ? 'ts-grid' : 'ts-axis'" :x1="L.padL" :x2="L.W - L.padR" :y1="L.y(v)" :y2="L.y(v)" />
            <text class="ts-ylab" :x="L.padL - 16" :y="L.y(v)">{{ num(v) }}</text>
          </template>
          <g
            v-for="(c, gi) in CONFIGS"
            :key="c.key"
            class="ts-group"
            :class="{ on: sel === c.key }"
            :data-cfg="c.key"
            @click="select(c.key, true)"
          >
            <rect class="ts-hit" :x="L.padL + L.slot * gi" :y="0" :width="L.slot" :height="L.H" />
            <template v-for="(m, mi) in METRICS" :key="m.key">
              <path
                :class="'ts-bar c-' + m.color"
                :d="barPath(L.x(gi, mi), L.barW, L.base, L.plotH * cur[gi * NM + mi]!)"
              />
              <text class="ts-vlab" :x="L.x(gi, mi) + L.barW / 2" :y="L.y(cur[gi * NM + mi]!) - 12">
                {{ num(c.m[m.key]) }}
              </text>
            </template>
            <text class="ts-xlab" :x="L.padL + L.slot * (gi + 0.5)" :y="L.H - 12">
              {{ t(`rag.tests.cfg.${c.key}`) }}
            </text>
          </g>
        </svg>
      </div>
      <div class="ts-right">
        <div class="ts-gate" :class="{ ok: gateOk }">
          <span class="ts-gname">{{ t('rag.tests.gate') }}</span>
          <span class="ts-grule">{{ t(`rag.tests.metric.${GATE.metric}`) }} ≥ {{ num(GATE.min) }}</span>
          <span ref="gateStatus" class="ts-gstatus">
            <span class="ms fill">{{ gateOk ? 'check_circle' : 'block' }}</span>
            <span>{{ gateOk ? t('rag.tests.approved') : t('rag.tests.blocked') }}</span>
          </span>
        </div>
        <div class="ts-ghead">
          <span class="ts-gtitle">{{ t('rag.tests.golden') }}</span>
          <i18n-t keypath="rag.tests.passed" tag="span" class="ts-gcount" scope="global"
            ><template #n><b>{{ pass.text }}</b></template
            ><template #total>{{ GOLDEN.length }}</template></i18n-t
          >
        </div>
        <div class="ts-gh ts-gcols">
          <span>{{ t('rag.tests.colCase') }}</span>
          <span>{{ t('rag.tests.colRank') }}</span>
          <span />
        </div>
        <div v-for="(r, i) in rows" :key="i" class="ts-case ts-gcols">
          <div style="min-width: 0">
            <div class="ts-q">“{{ r.c.q }}”</div>
            <div class="ts-doc">
              <span class="ms">arrow_forward</span>
              <span>{{ r.c.doc }}</span>
            </div>
          </div>
          <span class="ts-rank">{{ r.text && t('rag.tests.rank', { n: r.text }) }}</span>
          <span :ref="(el) => (tagEls[i] = el)" class="tag" :class="r.ok ? 'accent-green' : 'accent-red'">
            <span class="ms">{{ r.ok ? 'check' : 'close' }}</span>
            <span>{{ r.ok ? t('rag.tests.pass') : t('rag.tests.fail') }}</span>
          </span>
        </div>
        <div class="ts-note">
          {{ t('rag.tests.note', { k: CONTEXT_K, n: GOLDEN.length, total: GOLDEN_SIZE }) }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import type { DemoCtx, DemoExposed } from '#layers/core/types/deck'
import type { ConfigKey, GoldenCase } from '../../lib/logic/tests'
import {
  METRICS,
  CONFIGS,
  BASELINE,
  GATE,
  CONTEXT_K,
  GOLDEN_SIZE,
  GOLDEN,
  fmt,
  fmtDelta,
  metricValue,
  delta,
  passes,
  passCount,
  gate,
  chartLayout,
  barPath,
} from '../../lib/logic/tests'

const props = defineProps<{ ctx: DemoCtx }>()
const { t, locale } = useI18n()
/** número com 2 casas no idioma da interface (0,68 · 0.68) */
const num = (v: number) => fmt(v, 2, locale.value)

/** contador inteiro animado: texto exibido, dv (= dataset.v do countUp) e rAF em curso */
interface Counter {
  text: string
  dv: string | undefined
  raf: number
}
type ElRef = Element | ComponentPublicInstance | null
/** refs de função (:ref="(el) => ...") em <span> nativos: sempre HTMLElement (ou null/ausente) */
const asEl = (r: ElRef | undefined) => r as HTMLElement | null | undefined

const EASE_EMPH = 'cubic-bezier(.05,.7,.1,1)'
const TICKS = [0, 0.25, 0.5, 0.75, 1]
const NM = METRICS.length
const L = chartLayout()
const motion = () => !props.ctx.reducedMotion

// ---- estado
const sel = ref<ConfigKey>(BASELINE)
const rm = ref(false)
const gateOk = ref(false)
const isBase = computed(() => sel.value === BASELINE)
const cards = METRICS.map((m) => ({ m }))
const vals = reactive(METRICS.map((m) => metricValue(BASELINE, m.key))) // valor exibido (el._v do legado)
const valRaf = METRICS.map(() => 0)
const bars = CONFIGS.flatMap((c, gi) => METRICS.map((m, mi) => ({ gi, mi, value: c.m[m.key] })))
const cur = reactive(bars.map((b) => b.value)) // altura atual de cada barra (0..1)
let barRaf = 0
// contadores inteiros: espelham ui.ts countUp() (texto + dataset.v)
const pass = reactive<Counter>({ text: '0', dv: undefined, raf: 0 })
const rows = reactive(
  GOLDEN.map((c): Counter & { c: GoldenCase; ok: boolean | null } => ({
    c,
    ok: null,
    text: '',
    dv: undefined,
    raf: 0,
  })),
)
const tagEls: ElRef[] = []
const gateStatus = ref<HTMLElement | null>(null)
let intro: Animation[] = []

// ---- animações numéricas (mesmos passos de rAF do legado)
function countBR(i: number, to: number, { duration = 600 }: { duration?: number } = {}) {
  const from = vals[i] ?? 0,
    t0 = performance.now()
  cancelAnimationFrame(valRaf[i]!) // um rAF (ou 0) por métrica
  const step = (now: number) => {
    const k = Math.min(1, Math.max(0, (now - t0) / duration)),
      e = 1 - Math.pow(1 - k, 3)
    vals[i] = from + (to - from) * e
    if (k < 1) valRaf[i] = requestAnimationFrame(step)
  }
  valRaf[i] = requestAnimationFrame(step)
}
function setBR(i: number, v: number) {
  cancelAnimationFrame(valRaf[i]!)
  vals[i] = v
}
function countUp(o: Counter, to: number, { duration = 700, suffix = '' }: { duration?: number; suffix?: string } = {}) {
  const from = parseFloat(o.dv ?? o.text) || 0
  const t0 = performance.now()
  cancelAnimationFrame(o.raf)
  const step = (now: number) => {
    const k = Math.min(1, (now - t0) / duration),
      e = 1 - Math.pow(1 - k, 3)
    o.text = (from + (to - from) * e).toFixed(0) + suffix
    if (k < 1) o.raf = requestAnimationFrame(step)
    else o.dv = String(to)
  }
  o.raf = requestAnimationFrame(step)
}
function setInt(o: Counter, v: number, suffix = '') {
  cancelAnimationFrame(o.raf)
  o.text = v + suffix
  o.dv = String(v)
}

function growBars() {
  cancelAnimationFrame(barRaf)
  bars.forEach((b, i) => {
    cur[i] = 0
  })
  const t0 = performance.now(),
    D = 600
  const tick = (now: number) => {
    let done = true
    bars.forEach((b, i) => {
      const k = Math.min(1, Math.max(0, (now - t0 - (b.gi * 120 + b.mi * 40)) / D))
      if (k < 1) done = false
      cur[i] = b.value * (1 - Math.pow(1 - k, 3))
    })
    if (!done) barRaf = requestAnimationFrame(tick)
  }
  barRaf = requestAnimationFrame(tick)
}

function select(key: ConfigKey, user: boolean) {
  sel.value = key
  const anim = user && motion()
  rm.value = !motion()

  METRICS.forEach((m, i) => {
    const v = metricValue(key, m.key)
    if (anim) countBR(i, v)
    else setBR(i, v)
  })

  rows.forEach((r, i) => {
    const ok = passes(r.c, key),
      changed = r.ok !== null && r.ok !== ok
    r.ok = ok
    if (anim) countUp(r, r.c.rank[key], { duration: 500 }) // ordinal (º / #) vem de rag.tests.rank
    else setInt(r, r.c.rank[key])
    if (anim && changed)
      asEl(tagEls[i])?.animate(
        [
          { opacity: 0, transform: 'scale(.85)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 320, easing: EASE_EMPH },
      )
  })
  if (anim) countUp(pass, passCount(key), { duration: 500 })
  else setInt(pass, passCount(key))

  const gt = gate(key),
    gateChanged = gateOk.value !== gt.ok
  gateOk.value = gt.ok
  if (anim && gateChanged)
    gateStatus.value?.animate([{ transform: 'scale(.9)' }, { transform: 'none' }], { duration: 360, easing: EASE_EMPH })

  if (user) props.ctx.pulse()
}

select(BASELINE, false) // estado inicial completo: "Só vetorial", gate bloqueado

function enter() {
  intro.forEach((a) => a.cancel())
  intro = []
  select(BASELINE, false)
  if (!motion()) return
  growBars()
  METRICS.forEach((m, i) => {
    setBR(i, 0)
    countBR(i, metricValue(sel.value, m.key))
  })
  setInt(pass, 0)
  countUp(pass, passCount(sel.value), { duration: 600 })
  intro = rows.map((r, i) =>
    asEl(tagEls[i])!.animate(
      [
        { opacity: 0, transform: 'scale(.85)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 320, delay: 350 + 70 * i, easing: EASE_EMPH, fill: 'backwards' },
    ),
  )
  intro.push(
    gateStatus.value!.animate(
      [
        { opacity: 0, transform: 'scale(.9)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 360, delay: 800, easing: EASE_EMPH, fill: 'backwards' },
    ),
  )
}

function leave() {
  intro.forEach((a) => a.finish())
  intro = []
  cancelAnimationFrame(barRaf)
  bars.forEach((b, i) => {
    cur[i] = b.value
  })
  METRICS.forEach((m, i) => setBR(i, metricValue(sel.value, m.key)))
  setInt(pass, passCount(sel.value))
  rows.forEach((r) => setInt(r, r.c.rank[sel.value]))
}

onBeforeUnmount(() => {
  intro.forEach((a) => a.cancel())
  cancelAnimationFrame(barRaf)
  valRaf.forEach((id) => cancelAnimationFrame(id))
  cancelAnimationFrame(pass.raf)
  rows.forEach((r) => cancelAnimationFrame(r.raf))
})

defineExpose({ enter, leave } satisfies DemoExposed)
</script>

<style>
.demo-tests .ts {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: 940px minmax(0, 1fr);
  column-gap: 64px;
}
.demo-tests .ts-left,
.demo-tests .ts-right {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.demo-tests .seg > button {
  height: 54px;
  padding: 0 28px;
  font-size: 21px;
}
.demo-tests .ts-cards {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  margin-top: 38px;
}
.demo-tests .ts-card {
  padding: 2px 0 4px 24px;
  border-left: 1px solid var(--line-soft);
  min-width: 0;
}
.demo-tests .ts-card:first-child {
  padding-left: 0;
  border-left: 0;
}
.demo-tests .ts-clabel {
  display: flex;
  align-items: center;
  gap: 10px;
  font: 500 22px/1.2 var(--font);
  color: var(--ink-2);
  white-space: nowrap;
}
.demo-tests .ts-val {
  margin-top: 10px;
  font: 400 60px/1 var(--font);
  letter-spacing: -0.01em;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.demo-tests .ts-delta {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  margin-top: 12px;
  white-space: nowrap;
  color: var(--green-700);
}
.demo-tests .ts-delta .ms {
  font-size: 22px;
}
.demo-tests .ts-dnum {
  font: 500 20px/1 var(--font);
  font-variant-numeric: tabular-nums;
}
.demo-tests .ts-dtxt {
  margin-left: 4px;
  font: 400 18px/1 var(--font);
  color: var(--faint);
}
.demo-tests .ts-delta.base .ms,
.demo-tests .ts-delta.base .ts-dnum {
  display: none;
}
.demo-tests .ts-delta.base .ts-dtxt {
  margin-left: 0;
}
.demo-tests .ts-chart {
  display: block;
  margin-top: auto;
  overflow: visible;
}
.demo-tests .ts-grid {
  stroke: var(--line-soft);
  stroke-width: 1;
  shape-rendering: crispEdges;
}
.demo-tests .ts-axis {
  stroke: var(--line);
  stroke-width: 1;
  shape-rendering: crispEdges;
}
.demo-tests .ts-ylab {
  font: 400 18px var(--font);
  fill: var(--faint);
  text-anchor: end;
  dominant-baseline: middle;
}
.demo-tests .ts-xlab {
  font: 400 21px var(--font);
  fill: var(--muted);
  text-anchor: middle;
  transition: fill var(--dur) var(--ease);
}
.demo-tests .ts-group {
  cursor: pointer;
}
.demo-tests .ts-group.on .ts-xlab {
  fill: var(--ink);
  font-weight: 500;
}
.demo-tests .ts-bar {
  transition: fill var(--dur) var(--ease);
}
.demo-tests .ts-bar.c-blue {
  fill: var(--blue-100);
}
.demo-tests .ts-bar.c-red {
  fill: var(--red-100);
}
.demo-tests .ts-bar.c-yellow {
  fill: var(--yellow-100);
}
.demo-tests .ts-bar.c-green {
  fill: var(--green-100);
}
.demo-tests .ts-group.on .ts-bar.c-blue {
  fill: var(--blue);
}
.demo-tests .ts-group.on .ts-bar.c-red {
  fill: var(--red);
}
.demo-tests .ts-group.on .ts-bar.c-yellow {
  fill: var(--yellow);
}
.demo-tests .ts-group.on .ts-bar.c-green {
  fill: var(--green);
}
.demo-tests .ts-vlab {
  font: 500 18px var(--font);
  fill: var(--ink-2);
  text-anchor: middle;
  opacity: 0;
  transition: opacity var(--dur) var(--ease);
}
.demo-tests .ts-group.on .ts-vlab {
  opacity: 1;
}
.demo-tests .ts-hit {
  fill: transparent;
}
.demo-tests .ts.rm,
.demo-tests .ts.rm * {
  transition: none !important;
}
.demo-tests .ts-gate {
  display: flex;
  align-items: center;
  gap: 14px;
  height: 56px;
  padding: 0 8px 0 24px;
  border-radius: var(--r-pill);
  border: 1px solid var(--line);
  background: #fff;
}
.demo-tests .ts-gname {
  font: 500 21px/1 var(--font);
  color: var(--ink);
  white-space: nowrap;
}
.demo-tests .ts-grule {
  font: 400 21px/1 var(--font);
  color: var(--muted);
  white-space: nowrap;
}
.demo-tests .ts-gstatus {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 18px 0 14px;
  border-radius: var(--r-pill);
  background: var(--red-600);
  color: #fff;
  font: 500 20px/1 var(--font);
  white-space: nowrap;
  transition: background-color var(--dur) var(--ease);
}
.demo-tests .ts-gstatus .ms {
  font-size: 24px;
}
.demo-tests .ts-gate.ok .ts-gstatus {
  background: var(--green-600);
}
.demo-tests .ts-ghead {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-top: 38px;
}
.demo-tests .ts-gtitle {
  font: 500 26px/1.2 var(--font);
  color: var(--ink);
}
.demo-tests .ts-gcount {
  font: 400 22px/1.2 var(--font);
  color: var(--muted);
}
.demo-tests .ts-gcount b {
  font-weight: 500;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.demo-tests .ts-gcols {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 72px 120px;
  column-gap: 16px;
  align-items: center;
}
.demo-tests .ts-gh {
  margin-top: 18px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--line);
  font: 500 18px/1.2 var(--font);
  color: var(--faint);
  white-space: nowrap;
}
.demo-tests .ts-gh span:nth-child(2) {
  text-align: right;
}
.demo-tests .ts-case {
  height: 92px;
  border-bottom: 1px solid var(--line-soft);
}
.demo-tests .ts-q {
  font: 400 22px/1.25 var(--font);
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.demo-tests .ts-doc {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
  font: 400 18px/1.25 var(--font);
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
}
.demo-tests .ts-doc .ms {
  font-size: 18px;
  color: var(--faint);
}
.demo-tests .ts-doc span:last-child {
  overflow: hidden;
  text-overflow: ellipsis;
}
.demo-tests .ts-rank {
  text-align: right;
  font: 400 22px/1 var(--font);
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
}
.demo-tests .ts-case .tag {
  justify-self: end;
  font-size: 18px;
  height: 34px;
  padding: 0 14px 0 10px;
}
.demo-tests .ts-note {
  margin-top: auto;
  font: 400 18px/1.4 var(--font);
  color: var(--faint);
}
</style>
