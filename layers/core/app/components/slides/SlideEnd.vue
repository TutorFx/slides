<template>
  <div class="content">
    <div class="palette-bar anim"><i /><i /><i /><i /></div>
    <h1 class="t-display anim d1" v-html="tx(slide.title)" />
    <p v-if="slide.lede" class="t-body-l anim d2">{{ tx(slide.lede) }}</p>
  </div>
</template>

<script setup lang="ts">
import type { EndSlide } from '../../../types/deck'

defineProps<{ slide: EndSlide }>()
const { tx } = useDeckText()
</script>
