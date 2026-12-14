// Metadados exibidos no diretório de apresentações (mesclados com os das outras layers).
export default defineAppConfig({
  decks: {
    'rag-pipeline': {
      title: 'Pipeline RAG: do documento à resposta certa',
      description:
        'Como funciona um pipeline de RAG e como testá-lo: parse, ingestão, indexação, busca híbrida, rerank e testes.',
      date: '2026-12-13',
      tags: ['RAG', 'IA', 'Busca'],
      cover: '/decks/rag-pipeline/cover.webp',
      slides: 19,
    },
  },
})
