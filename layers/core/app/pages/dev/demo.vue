<template>
  <div
    id="stage"
    class="harness"
    :class="`accent-${entry?.meta.accent || 'blue'}`"
    :style="{ transform: `scale(${scale})` }"
  >
    <div class="h-eyebrow"><span class="dot" /><span id="eyebrow" class="t-label">{{ entry?.meta.eyebrow }}</span></div>
    <h2 id="title" class="h-title t-h2">{{ entry?.meta.title }}</h2>
    <div class="h-model">3D</div>
    <div v-if="apOn" id="ap-cap" class="h-cap">
      <span class="h-step">{{ ap.state.step + 1 }}/{{ ap.state.total }}</span>{{ caption }}
    </div>
    <div id="root" ref="rootEl" class="h-root">
      <component :is="comp" v-if="comp && ready" ref="demo" :ctx="ctx" />
    </div>
    <div class="h-foot"><span>{{ deck?.footer }}</span><span>harness</span></div>
    <div id="__errors">{{ errors.join('\n') }}</div>
  </div>
</template>

<script setup lang="ts">
// Harness de uma demo isolada: /dev/demo?deck=rag-pipeline&d=parse&act=click:.sel;wait:500
//   act: click:<css>  wait:<ms>  input:<css>=<valor>  hover:<css>  · outline=1 · motion=1
//   autoplay=1: roda o roteiro deck.demos[d].autoplay (useAutoplay, em loop) com legenda simples (use com motion=1)
// No headless (tempo virtual) usa o caminho sem movimento (estado final); motion=1 força as animações.
// Sem ?deck= usa o primeiro deck com demos (#decks, gerado por layers/core/modules/decks.ts).
import type { Component } from 'vue'
import { deckLoaders } from '#decks'
import type { Deck, DemoCtx, DemoExposed } from '../../../types/deck'

const qs = new URLSearchParams(location.search)
// sem ?deck=, usa o primeiro deck que tenha demos
async function pickDeck(): Promise<[slug: string | null, deck: Deck | null]> {
  const want = qs.get('deck'),
    loadWant = want ? deckLoaders[want] : undefined
  if (want) return loadWant ? [want, (await loadWant()).default] : [want, null]
  for (const [s, load] of Object.entries(deckLoaders)) {
    if (!load) continue
    const d = (await load()).default
    if (Object.keys(d.demos || {}).length) return [s, d]
  }
  return [null, null]
}
const [slug, deck] = await pickDeck()
const id = qs.get('d') || Object.keys(deck?.demos || {})[0]
const entry = id === undefined ? undefined : deck?.demos[id]
const comp = shallowRef<Component | null>(entry ? markRaw((await entry.component()).default) : null)
const rootEl = ref<HTMLElement | null>(null),
  demo = ref<DemoExposed | null>(null),
  ready = ref(false),
  errors = ref<string[]>([])
const scale = ref(1)
const fit = () => {
  scale.value = Math.min(innerWidth / 1920, innerHeight / 1080)
}
fit()
useEventListener(window, 'resize', fit)

const stackOf = (e: unknown) => (typeof e === 'object' && e !== null && 'stack' in e ? e.stack : undefined)
const report = (m: string) => {
  errors.value.push(m)
  document.body.dataset.errors = (document.body.dataset.errors || '') + m + ' | '
}
useEventListener(window, 'error', (e) =>
  report('error: ' + (e.message || e.type) + (e.filename ? ` @ ${e.filename.split('/').pop()}:${e.lineno}` : '')),
)
useEventListener(window, 'unhandledrejection', (e) => report('promise: ' + (e.reason?.stack || e.reason))) // (reason: any no lib.dom)
const _ce = console.error
console.error = (...a: unknown[]) => {
  report('console.error: ' + a.join(' '))
  _ce(...a)
}
onErrorCaptured((e) => {
  report('vue: ' + (e.stack || e))
  return false
})

const reducedMotion = qs.get('motion') === '1' ? false : /HeadlessChrome/.test(navigator.userAgent)
const ctx: DemoCtx = {
  accent: entry?.meta.accent || 'blue',
  pulse: () => console.log('[pulse]'),
  scale: () => scale.value,
  reducedMotion,
}

