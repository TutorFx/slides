<template>
  <div
    ref="root"
    class="demo demo-indexing accent-yellow"
    :class="{ 'ix-hovering': hovering }"
    style="width: 100%; height: 100%"
    @pointerover="onOver"
    @pointerleave="clearHL"
  >
    <div class="ix-g ix-top">
      <div class="ix-k">{{ t('rag.indexing.chunk') }}</div>
      <input
        v-model="text"
        class="field"
        type="text"
        maxlength="140"
        spellcheck="false"
        autocomplete="off"
        :aria-label="t('rag.indexing.chunk')"
        @input="onInput"
        @keydown="onKey"
      />
      <div class="ix-ex">
        <span class="ix-ex-l">{{ t('rag.indexing.examplesLabel') }}</span>
        <button
          v-for="(ex, i) in EXAMPLES"
          :key="i"
          class="chip"
          :class="{ on: ex.text === shownText }"
          type="button"
          @click="pick(ex)"
        >
          {{ t(`rag.indexing.examples.${ex.key}`) }}
        </button>
      </div>
    </div>

    <section class="ix-lane ix-dense">
      <div class="ix-g ix-head">
        <div class="ix-title">
          <b>{{ t('rag.indexing.dense.title') }}<i> · embedding</i></b>
          <span>{{ t('rag.indexing.dense.sub') }}</span>
        </div>
        <div class="ix-rl">
          <span>{{ t('rag.indexing.dense.vector') }}<small>{{ t('rag.indexing.dense.dims') }}</small></span>
          <span class="ix-leg"
            ><i style="background: var(--red-600)" /><i style="background: var(--red-100)" />−<i
              style="background: var(--blue-100); margin-left: 6px"
            /><i style="background: var(--blue-600)" />+</span
          >
        </div>
      </div>
      <div class="ix-g ix-body">
        <div class="ix-k">WordPiece<small>{{ wpCount }}</small></div>
        <div ref="wpBox" class="ix-wp">
          <span v-for="g in shownGroups" :key="gen + ':' + g.i" class="ix-grp">
            <template v-for="(p, k) in g.list" :key="k">
              <span v-if="p.kind === 'special'" class="ix-tok sp"
                ><span class="ix-chip">{{ p.t }}</span><span class="ix-id">{{ p.id }}</span></span
              >
              <span
                v-else
                class="ix-tok"
                :class="{ hl: hlSpan(p.s, p.e) }"
                data-hk="tok"
                :data-s="p.s"
                :data-e="p.e"
                :data-ws="p.ws"
                :data-we="p.we"
                ><span v-if="p.kind === 'cont'" class="ix-chip"><span class="ix-hh">##</span>{{ p.t.slice(2) }}</span
                ><span v-else class="ix-chip">{{ p.t }}</span><span class="ix-id">{{ p.id }}</span></span
              >
            </template>
          </span>
          <span v-if="wpMore" :key="gen + ':more'" class="ix-tok"
            ><span class="ix-chip ix-more">{{ wpHidden ? '+' + nInt.format(wpHidden) : '' }}</span
            ><span class="ix-id">{{ ' ' }}</span></span
          >
          <span v-if="sepGroup" :key="gen + ':sep'" class="ix-grp">
            <span v-for="(p, k) in sepGroup.list" :key="k" class="ix-tok sp"
              ><span class="ix-chip">{{ p.t }}</span><span class="ix-id">{{ p.id }}</span></span
            >
          </span>
        </div>
        <div class="ix-arr">
          <span class="ms">arrow_forward</span>
          <small>{{ t('rag.indexing.dense.encoder') }}</small>
        </div>
        <div class="ix-vec">
          <div ref="heatEl" class="ix-heat" :title="t('rag.indexing.dense.heatTitle')">
            <i v-for="(c, i) in heatColors" :key="i" :style="{ backgroundColor: c }" />
          </div>
          <div class="ix-nn">
            <div class="ix-nn-h">{{ t('rag.indexing.dense.neighbors') }}</div>
            <div ref="nnList" class="ix-nn-list">
              <div v-for="d in nn" :key="d.id" class="ix-nn-row" :data-nn="d.id">
                <div class="ix-nn-t">{{ d.text }}</div>
                <div class="ix-nn-b">
                  <span class="ix-doc">{{ d.id }}</span>
                  <span class="ix-bar"><i :style="{ width: d.width }" /></span>
                  <span class="ix-nn-v">{{ f2.format(d.val) }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="ix-lane ix-sparse">
      <div class="ix-g ix-head">
        <div class="ix-title">
          <b>{{ t('rag.indexing.sparse.title') }}<i> · BM25</i></b>
          <span>{{ t('rag.indexing.sparse.sub') }}</span>
        </div>
        <div class="ix-rl">
          <span>{{ t('rag.indexing.sparse.inverted') }}<small>{{ idxCount }}</small></span>
          <span class="ix-leg"><span class="ix-doc new">d5</span>{{ t('rag.indexing.sparse.thisChunk') }}</span>
        </div>
      </div>
      <div class="ix-g ix-body">
        <div class="ix-steps3">
          <div class="ix-k">
            {{ t('rag.indexing.sparse.lower') }}<small>{{ t('rag.indexing.sparse.noAccents') }}</small>
          </div>
          <div class="ix-k">{{ t('rag.indexing.sparse.stopwords') }}<small>{{ stopCount }}</small></div>
          <div class="ix-k">{{ t('rag.indexing.sparse.stemming') }}<small>{{ termCount }}</small></div>
        </div>
        <div ref="chainBox" class="ix-chain">
          <div
            v-for="(tm, i) in shownCols"
            :key="gen + ':' + i"
            class="ix-col"
            :class="{ hl: hlSpan(tm.s, tm.e) }"
            data-hk="col"
            :data-s="tm.s"
            :data-e="tm.e"
          >
            <div class="ix-cell"><span class="ix-chip">{{ tm.w }}</span></div>
            <div class="ix-cell"><span class="ix-chip" :class="{ stop: tm.stop }">{{ tm.w }}</span></div>
            <div v-if="tm.stop" class="ix-cell c3"><span class="ix-gone" /></div>
            <div v-else class="ix-cell c3">
              <span class="ix-chip ix-term">{{ tm.stem }}</span
              ><span v-if="tm.stem !== tm.w" class="ix-orig">{{ tm.w }}</span>
            </div>
          </div>
          <span v-if="!terms.length" :key="gen + ':empty'" class="ix-empty">{{
            t('rag.indexing.sparse.noWords')
          }}</span>
          <div v-if="colMore" :key="gen + ':more'" class="ix-col">
            <div class="ix-cell">
              <span class="ix-chip ix-more">{{ colHidden ? '+' + nInt.format(colHidden) : '' }}</span>
            </div>
          </div>
        </div>
        <div class="ix-arr">
          <span class="ms">arrow_forward</span>
          <small>{{ t('rag.indexing.sparse.indexer') }}</small>
        </div>
        <div ref="tbl" class="ix-tbl">
          <div :key="gen + ':th'" class="ix-tr ix-th">
            <span>{{ t('rag.indexing.sparse.term') }}</span><span>{{ t('rag.indexing.sparse.postings') }}</span
            ><span class="ix-num">{{ t('rag.indexing.sparse.idf') }}</span>
          </div>
          <div
            v-for="r in rows"
            :key="gen + ':' + r.term"
            class="ix-tr"
            :class="{ hl: hlStems.has(r.term) }"
            data-hk="row"
            :data-term="r.term"
          >
            <span class="ix-chip ix-term" :title="r.term">{{ r.term }}</span>
            <span class="ix-posts"
              ><span
                v-for="p in r.posts"
                :key="p.doc"
                :class="p.doc === 'd5' ? 'ix-doc new' : 'ix-doc'"
                :title="p.doc === 'd5' ? t('rag.indexing.sparse.thisChunk') : p.title"
                >{{ p.doc }}</span
              ></span
            >
            <span class="ix-num">{{ f2.format(r.idf) }}</span>
          </div>
          <div v-if="footMore" :key="gen + ':foot'" class="ix-tr ix-foot">
            {{ t('rag.indexing.sparse.moreTerms', { n: nInt.format(footMore) }, footMore) }}
          </div>
          <div v-if="!rows.length" :key="gen + ':none'" class="ix-tr ix-foot">
            {{ t('rag.indexing.sparse.noTerms') }}
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import type { DemoCtx, DemoExposed } from '#layers/core/types/deck'
import type { Example, LexTerm, LexWord, WordPiece } from '../../lib/logic/indexing'
import {
  CORPUS,
  EXAMPLES,
  HEAT,
  HEAT_SCALE,
  MAX_ROWS,
  buildIndex,
  embed,
  lexTerms,
  neighbors,
  wordpiece,
} from '../../lib/logic/indexing'

const props = defineProps<{ ctx: DemoCtx }>()
const ctx = props.ctx

/** Palavra do WordPiece: a peça inicial e as continuações "##" (i = posição, w = índice da palavra). */
interface Group {
  i: number
  w: number
  list: WordPiece[]
}
interface NnRow {
  id: string
  text: string
  width: string
  val: number // cosseno (formatado no template, conforme o idioma)
}
interface IndexRow {
  term: string
  posts: { doc: string; title: string | undefined }[]
  idf: number // formatado no template, conforme o idioma
}
type Span = [start: number, end: number]
const isWord = (t: LexTerm): t is LexWord => !t.stop

const { t, locale } = useI18n()
const f2 = computed(() => new Intl.NumberFormat(locale.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
const nInt = computed(() => new Intl.NumberFormat(locale.value))
/** "{n} unidade(s)" com plural do i18n (key = mensagem "… | …") */
const plural = (key: string, n: number) => t(`rag.indexing.${key}`, { n: nInt.value.format(n) }, n)
const E = 'cubic-bezier(.2,0,0,1)'

const root = ref<HTMLElement | null>(null),
  wpBox = ref<HTMLElement | null>(null),
  heatEl = ref<HTMLElement | null>(null)
const nnList = ref<HTMLElement | null>(null),
  chainBox = ref<HTMLElement | null>(null),
  tbl = ref<HTMLElement | null>(null)

/* ---------------- reactive state ---------------- */
const text = ref(EXAMPLES[0]!.text)
const shownText = ref('') // text of the last analysis (example chip highlight)
const gen = ref(0) // bumps every update → fresh elements, like replaceChildren()
const pieces = shallowRef<WordPiece[]>([])
const terms = shallowRef<LexTerm[]>([])
// dense
const groups = shallowRef<Group[]>([]) // all groups except [SEP]
const sepGroup = shallowRef<Group | null | undefined>(null)
const wpShown = ref(0),
  wpMore = ref(false),
  wpHidden = ref(0)
const heatColors = shallowRef<string[]>(Array(HEAT).fill(''))
const nn = shallowRef<NnRow[]>([])
// sparse
const colShown = ref(0),
  colMore = ref(false),
  colHidden = ref(0)
const rows = shallowRef<IndexRow[]>([]),
  footMore = ref(0)
const idxTotal = ref(0),
  idxMine = ref(0)
// hover
const hovering = ref(false)
const hlSpans = shallowRef<Span[]>([])
const hlStems = shallowRef(new Set<string | null>())

const shownGroups = computed(() => groups.value.slice(0, wpShown.value))
const shownCols = computed(() => terms.value.slice(0, colShown.value))
const wpCount = computed(() => plural('tokens', pieces.value.length))
const stopCount = computed(() => plural('removed', terms.value.filter((x) => x.stop).length))
const termCount = computed(() => plural('terms', new Set(terms.value.filter((x) => !x.stop).map((x) => x.stem)).size))
const idxCount = computed(() =>
  t(
    'rag.indexing.sparse.idxCount',
    { m: nInt.value.format(idxMine.value), n: nInt.value.format(idxTotal.value) },
    idxTotal.value,
  ),
)

/* ---------------- render ---------------- */
function computeDense(ps: WordPiece[]) {
  const gs: Group[] = []
  let cur: Group | null = null
  for (const p of ps) {
    if (!cur || p.kind !== 'cont' || p.w !== cur.w) {
      cur = { i: gs.length, w: p.w, list: [] }
      gs.push(cur)
    }
    cur.list.push(p)
  }
  sepGroup.value = gs.pop()
  groups.value = gs
  wpShown.value = gs.length
  wpMore.value = false
  wpHidden.value = 0
}

function computeChain(ts: LexTerm[]) {
  colShown.value = ts.length
  colMore.value = false
  colHidden.value = 0
}

function computeIndex(ts: LexTerm[], txt: string) {
  const idx = buildIndex([...CORPUS, { id: 'd5', text: txt }])
  const mine = [...new Set(ts.filter(isWord).map((x) => x.stem))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR', { numeric: true }),
  )
  const shown = mine.length > MAX_ROWS ? mine.slice(0, MAX_ROWS - 1) : mine
  rows.value = shown.map((term) => ({
    term,
    posts: (idx.terms.get(term) || []).map((p) => ({
      doc: p.doc,
      title: CORPUS.find((d) => d.id === p.doc)?.text, // d5 (este chunk): título traduzido no template
    })),
    idf: idx.idf(term),
  }))
  footMore.value = mine.length - shown.length
  idxMine.value = mine.length
  idxTotal.value = idx.terms.size
}

function computeVector(txt: string) {
  const v = embed(txt)
  const cs: string[] = []
  for (let i = 0; i < HEAT; i++) {
    const x = Math.max(-1, Math.min(1, v[i]! / HEAT_SCALE))
    const p = Math.round(Math.pow(Math.abs(x), 0.85) * 100)
    cs.push(`color-mix(in srgb, var(${x >= 0 ? '--blue-600' : '--red-600'}) ${p}%, var(--grey-100))`)
  }
  heatColors.value = cs
  const top = neighbors(txt, 3, v).map((d) => ({
    id: d.id,
    text: d.text,
    width: (Math.max(0, d.cos) * 100).toFixed(1) + '%',
    val: d.cos,
  }))
  // neighbours: FLIP when the ranking changes (same algorithm as ui.ts flip())
  const before = nn.value.map((d) => d.id)
  const changed = before.length !== top.length || before.some((id, i) => id !== top[i]!.id)
  let first: Map<string | undefined, DOMRect> | null = null
  // filhos de .ix-nn-list são <div> (HTMLElement, com dataset)
  if (changed && nnList.value)
    first = new Map(
      [...(nnList.value.children as HTMLCollectionOf<HTMLElement>)].map((k) => [
        k.dataset.nn,
        k.getBoundingClientRect(),
      ]),
    )
  nn.value = top
  return changed && first
    ? () => {
        const scale = ctx.scale()
        for (const k of nnList.value!.children as HTMLCollectionOf<HTMLElement>) {
          const a = first!.get(k.dataset.nn)
          if (!a) continue
          const b = k.getBoundingClientRect()
          const dx = (a.left - b.left) / scale,
            dy = (a.top - b.top) / scale
          if (dx || dy)
            k.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
              duration: 450,
              easing: E,
            })
        }
        if (before.length && !ctx.reducedMotion) {
          for (const k of nnList.value!.children as HTMLCollectionOf<HTMLElement>)
            if (!before.includes(k.dataset.nn!))
              k.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: E })
        }
      }
    : null
}

