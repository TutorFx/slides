<template>
  <div
    ref="root"
    class="demo demo-parse accent-blue"
    :class="{ hymark, fixed, hov: !!hovK, instant }"
    style="width: 100%; height: 100%"
    @pointerover="onOver"
    @mouseover="onOver"
    @pointerleave="hover(null)"
  >
    <div class="paper">
      <div
        v-for="(L, i) in lines"
        :key="i"
        :ref="(el) => (lineEls[i] = el)"
        :class="[L.cls, { cut: isCut(i) }]"
        :style="{ ...L.style, letterSpacing: lineLS[i] }"
      >
        <template v-if="L.kind === 'runs' || L.kind === 'row'"
          ><span v-for="(it, j) in L.items" :key="j">{{ it }}</span></template
        >
        <template v-else-if="L.kind === 'bul'"><span class="bm">•</span>{{ L.text }}</template>
        <span v-else-if="L.kind === 'hd'" class="tx">{{ L.text }}</span>
        <template v-for="(sg, j) in L.segs" v-else :key="'s' + j"
          ><span v-if="sg.hy2 != null" class="hy2">{{ sg.hy2 }}</span
          ><span v-else-if="sg.hy1 != null" class="hy1"
            ><span class="hw">{{ sg.hy1 }}</span><span class="dash">-</span></span
          ><template v-else>{{ sg.t }}</template></template
        >
      </div>
      <div class="ov">
        <div
          v-for="(rg, i) in regions"
          :key="rg.k"
          :class="['box', rg.cls, { in: boxIn[rg.k], hl: hl(rg.k) }]"
          :data-k="rg.k"
          :style="geo[rg.k]"
        >
          <div class="fr" :style="{ clipPath: clipOf(rg.k) }" />
          <span :ref="(el) => (labEls[i] = el)" class="lab">{{ t(rg.label) }}</span>
        </div>
        <div v-if="fix" class="fx" :class="{ hl: hl('hyph') }" data-k="hyph" :style="fxStyle">{{ fix.word }}</div>
        <div class="scan" :style="{ top: scanTop, opacity: scanOp }" />
      </div>
    </div>
    <div class="side">
      <div class="bar">
        <div class="seg">
          <button v-for="[v, label] in SEG" :key="v" :class="{ on: v === view }" :data-v="v" @click="setView(v)">
            {{ t(label) }}
          </button>
        </div>
        <button class="btn btn-run" @click="run(240)">
          <span class="ms">{{ ran ? 'replay' : 'play_arrow' }}</span
          ><span>{{ ran ? t('rag.parse.runAgain') : t('rag.parse.run') }}</span>
        </button>
      </div>
      <div class="views">
        <!-- blocks -->
        <div ref="vBlocks" class="view v-blocks" :class="{ hidden: view !== 'blocks' }">
          <div v-for="c in cards" :key="c.k" :class="['blk', c.cls, { in: outIn[c.k], hl: hl(c.k) }]" :data-k="c.k">
            <div>
              <span :class="['tag', { neutral: c.neutral }]"><span class="ms">{{ c.icon }}</span>{{ t(c.label) }}</span>
            </div>
            <div class="b-body">
              <div v-if="c.type === 'heading'" class="b-h">{{ c.b.text }}</div>
              <p v-else-if="c.type === 'paragraph'" class="b-p">
                <template v-for="(sg, j) in c.segs" :key="j"
                  ><span v-if="sg.fix" class="fxw" :class="{ hl: hl('hyph') }" data-k="hyph"
                    >{{ sg.fix.head }}<span class="raw">- </span>{{ sg.fix.tail }}</span
                  ><template v-else>{{ sg.t }}</template></template
                >
              </p>
              <table v-else-if="c.type === 'table'" class="table b-t">
                <thead>
                  <tr>
                    <th v-for="(h, j) in c.b.header" :key="j" :class="c.num[j] ? 'num' : null">{{ h }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(r, ri) in c.b.rows" :key="ri">
                    <td v-for="(d, j) in r" :key="j" :class="c.num[j] ? 'num' : null">{{ d }}</td>
                  </tr>
                </tbody>
              </table>
              <ul v-else-if="c.type === 'list'" class="b-l">
                <li v-for="(it, j) in c.b.items" :key="j">{{ it }}</li>
              </ul>
              <div v-else class="m">
                <div class="kvs">
                  <span v-for="[k, v] in kvs" :key="k" class="kv"
                    ><span class="kv-k">{{ t(k) }}</span><span class="kv-v">{{ v }}</span></span
                  >
                </div>
                <div class="nz">
                  <span class="nz-l">{{ t('rag.parse.noiseRemoved') }}</span>
                  <span
                    v-for="n in R.noise_removed"
                    :key="n"
                    class="tag accent-red"
                    :class="{ hl: hl(NOISE_KEY[n]) }"
                    :data-k="NOISE_KEY[n]"
                    >{{ t(NOISE_LABEL[n]) }}</span
                  >
                </div>
              </div>
            </div>
            <div class="blk-meta">{{ metaText(c.meta) }}</div>
          </div>
        </div>
        <!-- JSON / Markdown -->
        <div
          v-for="cv in codeViews"
          :key="cv.v"
          :ref="(el) => (codeEls[cv.v] = el)"
          :class="[cv.cls, { hidden: view !== cv.v }]"
        >
          <div
            v-for="(l, i) in cv.lines"
            :key="i"
            :class="['cl', l.k ? tyOf[l.k] : null, { in: l.k && outIn[l.k], hl: l.k && hl(l.k) }]"
            :data-k="l.k || undefined"
            :style="{ '--i': l.ind || 0 }"
          >
            <template v-for="([c, t], j) in l.toks" :key="j"
              ><span v-if="c" :class="c">{{ t }}</span><template v-else>{{ t }}</template></template
            >
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import type { DemoCtx, DemoExposed } from '#layers/core/types/deck'
import type { Block, BlockType, ParagraphSeg, Tok, UiText } from '../../lib/logic/parse'
import {
  PAGE,
  parsePage,
  jsonLines,
  markdownLines,
  mdToks,
  paragraphSegs,
  pageLineViews,
  TYPES,
  NOISE_LABEL,
  NOISE_KEY,
  isNumCol,
} from '../../lib/logic/parse'

const props = defineProps<{ ctx: DemoCtx }>()
const { t, locale } = useI18n()
/** meta de um card (chave + parâmetros); números com o separador de milhar do idioma */
const metaText = (m: UiText | null) => {
  if (!m) return ''
  const params = Object.fromEntries(
    Object.entries(m.params || {}).map(([k, v]) => [k, typeof v === 'number' ? v.toLocaleString(locale.value) : v]),
  )
  return m.n == null ? t(m.key, params) : t(m.key, params, m.n)
}

type View = 'blocks' | 'json' | 'md'
/** Região detectada na página: ruído (removido) ou bloco. src = índices das linhas da página. */
interface Region {
  k: string
  src: number[]
  label: string
  cls: string
  noise?: boolean
  tight?: boolean
}
interface CardBase {
  k: string
  cls: string
  label: string
  icon: string
  meta: UiText | null
  neutral: boolean
}
/** Card de bloco: type, b, segs e num correlacionados (o template estreita por c.type). */
type BlockCard = {
  [K in BlockType]: CardBase & {
    type: K
    b: Extract<Block, { type: K }>
    segs: K extends 'paragraph' ? ParagraphSeg[] : null
    num: K extends 'table' ? boolean[] : null
  }
}[BlockType]
type Card = BlockCard | (CardBase & { type: 'meta' })
interface CodeLine {
  k?: string
  ind?: number
  toks: Tok[]
}
type ElRef = Element | ComponentPublicInstance | null
/** refs de função (:ref="(el) => ...") em elementos nativos: sempre HTMLElement quando usados */
const asEl = (r: ElRef | undefined) => r as HTMLElement

const PAD = { x: 8, t: 13, b: 8 } // region box padding around the ink
const T_SCAN = 2600 // ms, top → bottom of the page
const SEG: [View, string][] = [
  ['blocks', 'rag.parse.view.blocks'],
  ['json', 'rag.parse.view.json'],
  ['md', 'rag.parse.view.md'],
]

/* ---------- static model ---------- */
const R = parsePage(PAGE)
const keyOf = (i: number) => 'b' + i
const tyOf: Record<string, string> = { meta: 'ty-meta' }
R.blocks.forEach((b, i) => {
  tyOf[keyOf(i)] = TYPES[b.type].cls
})
const paraIdx = R.blocks.findIndex((b) => b.fixes && b.fixes.length)
const fix = paraIdx >= 0 ? (R.blocks[paraIdx]?.fixes?.[0] ?? null) : null
const lines = pageLineViews(PAGE, R)
const regions: Region[] = [
  ...R.noise.map((n) => ({ k: n.type, src: n.src, noise: true, label: 'rag.parse.removed', cls: 'noise accent-red' })),
  ...R.blocks.map((b, i) => ({
    k: keyOf(i),
    src: b.src,
    label: TYPES[b.type].label,
    cls: TYPES[b.type].cls,
    tight: b.type === 'heading',
  })),
]
const cards: Card[] = [
  ...R.blocks.map((b, i) => {
    const T = TYPES[b.type]
    // o TS não acompanha a correlação b.type ↔ segs/num construída pelos ternários
    return {
      k: keyOf(i),
      type: b.type,
      b,
      cls: T.cls,
      label: T.label,
      icon: T.icon,
      meta: T.meta(b),
      neutral: /ty-(para|meta)/.test(T.cls),
      segs: b.type === 'paragraph' ? paragraphSegs(b) : null,
      num: b.type === 'table' ? b.header.map((_, j) => isNumCol(b.rows, j)) : null,
    } as BlockCard
  }),
  { k: 'meta', type: 'meta', cls: 'ty-meta', label: 'rag.parse.type.meta', icon: 'sell', meta: null, neutral: true },
]
const kvs: [string, string | null][] = [
  ['rag.parse.kv.source', R.source],
  ['rag.parse.kv.page', String(R.page)],
  ['rag.parse.kv.section', R.section],
]
const codeViews: { v: Exclude<View, 'blocks'>; cls: string; lines: CodeLine[] }[] = [
  { v: 'json', cls: 'view code cv', lines: jsonLines(R) },
  { v: 'md', cls: 'view code cv md', lines: markdownLines(R).map((l) => ({ ...l, toks: mdToks(l) })) },
]

/* ---------- reactive state ---------- */
const root = ref<HTMLElement | null>(null),
  vBlocks = ref<HTMLElement | null>(null)
const lineEls: ElRef[] = [],
  labEls: ElRef[] = [],
  codeEls: Record<string, ElRef> = {}
const view = ref<View>('blocks'),
  ran = ref(false)
const hymark = ref(false),
  fixed = ref(false),
  instant = ref(false)
const boxIn = reactive<Record<string, boolean>>({}) // region k → detected (box visible)
const outIn = reactive<Record<string, boolean>>({}) // block/meta k → card + code lines revealed
const cutK = reactive<Record<string, boolean>>({}) // noise region k → its page lines struck through
const reveal = reactive<Record<string, number>>({}) // region k → 0..1 (frame clip)
const geo = reactive<Record<string, Record<string, string>>>({}) // region k → box geometry style
const lineLS = reactive<string[]>([]) // per page line: letter-spacing
const fxStyle = reactive<Record<string, string>>({})
const scanTop = ref('0px'),
  scanOp = ref('0')

const lineCutBy = new Map<number, string>()
regions.forEach((rg) => rg.noise && rg.src.forEach((i) => lineCutBy.set(i, rg.k)))
const isCut = (i: number) => lineCutBy.has(i) && !!cutK[lineCutBy.get(i)!]
const clipOf = (k: string) =>
  reveal[k] == null || reveal[k] >= 1 ? '' : `inset(0 0 ${((1 - reveal[k]) * 100).toFixed(2)}% 0)`

/* ---------- view switch ---------- */
function setView(v: View) {
  if (v === view.value) return
  view.value = v
  const el = asEl(v === 'blocks' ? vBlocks.value : codeEls[v])
  if (!props.ctx.reducedMotion)
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2,0,0,1)' })
}

