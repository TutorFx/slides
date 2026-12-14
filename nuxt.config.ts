// App host: só o diretório de apresentações. O motor fica em layers/core e cada apresentação é uma
// layer em layers/<slug>/ — o Nuxt registra automaticamente tudo o que estiver em ~~/layers/*.
export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  ssr: false,
  devtools: { enabled: false },
  // o diretório importa seus componentes explicitamente; só o core faz auto-import
  components: [],
  app: { head: { title: 'Apresentações' } },
  // textos do diretório (i18n/locales/); o módulo e o seletor de idioma vêm do core
  i18n: {
    locales: [
      { code: 'pt-BR', file: 'pt-BR.json' },
      { code: 'en', file: 'en.json' },
    ],
  },
})
