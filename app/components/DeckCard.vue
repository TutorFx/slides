<template>
  <NuxtLink :to="`/${slug}`" class="dc" :aria-label="`${deck.title} — ${dateLabel}, ${slidesLabel}`">
    <div class="dc-cover">
      <img v-if="deck.cover && !broken" :src="coverSrc" alt="" loading="lazy" decoding="async" @error="broken = true" />
      <!-- capa ausente: bloco tonal com a palette-bar -->
      <div v-else class="dc-fallback" aria-hidden="true">
        <span class="palette-bar"><i /><i /><i /><i /></span>
        <span class="dc-fallback-title">{{ deck.title }}</span>
      </div>
    </div>

    <div class="dc-body">
      <h2 class="dc-title">{{ deck.title }}</h2>
      <p class="dc-desc">{{ deck.description }}</p>
      <p class="dc-meta">
        <time :datetime="deck.date">{{ dateLabel }}</time>
        <span aria-hidden="true">·</span>
        <span>{{ slidesLabel }}</span>
      </p>
      <ul v-if="deck.tags?.length" class="dc-tags" :aria-label="t('hub.tags')">
        <li v-for="t in deck.tags" :key="t">{{ t }}</li>
      </ul>
    </div>
  </NuxtLink>
</template>

<script setup lang="ts">
import type { DeckMeta } from '#layers/core/types/deck'

const props = defineProps<{ slug: string; deck: DeckMeta }>()

const { t, locale } = useI18n()
const broken = ref(false)
const slidesLabel = computed(() => t('hub.slides', { n: props.deck.slides ?? 0 }, props.deck.slides ?? 0))
// respeita app.baseURL (site publicado num subcaminho)
const coverSrc = computed(() => useRuntimeConfig().app.baseURL.replace(/\/$/, '') + props.deck.cover)

// 'AAAA-MM-DD' interpretado como data local (evita voltar um dia por fuso)
const fmt = computed(() => new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'short', year: 'numeric' }))
const dateLabel = computed(() => {
  const [y, m, d] = String(props.deck.date || '')
    .split('-')
    .map(Number)
  return y ? fmt.value.format(new Date(y, (m || 1) - 1, d || 1)) : ''
})
</script>

<style scoped>
.dc {
  display: flex;
  flex-direction: column;
  height: 100%;
  color: inherit;
  text-decoration: none;
  background: #fff;
  border: 1px solid var(--line-soft);
  border-radius: var(--r-m);
  overflow: hidden;
  transition:
    box-shadow var(--dur-s) var(--ease),
    border-color var(--dur-s) var(--ease),
    transform var(--dur-s) var(--ease);
}
.dc:hover {
  border-color: transparent;
  box-shadow: var(--e2);
  transform: translateY(-2px);
}
.dc:focus-visible {
  outline: 3px solid var(--blue-600);
  outline-offset: 3px;
}
.dc:active {
  transform: none;
  box-shadow: var(--e1);
}

.dc-cover {
  position: relative;
  aspect-ratio: 16 / 9;
  background: var(--surface);
  border-bottom: 1px solid var(--line-soft);
}
.dc-cover img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.dc-fallback {
  position: absolute;
  inset: 0;
  padding: 8% 9%;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 14px;
  background: var(--grey-50);
}
/* palette-bar do deck.css, em escala de miniatura */
.dc-fallback .palette-bar {
  margin: 0;
  gap: 5px;
}
.dc-fallback .palette-bar i {
  display: block;
  width: 26px;
  height: 5px;
  border-radius: 3px;
}
.dc-fallback-title {
  font: 400 clamp(17px, 1.6vw, 22px)/1.2 var(--font);
  letter-spacing: -0.01em;
  color: var(--ink);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  max-width: 85%;
}

.dc-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 20px 22px 22px;
  flex: 1;
}
.dc-title {
  font: 500 18px/1.35 var(--font);
  color: var(--ink);
}
.dc:hover .dc-title {
  color: var(--blue-700);
}
.dc-desc {
  font: 400 15px/1.5 var(--font);
  color: var(--muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.dc-meta {
  display: flex;
  gap: 8px;
  margin-top: 4px;
  font: 400 13px/1.4 var(--font);
  color: var(--faint);
  font-variant-numeric: tabular-nums;
}
.dc-tags {
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: auto;
  padding-top: 10px;
}
.dc-tags li {
  height: 24px;
  padding: 0 10px;
  display: inline-flex;
  align-items: center;
  border-radius: var(--r-pill);
  background: var(--surface-2);
  color: var(--muted);
  font: 500 12px/1 var(--font);
}

@media (prefers-reduced-motion: reduce) {
  .dc,
  .dc:hover {
    transition: none;
    transform: none;
  }
}
</style>
