<template>
  <div class="num anim">{{ slide.num }}</div>
  <div class="content">
    <h1 class="t-display anim d1" v-html="tx(slide.title)" />
    <p class="t-body-l sub anim d2">{{ tx(slide.sub) }}</p>
    <div class="steps anim d3">
      <template v-for="([accent, label], i) in slide.steps" :key="label">
        <span v-if="i" class="ms">arrow_forward</span>
        <span class="step-chip" :class="`accent-${accent}`"><i class="dot" />{{ tx(label) }}</span>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { DividerSlide } from '../../../types/deck'

defineProps<{ slide: DividerSlide }>()
const { tx } = useDeckText()
</script>