// preview isolado do slideshow da demo (mesmo useAutoplay do SlideDemo)
const apOn = qs.get('autoplay') === '1' && !!entry?.autoplay?.steps?.length
const caption = ref('')
const ap = useAutoplay(rootEl, apOn ? entry?.autoplay : null, {
  onCaption: (c) => {
    caption.value = c
  },
  restart: async () => {
    demo.value?.leave?.()
    await nextTick()
    demo.value?.enter?.()
  },
})

onMounted(async () => {
  if (qs.get('outline') === '1') document.body.classList.add('outline')
  if (!entry) {
    report(`mount failed: unknown demo ${slug}/${id}`)
    return
  }
  await document.fonts.ready
  ready.value = true
  await nextTick()
  try {
    demo.value?.enter?.()
    const root = rootEl.value! // (montado: ready + nextTick)
    for (const step of (qs.get('act') || '')
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean)) {
      const i = step.indexOf(':')
      const op = step.slice(0, i)
      const arg = step.slice(i + 1)
      if (op === 'wait') {
        await new Promise((r) => setTimeout(r, +arg))
        continue
      }
      const [sel, val] =
        op === 'input' ? [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)] : [arg, null]
      const el = root.querySelector<HTMLElement>(sel) || document.querySelector<HTMLElement>(sel)
      if (!el) {
        report(`act: selector not found: ${sel}`)
        continue
      }
      if (op === 'click') el.click()
      else if (op === 'hover')
        ['pointerover', 'pointerenter', 'mouseover', 'mouseenter'].forEach((t) =>
          el.dispatchEvent(new MouseEvent(t, { bubbles: t.endsWith('over') })),
        )
      else if (op === 'input') {
        Object.assign(el, { value: val })
        el.dispatchEvent(new Event('input', { bubbles: true }))
        el.dispatchEvent(new Event('change', { bubbles: true }))
      } else report('act: unknown op ' + op)
      await nextTick()
    }
    const rb = root.getBoundingClientRect()
    let over = 0
    root.querySelectorAll('*').forEach((n) => {
      const b = n.getBoundingClientRect()
      if (b.width && (b.right > rb.right + 2 || b.bottom > rb.bottom + 2 || b.left < rb.left - 2 || b.top < rb.top - 2))
        over++
    })
    if (over) document.body.dataset.overflow = String(over)
  } catch (e) {
    report('mount failed: ' + String(stackOf(e) || e))
  }
  document.body.dataset.ready = '1'
  if (apOn) ap.start()
})
</script>

<style>
.harness {
  position: absolute;
  left: 0;
  top: 0;
  width: 1920px;
  height: 1080px;
  transform-origin: 0 0;
  background: #fff;
  overflow: hidden;
}
.h-eyebrow {
  position: absolute;
  left: 120px;
  top: 92px;
  display: flex;
  align-items: center;
  gap: 14px;
}
.h-title {
  position: absolute;
  left: 120px;
  top: 132px;
  max-width: 1380px;
}
.h-model {
  position: absolute;
  left: 1660px;
  top: 70px;
  width: 160px;
  height: 160px;
  border-radius: 50%;
  border: 2px dashed var(--grey-300);
  display: grid;
  place-items: center;
  color: var(--grey-400);
  font: 500 18px var(--font);
}
.h-cap {
  position: absolute;
  left: 820px;
  top: 96px;
  max-width: 760px;
  font: 500 20px/1.3 var(--font);
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.h-cap .h-step {
  color: var(--faint);
  margin-right: 12px;
  font-variant-numeric: tabular-nums;
}
.h-root {
  position: absolute;
  left: 120px;
  top: 250px;
  width: 1680px;
  height: 730px;
}
body.outline .h-root {
  outline: 2px dashed rgba(234, 67, 53, 0.5);
  outline-offset: 0;
}
.h-foot {
  position: absolute;
  left: 120px;
  right: 120px;
  bottom: 44px;
  display: flex;
  justify-content: space-between;
  font: 400 18px var(--font);
  color: var(--faint);
}
#__errors {
  position: absolute;
  left: 120px;
  right: 120px;
  top: 250px;
  z-index: 99;
  font: 500 24px/1.4 var(--mono);
  color: #c5221f;
  white-space: pre-wrap;
  background: rgba(252, 232, 230, 0.95);
  padding: 24px;
  border-radius: 16px;
}
#__errors:empty {
  display: none;
}
</style>
