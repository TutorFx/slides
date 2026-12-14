<template>
  <div class="content">
    <div class="palette-bar anim"><i /><i /><i /><i /></div>
    <div v-if="slide.kicker" class="t-label anim d1" style="color: var(--muted)">{{ slide.kicker }}</div>
    <h1 class="t-display anim d2" v-html="slide.title" />
    <p v-if="slide.lede" class="t-body-l anim d3">{{ slide.lede }}</p>
    <div v-if="slide.tags?.length" class="meta anim d4">
      <span v-for="[accent, label] in slide.tags" :key="label"
        ><i class="dot" :class="`accent-${accent}`" />{{ label }}</span
      >
    </div>
  </div>
</template>

<script setup lang="ts">
import type { TitleSlide } from '../../../types/deck'

defineProps<{ slide: TitleSlide }>()
</script>
