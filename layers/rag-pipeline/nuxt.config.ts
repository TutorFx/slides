// Apresentação "Pipeline RAG". Componentes são importados explicitamente (sem auto-import),
// assets ficam em public/decks/rag-pipeline/ (servidos em /decks/rag-pipeline/) e o CSS próprio sob .deck-rag-pipeline / .demo-*.
// Textos em i18n/locales/<idioma>/: deck.json (slides, metadados, legendas) + um arquivo por demo, todos sob a chave `rag`.
const files = (code: string) =>
  ['deck', 'parse', 'ingest', 'indexing', 'search', 'rerank', 'tests'].map((f) => `${code}/${f}.json`)

export default defineNuxtConfig({
  components: [],
  i18n: {
    locales: [
      { code: 'pt-BR', files: files('pt-BR') },
      { code: 'en', files: files('en') },
    ],
  },
})
