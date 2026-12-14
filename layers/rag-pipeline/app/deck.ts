// Apresentação "Pipeline RAG": conteúdo dos slides, demos e layout dos modelos 3D.
import type {
  Accent,
  AutoplayStep,
  ConceptSlide,
  DeckScene,
  DemoSlide,
  ModelPlacement,
  Slide,
  SummarySlide,
} from '#layers/core/types/deck'
import { defineDeck } from '#layers/core/app/utils/defineDeck'
import MOTION from './motion/index'

/* 3D: [x, y, tamanho] em px do palco — tamanho = maior dimensão do modelo na tela. */
const CORNER: ModelPlacement = [1736, 152, 176]
const FLOW_X = [300, 564, 828, 1092, 1356, 1620]
const FLOW: SummarySlide['flow'] = [
  { model: 'parse', label: 'Parse', cap: 'estrutura', accent: 'blue', target: 'parse' },
  { model: 'ingest', label: 'Ingestão', cap: 'chunks', accent: 'red', target: 'ingest' },
  { model: 'index', label: 'Indexação', cap: 'vetor + tokens', accent: 'yellow', target: 'index' },
  { model: 'search', label: 'Busca', cap: 'vetorial + léxica', accent: 'green', target: 'search' },
  { model: 'rerank', label: 'Rerank', cap: 'cross-encoder', accent: 'blue', target: 'rerank' },
  { model: 'tests', label: 'Testes', cap: 'métricas · CI', accent: 'green', target: 'tests' },
]

const LAYOUT: DeckScene['layout'] = {
  title: { cover: [1400, 540, 760] },
  agenda: {},
  div1: { parse: [1110, 610, 280], ingest: [1400, 600, 290], index: [1680, 610, 255] },
  parse: { parse: [1380, 540, 700] },
  'parse-demo': { parse: CORNER },
  ingest: { ingest: [1390, 540, 660] },
  'ingest-demo': { ingest: CORNER },
  index: { index: [1390, 545, 640] },
  'index-demo': { index: CORNER },
  div2: { search: [1250, 590, 420], rerank: [1650, 610, 400] },
  search: { search: [1390, 540, 600] },
  'search-demo': { search: CORNER },
  rerank: { rerank: [1390, 560, 660] },
  'rerank-demo': { rerank: CORNER },
  div3: { tests: [1440, 560, 560] },
  tests: { tests: [1400, 540, 620] },
  'tests-demo': { tests: CORNER },
  // os testes vêm do canto por último, depois da cascata das outras etapas: "fecham o ciclo"
  summary: Object.fromEntries(
    FLOW.map((f, i): [string, ModelPlacement] => [
      f.model,
      [FLOW_X[i]!, 520, 196, f.model === 'tests' ? { delay: 30 } : undefined],
    ]),
  ),
  end: { cover: [1400, 540, 700] },
}
const concept = (
  id: string,
  accent: Accent,
  eyebrow: string,
  title: string,
  lede: string,
  points: ConceptSlide['points'],
): ConceptSlide => ({ id, type: 'concept', accent, eyebrow, title, lede, points })
const demo = (id: string, demoId: string, extra: Partial<DemoSlide> = {}): DemoSlide => ({
  id,
  type: 'demo',
  demo: demoId,
  ...extra,
})

/* Autoplay das demos (slideshow, ver core/composables/useAutoplay.ts). Cada roteiro começa com um passo sem
   legenda que normaliza o estado (a demo não necessariamente reseta em leave/enter) e só mexe no que difere. */
const $ = <E extends Element = HTMLElement>(root: ParentNode, sel: string): E | null => {
  const el = root.querySelector<E>(sel)
  if (!el) console.warn('[autoplay] seletor não encontrado:', sel)
  return el
}
const hoverEl = (el: Element | null) =>
  el && ['pointerover', 'mouseover'].forEach((t) => el.dispatchEvent(new MouseEvent(t, { bubbles: true })))