const over = (el: HTMLElement, horiz: boolean) =>
  horiz
    ? el.clientWidth && el.scrollWidth > el.clientWidth + 1
    : el.clientHeight && el.scrollHeight > el.clientHeight + 1
const overW = (el: HTMLElement) => el.scrollWidth > el.clientWidth + 1
const overH = (el: HTMLElement) => el.scrollHeight > el.clientHeight + 1

/** Recomputes everything; resolves once the DOM (incl. "+N" truncation) is final. */
let pending: Promise<void> = Promise.resolve()
function update() {
  const txt = text.value
  const ps = wordpiece(txt)
  const ts = lexTerms(txt)
  pieces.value = ps
  terms.value = ts
  shownText.value = txt
  clearHL()
  gen.value++
  const g = gen.value
  computeDense(ps)
  computeChain(ts)
  computeIndex(ts, txt)
  const flipNN = computeVector(txt)
  pending = (async () => {
    await nextTick()
    flipNN?.()
    if (g !== gen.value) return
    // keep the WordPiece box inside 3 rows: drop groups from the end, "+N" before [SEP]
    const wb = wpBox.value!
    if (over(wb, false)) {
      wpMore.value = true
      await nextTick()
      while (g === gen.value && overH(wb) && wpShown.value > 1) {
        wpHidden.value += groups.value[wpShown.value - 1]!.list.length
        wpShown.value--
        await nextTick()
      }
    }
    if (g !== gen.value) return
    const cb = chainBox.value!
    if (over(cb, true)) {
      colMore.value = true
      await nextTick()
      while (g === gen.value && overW(cb) && colShown.value > 1) {
        colShown.value--
        colHidden.value++
        await nextTick()
      }
    }
  })()
  return pending
}

