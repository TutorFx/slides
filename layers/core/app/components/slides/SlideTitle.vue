<template>
  <div class="content">
    <div class="palette-bar anim"><i /><i /><i /><i /></div>
    <div v-if="slide.kicker" class="t-label anim d1" style="color: var(--muted)">{{ tx(slide.kicker) }}</div>
    <h1 class="t-display anim d2" v-html="tx(slide.title)" />
    <p v-if="slide.lede" class="t-body-l anim d3">{{ tx(slide.lede) }}</p>
    <div v-if="slide.tags?.length" class="meta anim d4">
      <span v-for="[accent, label] in slide.tags" :key="label"
        ><i class="dot" :class="`accent-${accent}`" />{{ tx(label) }}</span
      >
    </div>
  </div>
</template>

<script setup lang="ts">
import type { TitleSlide } from '../../../types/deck'

defineProps<{ slide: TitleSlide }>()
const { tx } = useDeckText()
</script>