/* ---------- geometry ---------- */
let hy2Mid = 0
const rgBox: Record<string, { top: number; bottom: number; mid: number; right: number }> = {} // region k → { top, bottom, mid, right }
function layout() {
  lines.forEach((L, i) => {
    if (L.kind === 'row' || L.kind === 'runs') return
    const el = asEl(lineEls[i])
    el.style.letterSpacing = ''
    const over = el.scrollWidth - el.clientWidth
    const ls = over > 1 ? (-over / el.textContent.length).toFixed(3) + 'px' : ''
    el.style.letterSpacing = ls // measured below in this same pass
    lineLS[i] = ls
  })
  for (const rg of regions) {
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity
    for (const i of rg.src) {
      const el = asEl(lineEls[i]),
        tx = rg.tight ? el.querySelector<HTMLElement>('.tx') : null
      const x = el.offsetLeft + (tx ? tx.offsetLeft : 0),
        w = tx ? tx.offsetWidth : el.offsetWidth
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x + w)
      y0 = Math.min(y0, el.offsetTop)
      y1 = Math.max(y1, el.offsetTop + el.offsetHeight)
    }
    const b = (rgBox[rg.k] = { top: y0 - PAD.t, bottom: y1 + PAD.b, mid: (y0 + y1) / 2, right: x1 + PAD.x })
    geo[rg.k] = {
      left: x0 - PAD.x + 'px',
      top: b.top + 'px',
      width: x1 - x0 + 2 * PAD.x + 'px',
      height: b.bottom - b.top + 'px',
    }
  }
  if (fix) {
    const pr = rgBox[keyOf(paraIdx)]!
    Object.assign(fxStyle, { right: PAGE.width - pr.right + 10 + 'px', top: pr.top - 11 + 'px' })
    const l2 = asEl(lineEls[fix.lines[1]])
    hy2Mid = l2.offsetTop + l2.offsetHeight / 2
  }
}