function onInput(e: Event) {
  text.value = (e.target as HTMLInputElement).value
  update()
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter') {
    ctx.pulse()
    intro(0.55)
  }
}
function pick(ex: Example) {
  text.value = ex.text
  const p = update()
  ctx.pulse()
  p.then(() => intro(0.55))
}

/* ---------------- hover: link both lanes ---------------- */
const ov = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 && b0 < a1
let hoverEl: HTMLElement | null = null
const hlSpan = (s: number, e: number) => hlSpans.value.some(([a, b]) => ov(a, b, s, e))

function applyHL(el: HTMLElement) {
  const ts = terms.value
  let spans: Span[]
  if (el.dataset.hk === 'row') {
    spans = ts.filter((x) => x.stem === el.dataset.term).map((x): Span => [x.s, x.e])
  } else {
    const s = Number(el.dataset.ws ?? el.dataset.s),
      e = Number(el.dataset.we ?? el.dataset.e)
    spans = [[s, e], ...ts.filter((x) => ov(x.s, x.e, s, e)).map((x): Span => [x.s, x.e])]
  }
  const hit = (s: number, e: number) => spans.some(([a, b]) => ov(a, b, s, e))
  hlStems.value = new Set(ts.filter((x) => !x.stop && hit(x.s, x.e)).map((x) => x.stem))
  hlSpans.value = spans
  hovering.value = true
}
function clearHL() {
  hoverEl = null
  hovering.value = false
  if (hlSpans.value.length) hlSpans.value = []
  if (hlStems.value.size) hlStems.value = new Set()
}
function onOver(ev: Event) {
  const tg = ev.target as Element // alvo de pointerover; o teste de closest cobre nós sem ele
  const el = tg.closest ? tg.closest<HTMLElement>('[data-hk]') : null
  if (!el || !root.value!.contains(el)) {
    if (hoverEl) clearHL()
    return
  }
  if (el !== hoverEl) {
    hoverEl = el
    applyHL(el)
  }
}

