<template>
  <div class="eyebrow anim"><span class="dot" /><span class="t-label">{{ tx(entry?.meta.eyebrow) }}</span></div>
  <h2 class="t-h2 title anim d1">{{ tx(entry?.meta.title) }}</h2>
  <div
    v-if="hasAuto"
    class="autoplay"
    :class="{ on: autoOn && !ap.state.paused, show: active && autoOn }"
    aria-live="polite"
  >
    <span class="ap-dots"
      ><i v-for="k in ap.state.total" :key="k" :class="{ cur: k - 1 === ap.state.step, done: k - 1 < ap.state.step }"
    /></span>
    <Transition name="ap-cap" mode="out-in"
      ><span :key="caption" class="ap-cap">{{
        ap.state.paused ? t('core.autoplay.paused') : tx(caption)
      }}</span></Transition
    >
  </div>
  <div ref="rootEl" class="demo-root anim d2" @pointerdown="human" @keydown="human">
    <div v-if="failed" class="demo-fallback">{{ t('core.demo.unavailable', { id: slide.demo }) }}</div>
    <component :is="component" v-else ref="demo" :ctx="ctx" />
  </div>
</template>

<script setup lang="ts">
// Slide de demo: o componente é montado uma vez (escondido) e recebe enter()/leave() quando o slide
// fica ativo/inativo. A demo vem de deck.demos[slide.demo] ({ meta, component, autoplay? }).
// Com slide.autoplay e deck.demos[id].autoplay, a demo se apresenta sozinha (useAutoplay) em loop.
import type { Ref } from 'vue'
import type { DemoCtx, DemoEntry, DemoExposed, DemoSlide } from '../../../types/deck'

const props = defineProps<{ slide: DemoSlide; demos: Record<string, DemoEntry>; active?: boolean; ctx: DemoCtx }>()
const { tx } = useDeckText()
const { t } = useI18n()
const entry = props.demos[props.slide.demo]
const component = entry ? defineAsyncComponent(entry.component) : null
const demo = ref<DemoExposed | null>(null),
  rootEl = ref<HTMLElement | null>(null)
const failed = ref(!entry)
onErrorCaptured((err) => {
  console.error('[demo]', props.slide.demo, err)
  failed.value = true
  return false
})

const safe = (fn?: () => void) => {
  try {
    fn?.()
  } catch (e) {
    console.error(e)
  }
}
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

/* ------------------------------------------------------------ autoplay */
const autoOn = inject<Ref<boolean>>('deckAutoplay', ref(false))
const hasAuto = !!(props.slide.autoplay && entry?.autoplay?.steps?.length)
const caption = ref('')
const ap = useAutoplay(rootEl, hasAuto ? entry?.autoplay : null, {
  onCaption: (c) => {
    caption.value = c
  },
  // recomeço do loop: a demo volta ao estado inicial e refaz a entrada
  restart: async () => {
    safe(() => demo.value?.leave?.())
    await nextFrame()
    await nextFrame()
    safe(() => demo.value?.enter?.())
  },
})
const human = (e: Event) => {
  if (e.isTrusted && hasAuto) ap.interrupt()
}
const syncAuto = () => {
  if (hasAuto && props.active && autoOn.value && demo.value) ap.start()
  else ap.stop()
}

const enter = () =>
  requestAnimationFrame(() => {
    safe(() => demo.value?.enter?.())
    syncAuto()
  })
watch(
  () => props.active,
  (on) => {
    if (on) enter()
    else {
      ap.stop()
      safe(() => demo.value?.leave?.())
    }
  },
)
// o componente assíncrono pode chegar depois do slide já estar ativo
watch(demo, (d) => {
  if (d && props.active) enter()
})
watch(autoOn, syncAuto)
</script>