/* ---------- states ----------
   One clock drives everything during a run (scan line, box reveal,
   events), so the line and the boxes/cards can never drift apart.   */
let raf = 0,
  tmo: ReturnType<typeof setTimeout> | 0 = 0,
  t0 = 0,
  events: { t: number; fn: () => void }[] = []
// rAF for smooth frames; the timeout keeps the clock going where rAF is
// paused (hidden tab, headless capture). Whichever fires first wins.
const tick = () => {
  cancelAnimationFrame(raf)
  clearTimeout(tmo)
  raf = tmo = 0
  frame(performance.now())
}
const schedule = () => {
  raf = requestAnimationFrame(tick)
  tmo = setTimeout(tick, 32)
}
const hideScan = () => {
  scanOp.value = '0'
  scanTop.value = '0px'
}
const clearMap = (m: Record<string, unknown>) => Object.keys(m).forEach((k) => delete m[k])

function stop() {
  cancelAnimationFrame(raf)
  clearTimeout(tmo)
  raf = tmo = 0
  events = []
}
/** Applies a state change with transitions disabled (like adding .instant, mutating, reflowing). */
function instantly(fn: () => void) {
  instant.value = true
  fn()
  nextTick(() => {
    void root.value?.offsetWidth
    instant.value = false
  })
}
function reset() {
  hideScan()
  hymark.value = false
  fixed.value = false
  clearMap(boxIn)
  clearMap(outIn)
  clearMap(cutK)
  regions.forEach((rg) => {
    reveal[rg.k] = 0
  })
}
function showFinal() {
  stop()
  instantly(() => {
    hideScan()
    hymark.value = false
    fixed.value = true
    regions.forEach((rg) => {
      reveal[rg.k] = 1
      boxIn[rg.k] = true
      if (rg.noise) cutK[rg.k] = true
    })
    cards.forEach((c) => {
      outIn[c.k] = true
    })
  })
}
function detect(rg: Region, i: number) {
  reveal[rg.k] = 0
  boxIn[rg.k] = true
  asEl(labEls[i]).animate(
    [
      { opacity: 0, transform: 'scale(.7)' },
      { opacity: 1, transform: 'none' },
    ],
    { duration: 260, easing: 'cubic-bezier(.05,.7,.1,1)' },
  )
}
function frame(now: number) {
  const elapsed = now - t0,
    H = PAGE.height
  if (elapsed >= 0) {
    const y = Math.min(1, elapsed / T_SCAN) * H
    scanTop.value = y + 'px'
    scanOp.value = String(
      elapsed < 90 ? elapsed / 90 : elapsed > T_SCAN - 160 ? Math.max(0, (T_SCAN - elapsed) / 160) : 1,
    )
    for (const rg of regions) {
      const b = rgBox[rg.k]! // layout() mediu todas as regiões
      if (boxIn[rg.k] && reveal[rg.k]! < 1) reveal[rg.k] = Math.max(0, Math.min(1, (y - b.top) / (b.bottom - b.top)))
    }
    while (events.length && events[0]!.t <= elapsed) events.shift()!.fn()
  }
  if (events.length || elapsed < T_SCAN) schedule()
}
function run(delay: number) {
  stop()
  hover(null)
  if (props.ctx.reducedMotion) {
    props.ctx.pulse()
    showFinal()
    ran.value = true
    return
  }
  reset()
  layout()
  const tAt = (y: number) => Math.max(0, Math.min(1, y / PAGE.height)) * T_SCAN
  const ev: typeof events = [{ t: 0, fn: () => props.ctx.pulse() }]
  regions.forEach((rg, i) => {
    const b = rgBox[rg.k]!
    ev.push({ t: tAt(b.top + 4), fn: () => detect(rg, i) })
    ev.push({
      t: tAt(b.mid) + 80,
      fn: () => {
        if (rg.noise) cutK[rg.k] = true
        else outIn[rg.k] = true
      },
    })
  })
  if (fix) {
    ev.push({
      t: tAt(hy2Mid),
      fn: () => {
        hymark.value = true
      },
    })
    ev.push({
      t: tAt(hy2Mid) + 520,
      fn: () => {
        hymark.value = false
        fixed.value = true
      },
    })
  }
  ev.push({
    t: T_SCAN + 80,
    fn: () => {
      outIn.meta = true
      ran.value = true
    },
  })
  events = ev.sort((a, b) => a.t - b.t)
  t0 = performance.now() + delay
  schedule()
}