/* ---------------- intro animation ---------------- */
let anims: Animation[] = []
function stopAnims() {
  anims.forEach((a) => a.cancel())
  anims = []
}
function intro(k = 1) {
  stopAnims()
  if (ctx.reducedMotion) return
  const fade = (el: Element, delay: number, dy = 8, dur = 380) =>
    anims.push(
      el.animate(
        [
          { opacity: 0, transform: `translateY(${dy}px)` },
          { opacity: 1, transform: 'none' },
        ],
        { duration: dur, delay: delay * k, easing: E, fill: 'backwards' },
      ),
    )
  wpBox.value!.querySelectorAll('.ix-tok').forEach((el, i) => fade(el, i * 40))
  chainBox
    .value!.querySelectorAll('.ix-col')
    .forEach((col, i) => [...col.children].forEach((c, r) => fade(c, 80 + i * 50 + r * 170)))
  ;[...heatEl.value!.children].forEach((c, i) =>
    anims.push(
      c.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 300,
        delay: (380 + ((i * 37) % HEAT) * 9) * k,
        easing: E,
        fill: 'backwards',
      }),
    ),
  )
  tbl.value!.querySelectorAll('.ix-tr').forEach((r, i) => fade(r, 520 + i * 70, 6))
  tbl.value!.querySelectorAll('.ix-doc.new').forEach((d, i) =>
    anims.push(
      d.animate(
        [
          { transform: 'scale(.6)', opacity: 0 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 360, delay: (900 + i * 70) * k, easing: 'cubic-bezier(.05,.7,.1,1)', fill: 'backwards' },
      ),
    ),
  )
  nnList.value!.querySelectorAll('.ix-nn-row').forEach((r, i) => fade(r, 760 + i * 80, 6))
}

