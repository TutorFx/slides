// Opções de runtime do vue-i18n (compartilhadas por todas as layers).
export default defineI18nConfig(() => ({
  fallbackLocale: 'pt-BR',
  // textos de slide usam <br>/<code> e são renderizados com v-html; o conteúdo é nosso, não do usuário
  warnHtmlMessage: false,
}))
