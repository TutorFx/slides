<template>
  <div class="locale-switch" role="group" :aria-label="t('core.locale.label')">
    <span class="ms" aria-hidden="true">translate</span>
    <button
      v-for="l in locales"
      :key="l.code"
      type="button"
      :lang="l.language"
      :aria-pressed="l.code === locale"
      :class="{ on: l.code === locale }"
      :title="l.name"
      @click="setLocale(l.code)"
    >
      {{ short(l.code) }}
    </button>
  </div>
</template>

<script setup lang="ts">
// Seletor de idioma do core (usado no diretório). A escolha é salva pelo plugin locale.client.ts
// e vale para o diretório e para todas as apresentações.
const { t, locale, locales, setLocale } = useI18n()
const short = (code: string) => code.split('-')[0]!.toUpperCase()
</script>

<style scoped>
.locale-switch {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 44px;
  padding: 0 4px 0 14px;
  border-radius: var(--r-pill);
  background: var(--surface-2);
  color: var(--muted);
}
.locale-switch .ms {
  font-size: 20px;
  margin-right: 6px;
}
.locale-switch button {
  height: 36px;
  min-width: 44px;
  padding: 0 12px;
  border: 0;
  border-radius: var(--r-pill);
  background: transparent;
  font: 500 14px/1 var(--font);
  letter-spacing: 0.04em;
  color: var(--muted);
  cursor: pointer;
  transition:
    background-color var(--dur-s) var(--ease),
    color var(--dur-s) var(--ease);
}
.locale-switch button:hover {
  color: var(--ink);
}
.locale-switch button.on {
  background: #fff;
  color: var(--blue-600);
  box-shadow: var(--e1);
}
.locale-switch button:focus-visible {
  outline: 2px solid var(--blue-600);
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .locale-switch button {
    transition: none;
  }
}
</style>