let alive = true
onMounted(() => {
  // the original build the skeleton (grey cells, chips without .on) and measured it before filling it in:
  // compute that style once so the first fill transitions the same way
  void root.value!.offsetWidth
  update().then(() => {
    // fonts still loading at mount: re-measure the "+N" truncation once they are ready
    if (document.fonts && document.fonts.status !== 'loaded') {
      document.fonts.ready.then(() => {
        if (alive && !hoverEl && text.value === shownText.value) update()
      })
    }
  })
})
onBeforeUnmount(() => {
  alive = false
  stopAnims()
})

defineExpose({
  enter() {
    update().then(() => intro(1))
  },
  leave() {
    stopAnims()
    clearHL()
  },
} satisfies DemoExposed)
</script>

<style>
.demo-indexing {
  display: flex;
  flex-direction: column;
  color: var(--ink-2);
}
.demo-indexing .ix-g {
  display: grid;
  grid-template-columns: 150px minmax(0, 1fr) 72px 552px;
  column-gap: 24px;
}
.demo-indexing .ix-top {
  height: 64px;
  align-items: center;
}
.demo-indexing .ix-k {
  font: 500 20px/1.1 var(--font);
  color: var(--muted);
  white-space: nowrap;
}
.demo-indexing .ix-k small {
  display: block;
  margin-top: 3px;
  font: 400 18px/1.1 var(--font);
  color: var(--faint);
}
.demo-indexing .ix-ex {
  grid-column: 3/5;
  display: flex;
  align-items: center;
  gap: 10px;
}
.demo-indexing .ix-ex-l {
  font: 400 18px/1 var(--font);
  color: var(--faint);
  margin-right: 6px;
}

