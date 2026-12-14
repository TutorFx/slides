<template>
  <div class="dir">
    <header class="dir-head">
      <span class="palette-bar" aria-hidden="true"><i /><i /><i /><i /></span>
      <div class="dir-head-row">
        <div>
          <h1 class="dir-title">{{ t('hub.title') }}</h1>
          <p class="dir-count" aria-live="polite">{{ countLabel }}</p>
        </div>
        <div class="dir-tools">
          <label v-if="all.length > 1" class="dir-search">
            <span class="ms" aria-hidden="true">search</span>
            <span class="sr-only">{{ t('hub.searchLabel') }}</span>
            <input v-model="q" type="search" :placeholder="t('hub.search')" autocomplete="off" />
          </label>
          <LocaleSwitch />
        </div>
      </div>
    </header>

    <main>
      <ul v-if="list.length" class="dir-grid">
        <li v-for="d in list" :key="d.slug">
          <DeckCard :slug="d.slug" :deck="d" />
        </li>
      </ul>
      <p v-else class="dir-empty">
        {{ all.length ? t('hub.noMatch', { q }) : t('hub.empty') }}
      </p>
    </main>
  </div>
</template>

<script setup lang="ts">
// Diretório de apresentações: lista os decks registrados pelas layers (app.config → decks).
import DeckCard from '../components/DeckCard.vue'

const { t } = useI18n()
const { tx } = useDeckText()
useHead({ title: () => t('hub.title') })

const decks = useAppConfig().decks || {}
const q = ref('')

// ordena por data, mais recente primeiro; título/descrição/tags podem ser chaves de i18n (tx)
const all = computed(() =>
  Object.entries(decks)
    .map(([slug, d]) => ({
      slug,
      ...d,
      title: tx(d.title),
      description: tx(d.description),
      cover: tx(d.cover), // pode ser chave: uma capa por idioma (scripts/covers.ts gera cover.<código>.webp)
      tags: d.tags?.map((tag) => tx(tag)),
    }))
    .toSorted((a, b) => String(b.date || '').localeCompare(String(a.date || ''))),
)

// busca simples em título, descrição e tags (sem acento, sem caixa)
const norm = (s: unknown) =>
  String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
const list = computed(() => {
  const t = norm(q.value.trim())
  if (!t) return all.value
  return all.value.filter((d) => norm([d.title, d.description, ...(d.tags || [])].join(' ')).includes(t))
})

const countLabel = computed(() => {
  const n = all.value.length
  const base = t('hub.count', { n }, n)
  return q.value.trim() && list.value.length !== n ? t('hub.countOf', { m: list.value.length, base }) : base
})
</script>

<style scoped>
/* deck.css trava html/body (palco fixo); aqui a página precisa rolar */
:global(html:has(.dir)),
:global(html:has(.dir) body) {
  height: auto;
  overflow: auto;
}

.dir {
  max-width: 1200px;
  margin: 0 auto;
  padding: 88px 48px 120px;
}

.dir-head {
  margin-bottom: 56px;
}
.dir-head .palette-bar {
  margin-bottom: 28px;
  gap: 6px;
}
.dir-head .palette-bar i {
  display: block;
  width: 32px;
  height: 6px;
  border-radius: 3px;
}
.dir-head-row {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  flex-wrap: wrap;
}
.dir-title {
  font: 400 48px/1.1 var(--font);
  letter-spacing: -0.02em;
  color: var(--ink);
}
.dir-count {
  margin-top: 12px;
  font: 400 16px/1.4 var(--font);
  color: var(--faint);
}

.dir-tools {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.dir-search {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 280px;
  max-width: 100%;
  height: 44px;
  padding: 0 16px;
  border-radius: var(--r-pill);
  background: var(--surface-2);
  color: var(--muted);
  transition:
    background-color var(--dur-s) var(--ease),
    box-shadow var(--dur-s) var(--ease);
}
.dir-search:focus-within {
  background: #fff;
  box-shadow: inset 0 0 0 2px var(--blue-600);
}
.dir-search .ms {
  font-size: 22px;
}
.dir-search input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  font-size: 15px;
  color: var(--ink);
}
.dir-search input::placeholder {
  color: var(--faint);
}

.dir-grid {
  list-style: none;
  display: grid;
  gap: 28px;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
}

.dir-empty {
  padding: 64px 0;
  font: 400 16px/1.5 var(--font);
  color: var(--muted);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

@media (max-width: 600px) {
  .dir {
    padding: 48px 20px 80px;
  }
  .dir-head {
    margin-bottom: 36px;
  }
  .dir-title {
    font-size: 36px;
  }
  .dir-tools,
  .dir-search {
    width: 100%;
  }
  .dir-search {
    flex: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .dir-search {
    transition: none;
  }
}
</style>