/* ---------- hover sync (page ⇄ output) ---------- */
const paraKey = paraIdx >= 0 ? keyOf(paraIdx) : null
const REL: Record<string, (string | null)[]> = {
  header: ['header', 'meta'],
  footer: ['footer', 'meta'],
  meta: ['meta', 'header', 'footer', 'hyph'],
  hyph: ['hyph', 'meta', paraKey],
}
if (paraKey) REL[paraKey] = [paraKey, 'hyph']
const hovK = ref<string | null>(null)
const hlSet = computed(() => new Set(hovK.value ? REL[hovK.value] || [hovK.value] : []))
const hl = (k: string) => hlSet.value.has(k)
function hover(k: string | null) {
  hovK.value = k
}
function onOver(e: Event) {
  const tg = e.target as Element // alvo de pointerover/mouseover; o teste de closest cobre nós sem ele
  const el = tg.closest && tg.closest<HTMLElement>('[data-k]')
  hover(el && root.value!.contains(el) ? el.dataset.k! : null) // [data-k] garante dataset.k
}

/* ---------- initial state: complete result ---------- */
onMounted(() => {
  layout()
  showFinal()
  if (document.fonts && document.fonts.ready)
    document.fonts.ready.then(() => {
      if (root.value) layout()
    })
})
onBeforeUnmount(stop)

