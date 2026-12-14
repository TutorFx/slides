<template>
  <div class="head">
    <div class="t-label anim" style="color: var(--muted)">{{ tx(slide.kicker) }}</div>
    <h1 class="t-h1 anim d1" style="margin-top: 20px" v-html="tx(slide.title)" />
  </div>
  <div class="cols">
    <div
      v-for="(c, i) in slide.cols"
      :key="c.go"
      class="col anim"
      :class="`d${i + 2}`"
      :data-go="c.go"
      @click="emit('go', c.go)"
    >
      <div class="n">{{ c.n }}</div>
      <h3 v-html="tx(c.title)" />
      <ul>
        <li v-for="[accent, label] in c.items" :key="label">
          <i class="dot" :class="`accent-${accent}`" />{{ tx(label) }}
        </li>
      </ul>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { AgendaSlide } from '../../../types/deck'

defineProps<{ slide: AgendaSlide }>()
const { tx } = useDeckText()
const emit = defineEmits<{ go: [id: string] }>()
</script>
