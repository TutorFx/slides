<template>
  <div id="loader" :class="{ done: loaded }">
    <div class="bar"><i /></div>
  </div>

  <div
    id="stage"
    ref="stageEl"
    :class="[`deck-${deck.slug}`, { 'no-chrome': chromeless.has(ids[cur]) }]"
    :style="{ transform: stageTransform, cursor }"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="onCancel"
  >
    <ClientOnly v-if="deck.scene">
      <SceneCanvas :scene="deck.scene" :scale="scale" @ready="onSceneReady" />
    </ClientOnly>

    <section
      v-for="(slide, i) in deck.slides"
      :key="slide.id"
      class="slide"
      :class="slideClass(slide, i)"
      :data-id="slide.id"
    >
      <SlideTitle v-if="slide.type === 'title'" :slide="slide" />
      <SlideAgenda v-else-if="slide.type === 'agenda'" :slide="slide" @go="goId" />
      <SlideDivider v-else-if="slide.type === 'divider'" :slide="slide" />
      <SlideConcept v-else-if="slide.type === 'concept'" :slide="slide" />
      <SlideDemo
        v-else-if="slide.type === 'demo' && ready"
        :slide="slide"
        :demos="deck.demos"
        :active="i === cur"
        :ctx="demoCtx(slide)"
      />
      <SlideSummary v-else-if="slide.type === 'summary'" :slide="slide" @go="goId" @hover="(n) => scene?.hover(n)" />
      <SlideEnd v-else-if="slide.type === 'end'" :slide="slide" />
      <component
        :is="slide.component"
        v-else-if="slide.type === 'custom'"
        :slide="slide"
        :active="i === cur"
        @go="goId"
      />
    </section>

    <div class="chrome">
      <span>{{ tx(deck.footer) }}</span>
      <div class="right">
        <div class="nav">
          <button id="prevB" :aria-label="t('core.nav.prev')" @click="prev">
            <span class="ms">chevron_left</span>
          </button>
          <button id="nextB" :aria-label="t('core.nav.next')" @click="next">
            <span class="ms">chevron_right</span>
          </button>
        </div>
        <span id="page" class="page">{{ cur + 1 }} / {{ ids.length }}</span>
      </div>
    </div>
    <div class="progress">
      <i id="prog" :style="{ width: (Math.max(0, cur) / Math.max(1, ids.length - 1)) * 100 + '%' }" />
    </div>
  </div>
</template>

<script setup lang="ts">
// Motor do deck: palco fixo 1920×1080 escalado, slides, demos e camada 3D posicionada por slide.
// Recebe o deck pronto (defineDeck) da página da apresentação.
import SceneCanvas from './scene/SceneCanvas.vue'
import { W, H } from '../lib/stage3d'
import type { Deck, DeckSceneApi, DemoCtx, DemoSlide, SceneLayoutMap, Slide } from '../../types/deck'

const props = defineProps<{ deck: Deck }>()
const deck = props.deck
const { tx } = useDeckText()
const { t } = useI18n()
useHead({ title: () => tx(deck.title) })

const layout: Record<string, SceneLayoutMap> = deck.scene?.layout || {}
const chromeless = new Set<string | undefined>(deck.chromeless) // (consultado com ids[cur], que pode faltar antes do start)
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
const stageEl = ref<HTMLElement | null>(null)
const scale = ref(1)
const offset = ref<[x: number, y: number]>([0, 0])
const ready = ref(false) // fontes carregadas → monta as demos
const loaded = ref(!deck.scene) // esconde o loader
const cursor = ref('')
const scene = shallowRef<DeckSceneApi | null>(null)
let lastI = -1 // direção da navegação para os clips 3D (avançar × voltar)

/* autoplay das demos (slideshow): ligado por padrão; ?autoplay=0 desliga; tecla A alterna.
   Desligado nos modos de captura (?det / ?freeze) para manter os testes visuais determinísticos. */
const qs = new URLSearchParams(location.search)
const autoplay = ref(qs.get('autoplay') !== '0' && !qs.has('det') && !qs.has('freeze'))
provide('deckAutoplay', autoplay)
// (alvo de teclado: Element ou document/window, que não têm closest)
const closest = (t: EventTarget | null, sel: string) => (t instanceof Element ? t.closest(sel) : undefined)
useEventListener(window, 'keydown', (e) => {
  if (
    (e.key === 'a' || e.key === 'A') &&
    !e.altKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    !closest(e.target, 'input, textarea, select, [contenteditable]')
  )
    autoplay.value = !autoplay.value
})

const { ids, cur, goId, next, prev, start, go } = useDeck(deck, {
  onChange: (id, i) => {
    scene.value?.layout(layout[id] || {}, { dir: i < lastI ? -1 : 1 })
    lastI = i
    scene.value?.hover(null)
  },
})