defineExpose({
  enter() {
    layout()
    run(600)
  },
  leave() {
    stop()
    hover(null)
    showFinal()
  },
} satisfies DemoExposed)
</script>

<style>
.demo-parse {
  display: flex;
  gap: 80px;
}

/* ---------- the page ---------- */
.demo-parse .paper {
  position: relative;
  flex: none;
  width: 512px;
  height: 724px;
  margin-top: 3px;
  background: #fff;
  border-radius: 4px;
  box-shadow: var(--e2);
  color: var(--grey-800);
}
.demo-parse .pl {
  position: absolute;
  left: 44px;
  width: 424px;
  white-space: nowrap;
  transition: opacity 300ms var(--ease);
}
.demo-parse .pl.j {
  text-align: justify;
  text-align-last: justify;
}
.demo-parse .pl.hd {
  color: var(--grey-900);
}
.demo-parse .pl.hd .tx {
  display: inline-block;
}
.demo-parse .pl.runs {
  display: flex;
  justify-content: space-between;
  color: var(--grey-600);
}
.demo-parse .pl.runs.below {
  padding-bottom: 8px;
  border-bottom: 1px solid var(--grey-300);
}
.demo-parse .pl.runs.above {
  padding-top: 8px;
  border-top: 1px solid var(--grey-300);
}
.demo-parse .pl.runs > span {
  text-decoration: line-through 2px transparent;
  transition: text-decoration-color 300ms var(--ease);
}
.demo-parse .pl.cut {
  opacity: 0.55;
}
.demo-parse .pl.cut > span {
  text-decoration-color: var(--red);
}
.demo-parse .pl.row {
  display: grid;
  grid-template-columns: 148px 148px 1fr;
  align-items: center;
  border: 1px solid var(--grey-400);
  border-top: 0;
}
.demo-parse .pl.row.th {
  border-top: 1px solid var(--grey-400);
  background: var(--grey-100);
  color: var(--grey-900);
  font-weight: 500;
}
.demo-parse .pl.row > span {
  height: 100%;
  display: flex;
  align-items: center;
  padding: 0 12px;
}
.demo-parse .pl.row > span + span {
  border-left: 1px solid var(--grey-400);
}
.demo-parse .pl.bul {
  padding-left: 24px;
}
.demo-parse .pl.bul .bm {
  position: absolute;
  left: 5px;
}
.demo-parse .hw,
.demo-parse .hy2 {
  border-radius: 3px;
  transition:
    background-color 250ms var(--ease),
    color 250ms var(--ease);
}
.demo-parse .dash {
  transition:
    opacity 250ms var(--ease),
    color 250ms var(--ease);
}
.demo-parse.hymark .hw,
.demo-parse.hymark .hy2 {
  background: var(--red-50);
  color: var(--red-700);
}
.demo-parse.hymark .dash {
  color: var(--red-600);
}
.demo-parse.fixed .hw,
.demo-parse.fixed .hy2 {
  background: var(--blue-50);
  color: var(--blue-700);
}
.demo-parse.fixed .dash {
  opacity: 0;
}

