// Metadados exibidos no diretório de apresentações (mesclados com os das outras layers).
export default defineAppConfig({
  decks: {
    'rag-pipeline': {
      // título/descrição: chaves de i18n (i18n/locales/<idioma>/deck.json), traduzidas pelo diretório com tx()
      title: 'rag.title',
      description: 'rag.meta.description',
      date: '2026-12-13',
      tags: ['RAG', 'rag.meta.tagAI', 'rag.stage.searchShort'],
      cover: 'rag.meta.cover', // cover.webp (pt-BR) · cover.en.webp
      slides: 19,
    },
  },
})
