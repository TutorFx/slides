<template>
  <div class="content">
    <div class="eyebrow anim"><span class="dot" /><span class="t-label">{{ slide.eyebrow }}</span></div>
    <h1 class="t-h1 anim d1" v-html="slide.title" />
    <p class="t-body-l lede anim d2">{{ slide.lede }}</p>
    <ul class="points">
      <li v-for="([k, v], i) in slide.points" :key="k" class="anim" :class="`d${i + 3}`">
        <span class="k">{{ k }}</span><span class="v" v-html="v" />
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import type { ConceptSlide } from '../../../types/deck'

defineProps<{ slide: ConceptSlide }>()
</script>