/* region boxes (overlay) */
.demo-parse .ov {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.demo-parse .box {
  position: absolute;
  border-radius: 8px;
  opacity: 0;
  transition:
    opacity 220ms var(--ease),
    background-color 200ms var(--ease);
}
.demo-parse .box.in {
  opacity: 1;
  pointer-events: auto;
}
.demo-parse .box .fr {
  position: absolute;
  inset: 0;
  border: 2px solid var(--accent);
  border-radius: inherit;
}
.demo-parse .box.noise .fr {
  border-style: dashed;
}
.demo-parse .box .lab {
  position: absolute;
  left: 10px;
  top: -11px;
  height: 22px;
  padding: 0 8px;
  border-radius: 6px;
  background: var(--accent-strong);
  color: var(--on-accent);
  font: 500 14px/22px var(--font);
  white-space: nowrap;
}
.demo-parse .box.hl {
  background: color-mix(in srgb, var(--accent) 10%, transparent);
}
.demo-parse.hov .box.in:not(.hl) {
  opacity: 0.22;
}
.demo-parse .fx {
  position: absolute;
  height: 22px;
  padding: 0 9px;
  border-radius: 6px;
  pointer-events: auto;
  background: var(--blue-50);
  color: var(--blue-700);
  box-shadow: inset 0 0 0 1px var(--blue-100);
  font: 500 14px/22px var(--font);
  white-space: nowrap;
  opacity: 0;
  transform: translateY(6px);
  transition:
    opacity 250ms var(--ease),
    transform 300ms var(--ease-emph);
}
.demo-parse.fixed .fx {
  opacity: 1;
  transform: none;
}
.demo-parse.hov .fx:not(.hl) {
  opacity: 0.22;
}
.demo-parse .scan {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 2px;
  margin-top: -1px;
  background: var(--accent);
  opacity: 0;
}

/* ---------- output side ---------- */
.demo-parse .side {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 24px;
  padding-bottom: 3px;
}
.demo-parse .bar {
  flex: none;
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.demo-parse .views {
  position: relative;
  flex: 1;
  min-height: 0;
}
.demo-parse .view {
  position: absolute;
  inset: 0;
}
.demo-parse .view.cv {
  bottom: auto;
  max-height: 100%;
}
.demo-parse .v-blocks {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 14px;
}

.demo-parse .blk {
  display: grid;
  grid-template-columns: 156px 1fr auto;
  column-gap: 24px;
  align-items: start;
  padding: 18px 24px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: var(--r-m);
  transition:
    opacity 380ms var(--ease-emph),
    transform 380ms var(--ease-emph),
    border-color 200ms var(--ease),
    background-color 200ms var(--ease);
}
.demo-parse .blk:not(.in) {
  opacity: 0;
  transform: translateX(-20px);
  transition-duration: 180ms;
}
.demo-parse .blk .tag {
  margin-top: 1px;
}
.demo-parse .blk-meta {
  font: 400 18px/34px var(--font);
  color: var(--faint);
  white-space: nowrap;
}
.demo-parse .ty-para,
.demo-parse .ty-meta {
  --accent: var(--grey-600);
  --accent-strong: var(--grey-700);
  --accent-text: var(--grey-800);
  --accent-soft: var(--grey-100);
  --accent-soft-2: var(--grey-200);
  --on-accent: #fff;
}
.demo-parse .blk.ty-meta {
  background: var(--surface);
  border-color: transparent;
}
.demo-parse .b-h {
  font: 500 30px/34px var(--font);
  color: var(--ink);
}
.demo-parse .b-p {
  font: 400 21px/31px var(--font);
  color: var(--ink-2);
}
.demo-parse .fxw {
  border-radius: 4px;
  padding: 0 2px;
  background: var(--blue-50);
  color: var(--blue-700);
  transition: background-color 250ms var(--ease);
}
.demo-parse .fxw .raw {
  color: var(--red-600);
}
.demo-parse.fixed .fxw .raw {
  display: none;
}
.demo-parse:not(.fixed) .fxw {
  background: var(--red-50);
  color: var(--ink-2);
}
.demo-parse .b-t {
  width: auto;
  font-size: 20px;
}
.demo-parse .b-t th {
  padding: 6px 48px 10px 0;
}
.demo-parse .b-t td {
  padding: 9px 48px 9px 0;
}
.demo-parse .b-t th:last-child,
.demo-parse .b-t td:last-child {
  padding-right: 0;
}
.demo-parse .b-l {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.demo-parse .b-l li {
  position: relative;
  padding-left: 26px;
  font: 400 21px/31px var(--font);
  color: var(--ink-2);
}
.demo-parse .b-l li::before {
  content: '';
  position: absolute;
  left: 4px;
  top: 12px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--accent);
}
.demo-parse .m {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.demo-parse .kvs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 32px;
  font: 400 20px/34px var(--font);
}
.demo-parse .kv-k {
  color: var(--faint);
  margin-right: 10px;
  font-size: 18px;
}
.demo-parse .kv-v {
  color: var(--ink);
  font-family: var(--mono);
  font-size: 19px;
}
.demo-parse .nz {
  display: flex;
  align-items: center;
  gap: 10px;
}
.demo-parse .nz-l {
  font: 400 18px/1 var(--font);
  color: var(--faint);
  margin-right: 4px;
}
.demo-parse .nz .tag {
  transition:
    background-color 200ms var(--ease),
    color 200ms var(--ease);
}
.demo-parse .blk.hl .nz .tag.hl {
  background: var(--red-600);
  color: #fff;
}
.demo-parse.hov .blk.in:not(.hl) {
  opacity: 0.38;
}
.demo-parse .blk.hl {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.demo-parse .blk.ty-meta.hl {
  border-color: var(--grey-500);
  background: var(--grey-100);
}
.demo-parse .blk.hl > div > .tag {
  background: var(--accent-soft-2);
}

/* code views */
.demo-parse .cv {
  padding: 22px 0;
  font: 400 19px/28px var(--mono);
  white-space: normal;
}
.demo-parse .cl {
  min-height: 28px;
  white-space: pre-wrap;
  padding: 0 28px 0 calc(28px + (var(--i, 0) + 2) * 1ch);
  text-indent: -2ch;
  transition:
    opacity 260ms var(--ease),
    background-color 200ms var(--ease);
}
.demo-parse .cv.md .cl {
  padding-left: 28px;
  text-indent: 0;
}
.demo-parse .cl[data-k]:not(.in) {
  opacity: 0;
}
.demo-parse .cl .p {
  color: var(--faint);
}
.demo-parse .cl .b {
  color: var(--ink);
  font-weight: 500;
}
.demo-parse.hov .cl.in:not(.hl) {
  opacity: 0.35;
}
.demo-parse .cl.hl {
  background: var(--accent-soft);
}

.demo-parse.instant,
.demo-parse.instant * {
  transition: none !important;
}
</style>