/** clica `sel` só se ele ainda não está no estado pedido (`isOn(el)` verdadeiro = já está) */
const clickUnless = (root: ParentNode, sel: string, isOn = (el: HTMLElement) => el.classList.contains('on')) => {
  const el = $(root, sel)
  if (el && !isOn(el)) el.click()
}
/** ajusta um input (range/texto) só se o valor difere, disparando input/change como o v-model espera */
const setUnless = (root: ParentNode, sel: string, v: string | number) => {
  const el = $<HTMLInputElement>(root, sel)
  if (!el || el.value === String(v)) return
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v) // value é accessor no protótipo
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
}
const pause = (caption: string, wait: number): AutoplayStep => ({ run: () => {}, caption, wait })

const SLIDES: Slide[] = [
  {
    id: 'title',
    type: 'title',
    kicker: 'RAG · Retrieval-Augmented Generation',
    title: 'Do documento<br>à resposta certa',
    lede: 'Como funciona um pipeline de RAG e como testar cada etapa.',
    tags: [
      ['blue', 'Parse'],
      ['red', 'Ingestão'],
      ['yellow', 'Indexação'],
      ['green', 'Busca híbrida'],
      ['blue', 'Rerank'],
      ['green', 'Testes'],
    ],
  },
  {
    id: 'agenda',
    type: 'agenda',
    kicker: 'Agenda',
    title: 'Três partes, seis etapas',
    cols: [
      {
        go: 'div1',
        n: '01',
        title: 'Preparação<br>dos dados',
        items: [
          ['blue', 'Parse'],
          ['red', 'Ingestão'],
          ['yellow', 'Indexação'],
        ],
      },
      {
        go: 'div2',
        n: '02',
        title: 'Recuperação<br>do contexto',
        items: [
          ['green', 'Busca vetorial + léxica'],
          ['blue', 'Rerank'],
        ],
      },
      { go: 'div3', n: '03', title: 'Qualidade<br>mensurável', items: [['green', 'Testes e métricas']] },
    ],
  },
  {
    id: 'div1',
    type: 'divider',
    num: '01',
    title: 'Preparação<br>dos dados',
    sub: 'Lixo entra, lixo sai: a qualidade da resposta começa muito antes da pergunta.',
    steps: [
      ['blue', 'Parse'],
      ['red', 'Ingestão'],
      ['yellow', 'Indexação'],
    ],
  },
  concept(
    'parse',
    'blue',
    '01 · Parse',
    'Extrair texto<br>e estrutura',
    'O parser converte cada arquivo em blocos tipados, já limpos e com metadados.',
    [
      ['Formatos variados', 'PDF, DOCX, HTML, planilhas e imagens com OCR.'],
      ['Layout vira semântica', 'Títulos, parágrafos, listas e tabelas identificados.'],
      ['Metadados e limpeza', 'Fonte, página e seção; cabeçalhos e rodapés fora.'],
    ],
  ),
  demo('parse-demo', 'parse', { autoplay: true }),
  concept(
    'ingest',
    'red',
    '02 · Ingestão',
    'Limpar, fatiar<br>e enriquecer',
    'Os blocos viram chunks: grandes para ter contexto, pequenos para a busca ser precisa.',
    [
      ['Chunking', 'Tamanho fixo, por sentença ou por seção.'],
      ['Overlap', 'Repete as bordas para não perder contexto entre cortes.'],
      ['Deduplicação e versão', 'Hash de conteúdo e reprocessamento incremental.'],
    ],
  ),
  demo('ingest-demo', 'ingest', { autoplay: true }),
  concept(
    'index',
    'yellow',
    '03 · Indexação',
    'Um chunk,<br>dois índices',
    'Um índice captura o significado; o outro, os termos exatos.',
    [
      ['Denso', 'Tokenizer de subpalavras → embedding → índice vetorial (HNSW).'],
      ['Esparso', 'Normalização, stopwords e stemming → índice invertido (BM25).'],
      ['Por que os dois', 'O denso pega sinônimos e paráfrases; o esparso, códigos, siglas e nomes.'],
    ],
  ),
  demo('index-demo', 'indexing', { autoplay: true }),
  {
    id: 'div2',
    type: 'divider',
    num: '02',
    title: 'Recuperação<br>do contexto',
    sub: 'Primeiro achar candidatos com alto recall; depois ordená-los com precisão.',
    steps: [
      ['green', 'Busca vetorial + léxica'],
      ['blue', 'Rerank'],
    ],
  },
  concept(
    'search',
    'green',
    '04 · Busca híbrida',
    'Vetorial<br>+ léxica',
    'Uma busca acha o que a outra deixa passar, e a fusão junta os rankings sem precisar calibrar as notas.',
    [
      ['Vetorial', 'Similaridade de cosseno no espaço de embeddings.'],
      ['Léxica', 'BM25 premia termos exatos e raros: “504”, “OAuth2”.'],
      ['Fusão RRF', '<code>score = Σ 1 / (k + rank)</code>, com k = 60.'],
    ],
  ),
  demo('search-demo', 'search'),
  concept(
    'rerank',
    'blue',
    '05 · Rerank',
    'Um juiz mais<br>preciso para o topo',
    'Um cross-encoder lê pergunta e documento juntos e reordena só os melhores candidatos.',
    [
      ['Cross-encoder', 'Atenção conjunta entre pergunta e documento.'],
      ['Funil', 'Top-50 barato na busca, top-5 preciso para o LLM.'],
      ['Custo', 'Latência por par: limite o k e processe em lote.'],
    ],
  ),
  demo('rerank-demo', 'rerank', { autoplay: true }),
  {
    id: 'div3',
    type: 'divider',
    num: '03',
    title: 'Qualidade<br>mensurável',
    sub: 'Sem medir, cada ajuste de chunk, modelo ou prompt é um palpite.',
    steps: [
      ['green', 'Golden set'],
      ['green', 'Métricas'],
      ['green', 'Gate no CI'],
    ],
  },
  concept(
    'tests',
    'green',
    '06 · Testes',
    'Medir<br>para melhorar',
    'Um golden set e métricas automáticas mostram se cada ajuste ajudou ou atrapalhou.',
    [
      ['Recuperação', 'Recall@k, MRR e nDCG sobre perguntas com resposta conhecida.'],
      ['Geração', 'Fidelidade ao contexto e citações corretas, com LLM como juiz.'],
      ['Regressão no CI', 'O merge é bloqueado se a métrica cair.'],
    ],
  ),
  demo('tests-demo', 'tests', { autoplay: true }),
  {
    id: 'summary',
    type: 'summary',
    kicker: 'Resumo',
    title: 'O pipeline completo',
    lede: 'Cada etapa alimenta a próxima, e os testes fecham o ciclo.',
    flow: FLOW,
    flowX: FLOW_X,
  },
  { id: 'end', type: 'end', title: 'Obrigado', lede: 'Perguntas?' },
]