.demo-indexing .ix-lane {
  margin-top: 30px;
}
.demo-indexing .ix-lane + .ix-lane {
  margin-top: 22px;
  padding-top: 22px;
  border-top: 1px solid var(--line-soft);
}
.demo-indexing .ix-head {
  height: 34px;
  align-items: center;
  margin-bottom: 16px;
}
.demo-indexing .ix-title {
  grid-column: 1/3;
  display: flex;
  align-items: baseline;
  gap: 20px;
  white-space: nowrap;
}
.demo-indexing .ix-title b {
  font: 500 28px/1 var(--font);
  color: var(--ink);
}
.demo-indexing .ix-title b i {
  font-style: normal;
  font-weight: 400;
  color: var(--muted);
}
.demo-indexing .ix-title span {
  font: 400 20px/1 var(--font);
  color: var(--muted);
}
.demo-indexing .ix-rl {
  grid-column: 4;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font: 500 20px/1 var(--font);
  color: var(--ink-2);
  white-space: nowrap;
}
.demo-indexing .ix-rl small {
  font: 400 18px/1 var(--font);
  color: var(--faint);
  margin-left: 6px;
}
.demo-indexing .ix-leg {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font: 400 18px/1 var(--font);
  color: var(--faint);
}
.demo-indexing .ix-leg i {
  width: 16px;
  height: 16px;
  border-radius: 4px;
  display: inline-block;
}
.demo-indexing .ix-leg i + i {
  margin-left: -4px;
}
.demo-indexing .ix-leg .ix-doc {
  margin-right: 2px;
}

