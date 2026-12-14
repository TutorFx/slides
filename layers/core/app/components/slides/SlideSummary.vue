<template>
  <div class="head">
    <div class="t-label anim" style="color: var(--muted)">{{ tx(slide.kicker) }}</div>
    <h1 class="t-h1 anim d1" style="margin-top: 20px" v-html="tx(slide.title)" />
    <p v-if="slide.lede" class="t-body-l anim d2">{{ tx(slide.lede) }}</p>
  </div>
  <div class="flow">
    <template v-for="(f, i) in slide.flow" :key="f.model">
      <button
        class="flow-node anim"
        :class="[`accent-${f.accent}`, `d${Math.min(6, i + 2)}`]"
        :style="{ left: slide.flowX[i]! - 115 + 'px' }"
        @click="emit('go', f.target)"
        @pointerenter="emit('hover', f.model)"
        @pointerleave="emit('hover', null)"
      >
        <span class="lbl"><span class="dot" /><b>{{ tx(f.label) }}</b><small>{{ tx(f.cap) }}</small></span>
      </button>
      <span
        v-if="i < slide.flow.length - 1"
        class="ms flow-chev anim d3"
        :style="{ left: (slide.flowX[i]! + slide.flowX[i + 1]!) / 2 - 18 + 'px' }"
        >chevron_right</span
      >
    </template>
  </div>
</template>

<script setup lang="ts">
// slide.flow: [{ model, label, cap, accent, target }] · slide.flowX: x (px do palco) de cada etapa
import type { SummarySlide } from '../../../types/deck'

defineProps<{ slide: SummarySlide }>()
const { tx } = useDeckText()
const emit = defineEmits<{ go: [id: string]; hover: [model: string | null] }>()
</script>
