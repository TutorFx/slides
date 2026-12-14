// Idioma da interface: restaura a escolha salva (cookie) antes da 1ª renderização e mantém <html lang> em dia.
// O padrão é pt-BR (i18n.defaultLocale); não há detecção pelo navegador de propósito.
export const LOCALE_COOKIE = 'deck_locale'

export default defineNuxtPlugin({
  name: 'deck-locale',
  dependsOn: ['i18n:plugin'],
  async setup(nuxtApp) {
    const i18n = nuxtApp.$i18n
    const saved = useCookie<string | null>(LOCALE_COOKIE, { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
    if (saved.value && saved.value !== i18n.locale.value && i18n.localeCodes.value.includes(saved.value as never))
      await i18n.setLocale(saved.value as never)
    watch(
      i18n.locale,
      (code) => {
        document.documentElement.lang = code
        saved.value = code
      },
      { immediate: true },
    )
  },
})