.demo-indexing .ix-body {
  align-items: start;
}
.demo-indexing .ix-arr {
  align-self: stretch;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
.demo-indexing .ix-arr .ms {
  font-size: 36px;
  color: var(--grey-500);
}
.demo-indexing .ix-arr small {
  font: 400 18px/1 var(--font);
  color: var(--faint);
}

/* chips shared by both lanes */
.demo-indexing .ix-chip {
  display: inline-block;
  height: 40px;
  line-height: 38px;
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: #fff;
  font: 400 20px/38px var(--mono);
  color: var(--ink-2);
  white-space: nowrap;
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  transition:
    background-color var(--dur-s) var(--ease),
    border-color var(--dur-s) var(--ease),
    opacity var(--dur-s) var(--ease);
}
.demo-indexing .ix-chip.ix-term {
  background: var(--accent-soft);
  border-color: var(--accent-soft-2);
  color: var(--ink);
}
.demo-indexing .ix-more {
  border-style: dashed;
  color: var(--faint);
  background: transparent;
}

/* dense: wordpiece */
.demo-indexing .ix-wp {
  display: flex;
  flex-wrap: wrap;
  align-content: flex-start;
  gap: 12px 15px;
  height: 212px;
  overflow: hidden;
}
.demo-indexing .ix-grp {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 3px;
  max-width: 100%;
}
.demo-indexing .ix-tok {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  transition: opacity var(--dur-s) var(--ease);
}
.demo-indexing .ix-tok .ix-id {
  font: 400 18px/18px var(--mono);
  color: var(--faint);
}
.demo-indexing .ix-tok.sp .ix-chip {
  background: var(--surface-2);
  border-color: transparent;
  color: var(--muted);
}
.demo-indexing .ix-tok .ix-hh {
  color: var(--faint);
}

/* dense: vector + neighbours */
.demo-indexing .ix-vec {
  display: flex;
  gap: 28px;
}
.demo-indexing .ix-heat {
  display: grid;
  grid-template-columns: repeat(8, 24px);
  grid-auto-rows: 24px;
  gap: 3px;
  flex: none;
}
.demo-indexing .ix-heat i {
  border-radius: 4px;
  background: var(--grey-100);
  transition: background-color var(--dur) var(--ease);
}
.demo-indexing .ix-nn {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.demo-indexing .ix-nn-h {
  font: 400 18px/1 var(--font);
  color: var(--faint);
  margin: 2px 0 12px;
}
.demo-indexing .ix-nn-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.demo-indexing .ix-nn-row {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.demo-indexing .ix-nn-t {
  font: 400 20px/24px var(--font);
  color: var(--ink-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.demo-indexing .ix-nn-b {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 26px;
}
.demo-indexing .ix-bar {
  flex: 1;
  height: 6px;
  border-radius: 3px;
  background: var(--line-soft);
  overflow: hidden;
}
.demo-indexing .ix-bar i {
  display: block;
  height: 100%;
  border-radius: 3px;
  background: var(--grey-600);
  transition: width var(--dur-l) var(--ease);
}
.demo-indexing .ix-nn-row:first-child .ix-bar i {
  background: var(--accent);
}
.demo-indexing .ix-nn-v {
  width: 60px;
  flex: none;
  text-align: right;
  font: 400 20px/1 var(--font);
  font-variant-numeric: tabular-nums;
  color: var(--muted);
}
.demo-indexing .ix-nn-row:first-child .ix-nn-v {
  color: var(--ink);
}

/* sparse: chain */
.demo-indexing .ix-steps3 {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.demo-indexing .ix-steps3 .ix-k {
  height: 44px;
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.demo-indexing .ix-steps3 .ix-k:last-child {
  height: 64px;
  justify-content: flex-start;
  padding-top: 1px;
}
.demo-indexing .ix-chain {
  display: flex;
  gap: 8px;
  overflow: hidden;
  min-width: 0;
}
.demo-indexing .ix-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  flex: none;
  transition: opacity var(--dur-s) var(--ease);
}
.demo-indexing .ix-col > .ix-cell {
  height: 44px;
  display: flex;
  align-items: center;
}
.demo-indexing .ix-col > .ix-cell.c3 {
  height: 64px;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 5px;
  padding-top: 2px;
}
.demo-indexing .ix-col .ix-orig {
  font: 400 18px/1 var(--mono);
  color: var(--faint);
  white-space: nowrap;
}
.demo-indexing .ix-chip.stop {
  text-decoration: line-through;
  color: var(--faint);
  border-style: dashed;
  background: transparent;
}
.demo-indexing .ix-gone {
  width: 28px;
  height: 2px;
  margin-top: 19px;
  border-radius: 1px;
  background: var(--line);
}
.demo-indexing .ix-empty {
  font: 400 20px/44px var(--font);
  color: var(--faint);
}

/* sparse: inverted index */
.demo-indexing .ix-tbl {
  display: flex;
  flex-direction: column;
}
.demo-indexing .ix-tr {
  display: grid;
  grid-template-columns: 168px minmax(0, 1fr) 64px;
  column-gap: 16px;
  align-items: center;
  height: 38px;
  border-bottom: 1px solid var(--line-soft);
  border-radius: 6px;
  transition:
    opacity var(--dur-s) var(--ease),
    background-color var(--dur-s) var(--ease);
}
.demo-indexing .ix-tr:last-child {
  border-bottom: 0;
}
.demo-indexing .ix-tr.ix-th {
  height: 30px;
  align-items: start;
  border-bottom: 1px solid var(--line);
  border-radius: 0;
  font: 500 18px/1 var(--font);
  color: var(--faint);
}
.demo-indexing .ix-tr .ix-chip {
  height: 30px;
  line-height: 28px;
  padding: 0 10px;
  max-width: 168px;
  justify-self: start;
}
.demo-indexing .ix-posts {
  display: flex;
  gap: 6px;
  min-width: 0;
  overflow: hidden;
}
.demo-indexing .ix-doc {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  min-width: 44px;
  padding: 0 8px;
  border-radius: 6px;
  background: var(--surface-2);
  font: 400 18px/1 var(--mono);
  color: var(--muted);
  flex: none;
}
.demo-indexing .ix-doc.new {
  background: var(--accent);
  color: var(--on-accent);
  font-weight: 500;
}
.demo-indexing .ix-num {
  text-align: right;
  font: 400 20px/1 var(--font);
  font-variant-numeric: tabular-nums;
  color: var(--muted);
}
.demo-indexing .ix-tr.ix-th .ix-num {
  font: 500 18px/1 var(--font);
  color: var(--faint);
}
.demo-indexing .ix-tr.ix-foot {
  font: 400 18px/1 var(--font);
  color: var(--faint);
  display: flex;
  padding-left: 2px;
}

/* hover link between lanes */
.demo-indexing.ix-hovering [data-hk]:not(.hl),
.demo-indexing.ix-hovering .ix-tok.sp,
.demo-indexing.ix-hovering .ix-more {
  opacity: 0.28;
}
.demo-indexing [data-hk].hl .ix-chip {
  background: var(--accent-soft-2);
  border-color: var(--accent);
  color: var(--ink);
}
.demo-indexing [data-hk].hl .ix-chip.stop {
  background: var(--accent-soft);
  color: var(--muted);
}
.demo-indexing .ix-tr.hl {
  background: var(--accent-soft);
}
.demo-indexing [data-hk] {
  cursor: default;
}
</style>
