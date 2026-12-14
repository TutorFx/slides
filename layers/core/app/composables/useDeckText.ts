// Textos de apresentação traduzíveis: cada campo de texto de um deck (slides, demos.meta, legendas do autoplay,
// title/footer, app.config → decks) pode ser uma CHAVE de i18n (ex. 'rag.slides.title.title') ou um texto literal.
// tx(s) traduz se `s` é chave conhecida (no idioma atual ou no de fallback) e devolve o literal caso contrário,
// então um deck monolíngue continua funcionando sem arquivo de tradução.
export function useDeckText() {
  const { t, te, locale, fallbackLocale } = useI18n()
  const fb = () => (typeof fallbackLocale.value === 'string' ? fallbackLocale.value : 'pt-BR')
  const isKey = (s: string) => te(s) || te(s, fb())
  function tx(s: string): string
  function tx(s: string | undefined | null): string | undefined
  function tx(s: string | undefined | null) {
    if (s == null || s === '') return s ?? undefined
    void locale.value // dependência reativa explícita (troca de idioma re-renderiza)
    return isKey(s) ? t(s) : s
  }
  return { tx, locale }
}