export default defineDeck({
  slug: 'rag-pipeline',
  title: 'Pipeline RAG: do documento à resposta certa',
  footer: 'Pipeline RAG',
  slides: SLIDES,
  chromeless: ['title', 'end'],
  demos: {
    parse: {
      meta: { accent: 'blue', eyebrow: 'Demo · Parse', title: 'Do PDF bagunçado aos blocos tipados' },
      component: () => import('./components/demos/DemoParse.vue'),
      // a varredura já roda no enter(); o roteiro acompanha e depois aponta cada decisão do parser
      autoplay: {
        steps: [
          {
            run: (r) => {
              hoverEl($(r, '.bar'))
              clickUnless(r, '.seg button[data-v="blocks"]')
            },
            wait: 300,
          },
          pause('A varredura detecta cada bloco e o seu tipo', 3200),
          {
            hover: '.ov .box[data-k="header"]',
            caption: 'Cabeçalho e rodapé saem do texto e viram metadados',
            wait: 3600,
          },
          { hover: '.ov .box[data-k="b1"]', caption: 'Hifenização desfeita: a palavra volta inteira', wait: 3600 },
          { hover: '.ov .box[data-k="b2"]', caption: 'A tabela continua tabela: linhas e colunas', wait: 3400 },
          { click: '.seg button[data-v="md"]', caption: 'Em Markdown, pronta para o chunking', wait: 3400 },
          {
            click: '.seg button[data-v="json"]',
            caption: 'Em JSON: tipo, metadados e origem de cada bloco',
            wait: 3600,
          },
        ],
        loopDelay: 3200,
        startDelay: 1400,
      },
    },
    ingest: {
      meta: { accent: 'red', eyebrow: 'Demo · Ingestão', title: 'Chunking: onde cortar o texto' },
      component: () => import('./components/demos/DemoIngest.vue'),
      autoplay: {
        steps: [
          {
            run: (r) => {
              clickUnless(r, '.seg button[data-m="fixed"]')
              setUnless(r, '.rng-size', 40)
              setUnless(r, '.rng-ov', 5)
            },
            wait: 300,
          },
          pause('Tamanho fixo: 3 das 16 frases cortadas ao meio', 3600),
          { input: ['.rng-ov', 0], caption: 'Sem overlap: 5 frases partidas, contexto perdido', wait: 3400 },
          { input: ['.rng-ov', 15], caption: 'Overlap 15: só 1 corte, mas 50% repetido', wait: 3600 },
          { click: '.seg button[data-m="sentence"]', caption: 'Por sentença: nenhuma frase partida', wait: 3400 },
          { click: '.seg button[data-m="section"]', caption: 'Por seção: corta nos títulos primeiro', wait: 3400 },
          { input: ['.rng-size', 80], caption: 'Chunk grande: menos pedaços, busca menos precisa', wait: 3600 },
        ],
        loopDelay: 3200,
        startDelay: 1400,
      },
    },
    indexing: {
      meta: { accent: 'yellow', eyebrow: 'Demo · Indexação', title: 'Um chunk, duas representações' },
      component: () => import('./components/demos/DemoIndexing.vue'),
      autoplay: {
        steps: [
          { run: (r) => clickUnless(r, '.ix-ex .chip:nth-of-type(1)'), wait: 300 },
          {
            hover: '.ix-wp .ix-tok[data-hk="tok"]:has(.ix-hh)',
            caption: '“reembolso”: subpalavras no denso, “reembols” no BM25',
            wait: 3800,
          },
          {
            hover: '.ix-tbl .ix-tr[data-term="a-4521"]',
            caption: 'O WordPiece quebra o código; o BM25 guarda “a-4521”',
            wait: 3800,
          },
          {
            click: '.ix-ex .chip:nth-of-type(2)',
            caption: 'Siglas e códigos: termos exatos e raros no BM25',
            wait: 3800,
          },
          {
            click: '.ix-ex .chip:nth-of-type(3)',
            caption: 'Sem dizer “reembolso”, o vetor acha a devolução',
            wait: 4000,
          },
          {
            type: ['.ix-top .field', 'prazo para devolver o dinheiro', 14],
            caption: 'Qualquer chunk: os dois índices se refazem',
            wait: 3400,
          },
        ],
        loopDelay: 3200,
        startDelay: 1400,
      },
    },
    search: {
      meta: { accent: 'green', eyebrow: 'Demo · Busca híbrida', title: 'Vetorial + léxica, fundidas com RRF' },
      component: () => import('./components/demos/DemoSearch.vue'),
      autoplay: {
        steps: [
          {
            run: (r) => {
              hoverEl($(r, '.top'))
              clickUnless(
                r,
                '.chip[data-q="erro 504 na api"]',
                () => $<HTMLInputElement>(r, '.qbox .field')?.value === 'erro 504 na api',
              )
            },
            wait: 300,
          },
          pause('A vetorial vê o tema; o BM25 acerta o termo “504”', 4200),
          { hover: '.rcol.f .item.first', caption: 'Fusão RRF: soma 1/(60 + posição) de cada lista', wait: 4200 },
          {
            run: (r) => {
              hoverEl($(r, '.top'))
              $(r, '.chip[data-q="quero meu dinheiro de volta"]')?.click()
            },
            caption: 'Sem palavra em comum: só a vetorial entende',
            wait: 4000,
          },
          {
            run: (r) => $(r, '.chip[data-q="esqueci minha senha e não consigo entrar"]')?.click(),
            caption: 'Paráfrase: só a vetorial acha “Recuperar acesso”',
            wait: 4000,
          },
          { type: ['.qbox .field', 'OAuth2', 8], caption: 'Sigla exata: a léxica isola o guia de OAuth2', wait: 3800 },
        ],
        loopDelay: 3200,
        startDelay: 1400,
      },
    },
    rerank: {
      meta: { accent: 'blue', eyebrow: 'Demo · Rerank', title: 'O cross-encoder reordena o topo' },
      component: () => import('./components/demos/DemoRerank.vue'),
      autoplay: {
        steps: [
          { run: (r) => clickUnless(r, '.btn-run', (el) => !/Ordem original/.test(el.textContent)), wait: 300 },
          pause('O melhor documento ficou em 4º, fora do contexto', 4200),
          { click: '.btn-run', caption: 'O cross-encoder pontua cada par pergunta + doc', wait: 4400 },
          pause('Precisão@3: de 33% para 100%, por +120 ms', 4000),
          { click: '.btn-run', caption: 'Sem rerank: só 1 relevante chega ao LLM', wait: 3800 },
          { click: '.btn-run', caption: 'Com rerank: os 3 relevantes vão para o contexto', wait: 4200 },
        ],
        loopDelay: 3400,
        startDelay: 1400,
      },
    },
    tests: {
      meta: { accent: 'green', eyebrow: 'Demo · Testes', title: 'Cada mudança medida no golden set' },
      component: () => import('./components/demos/DemoTests.vue'),
      autoplay: {
        steps: [
          { run: (r) => clickUnless(r, '.seg button[data-cfg="vetorial"]'), wait: 300 },
          pause('Linha de base: só vetorial, Recall@5 = 0,68', 4000),
          pause('Abaixo de 0,80 no Recall@5, o CI bloqueia o merge', 3800),
          {
            click: '.seg button[data-cfg="hibrida"]',
            caption: 'Híbrida: o BM25 acha o “504” e o gate aprova',
            wait: 4400,
          },
          { click: '.seg button[data-cfg="rerank"]', caption: 'Com rerank: 5 de 5 casos no top-3', wait: 4200 },
          { click: '.seg button[data-cfg="vetorial"]', caption: 'Regrediu? O gate do CI barra o merge', wait: 4000 },
        ],
        loopDelay: 3400,
        startDelay: 1400,
      },
    },
  },
  scene: {
    base: '/decks/rag-pipeline/models/',
    models: ['cover', 'parse', 'ingest', 'index', 'search', 'rerank', 'tests'],
    // orientação de repouso por modelo: [inclinação (x), giro (y)]
    orientation: {
      cover: [0.1, -0.2],
      parse: [0.12, -0.26],
      ingest: [0.34, -0.25],
      index: [0.24, -0.3],
      search: [0.06, -0.28],
      rerank: [0.26, -0.36],
      tests: [0.08, -0.3],
    },
    noShadow: /^(item|acc_|dot)/, // peças flutuantes deixariam manchas de sombra
    layout: LAYOUT,
    motion: MOTION,
  },
})