/* ------------------------------------------------------------ palco */
const stageTransform = computed(() => `translate(${offset.value[0]}px, ${offset.value[1]}px) scale(${scale.value})`)
function fit() {
  scale.value = Math.min(innerWidth / W, innerHeight / H)
  offset.value = [(innerWidth - W * scale.value) / 2, (innerHeight - H * scale.value) / 2]
}
fit()
useEventListener(window, 'resize', fit)
const toStage = (e: PointerEvent): [sx: number, sy: number] => {
  const r = stageEl.value!.getBoundingClientRect() // (só chamado por eventos do próprio #stage)
  return [(e.clientX - r.left) / scale.value, (e.clientY - r.top) / scale.value]
}

/* ------------------------------------------------------------ slides */
function slideClass(slide: Slide, i: number) {
  const accent =
    slide.type === 'concept'
      ? slide.accent
      : slide.type === 'demo'
        ? deck.demos[slide.demo]?.meta.accent || 'blue'
        : slide.accent
  return [`s-${slide.type}`, accent && `accent-${accent}`, { active: i === cur.value }]
}
const ctxCache = new Map<string, DemoCtx>()
function demoCtx(slide: DemoSlide): DemoCtx {
  if (!ctxCache.has(slide.id)) {
    const modelName = Object.keys(layout[slide.id] || {})[0]
    ctxCache.set(slide.id, {
      accent: deck.demos[slide.demo]?.meta.accent || 'blue',
      reducedMotion,
      scale: () => scale.value,
      pulse: () => modelName && scene.value?.pulse(modelName),
    })
  }
  return ctxCache.get(slide.id)!
}

/* ------------------------------------------------------------ ponteiro: girar modelos, swipe */
const INTERACTIVE = 'button, a, input, select, textarea, label, .demo-root, .flow-node, [data-go]'
interface PointerState {
  x: number
  y: number
  sx: number
  sy: number
  moved: number
  model: string | null | undefined
  inUi: boolean
  touch: boolean
}
let ptr: PointerState | null = null
function onDown(e: PointerEvent) {
  if (e.button !== 0) return
  const inUi = !!closest(e.target, INTERACTIVE)
  const [sx, sy] = toStage(e)
  const model = inUi ? null : scene.value?.pick(sx, sy)
  ptr = { x: e.clientX, y: e.clientY, sx, sy, moved: 0, model, inUi, touch: e.pointerType === 'touch' }
  if (model) {
    e.preventDefault() // arrastar um modelo não seleciona o texto do slide
    scene.value!.dragStart(model)
    stageEl.value!.setPointerCapture(e.pointerId)
    cursor.value = 'grabbing' // (model só existe com a cena)
  }
}
function onMove(e: PointerEvent) {
  if (ptr) {
    const dx = e.clientX - ptr.x,
      dy = e.clientY - ptr.y
    ptr.moved += Math.abs(dx) + Math.abs(dy)
    if (ptr.model) scene.value!.dragBy(dx / scale.value, dy / scale.value)
    ptr.x = e.clientX
    ptr.y = e.clientY
    return
  }
  if (!scene.value || closest(e.target, INTERACTIVE)) {
    if (!closest(e.target, '.flow-node')) cursor.value = ''
    return
  }
  const [sx, sy] = toStage(e)
  cursor.value = scene.value.pick(sx, sy) ? 'grab' : ''
}
function onUp(e: PointerEvent) {
  if (!ptr) return
  if (ptr.model) {
    scene.value!.dragEnd()
    cursor.value = 'grab'
    if (ptr.moved < 6) scene.value!.pulse(ptr.model)
  } else if (ptr.touch && !ptr.inUi) {
    const [sx, sy] = toStage(e),
      dx = sx - ptr.sx,
      dy = sy - ptr.sy
    if (Math.abs(dx) > 80 && Math.abs(dy) < 120) (dx < 0 ? next : prev)()
  }
  ptr = null
}
function onCancel() {
  if (ptr?.model) scene.value!.dragEnd()
  ptr = null
}

/* ------------------------------------------------------------ boot */
function onSceneReady(api: DeckSceneApi) {
  scene.value = api
  api.layout(layout[ids[cur.value]!] || {}) // (antes do start(), cur = -1: lookup sem resultado → {})
  loaded.value = true
}
onMounted(async () => {
  setTimeout(() => {
    loaded.value = true
  }, 6000)
  try {
    await document.fonts.ready
  } catch {}
  ready.value = true
  await nextTick()
  start()
  // ganchos de depuração (checagens headless)
  window.__deck = {
    slug: deck.slug,
    go: (n: number) => go(n),
    get index() {
      return cur.value
    },
    ids,
    get scene() {
      return scene.value
    },
  }
})
onBeforeUnmount(() => {
  if (window.__deck?.slug === deck.slug) delete window.__deck
})
</script>
