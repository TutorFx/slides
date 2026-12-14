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

/* Textos: chaves de i18n em i18n/locales/<idioma>/deck.json (o core traduz com tx(); ver useDeckText).
   Os dados das demos (documentos, consultas, chunks) continuam em português nos dois idiomas. */
const k = (key: string) => `rag.${key}`

/* 3D: [x, y, tamanho] em px do palco — tamanho = maior dimensão do modelo na tela. */
const CORNER: ModelPlacement = [1736, 152, 176]
const FLOW_X = [300, 564, 828, 1092, 1356, 1620]
const FLOW: SummarySlide['flow'] = [
  { model: 'parse', label: k('stage.parse'), cap: k('flow.parse'), accent: 'blue', target: 'parse' },
  { model: 'ingest', label: k('stage.ingest'), cap: k('flow.ingest'), accent: 'red', target: 'ingest' },
  { model: 'index', label: k('stage.index'), cap: k('flow.index'), accent: 'yellow', target: 'index' },
  { model: 'search', label: k('stage.searchShort'), cap: k('flow.search'), accent: 'green', target: 'search' },
  { model: 'rerank', label: k('stage.rerank'), cap: k('flow.rerank'), accent: 'blue', target: 'rerank' },
  { model: 'tests', label: k('stage.tests'), cap: k('flow.tests'), accent: 'green', target: 'tests' },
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
    kicker: k('slides.title.kicker'),
    title: k('slides.title.title'),
    lede: k('slides.title.lede'),
    tags: [
      ['blue', k('stage.parse')],
      ['red', k('stage.ingest')],
      ['yellow', k('stage.index')],
      ['green', k('stage.hybrid')],
      ['blue', k('stage.rerank')],
      ['green', k('stage.tests')],
    ],
  },
  {
    id: 'agenda',
    type: 'agenda',
    kicker: k('slides.agenda.kicker'),
    title: k('slides.agenda.title'),
    cols: [
      {
        go: 'div1',
        n: '01',
        title: k('part1'),
        items: [
          ['blue', k('stage.parse')],
          ['red', k('stage.ingest')],
          ['yellow', k('stage.index')],
        ],
      },
      {
        go: 'div2',
        n: '02',
        title: k('part2'),
        items: [
          ['green', k('stage.vecLex')],
          ['blue', k('stage.rerank')],
        ],
      },
      { go: 'div3', n: '03', title: k('part3'), items: [['green', k('stage.testsMetrics')]] },
    ],
  },
  {
    id: 'div1',
    type: 'divider',
    num: '01',
    title: k('part1'),
    sub: k('slides.div1.sub'),
    steps: [
      ['blue', k('stage.parse')],
      ['red', k('stage.ingest')],
      ['yellow', k('stage.index')],
    ],
  },
  concept('parse', 'blue', k('slides.parse.eyebrow'), k('slides.parse.title'), k('slides.parse.lede'), [
    [k('slides.parse.p1k'), k('slides.parse.p1v')],
    [k('slides.parse.p2k'), k('slides.parse.p2v')],
    [k('slides.parse.p3k'), k('slides.parse.p3v')],
  ]),
  demo('parse-demo', 'parse', { autoplay: true }),
  concept('ingest', 'red', k('slides.ingest.eyebrow'), k('slides.ingest.title'), k('slides.ingest.lede'), [
    [k('slides.ingest.p1k'), k('slides.ingest.p1v')],
    [k('slides.ingest.p2k'), k('slides.ingest.p2v')],
    [k('slides.ingest.p3k'), k('slides.ingest.p3v')],
  ]),
  demo('ingest-demo', 'ingest', { autoplay: true }),
  concept('index', 'yellow', k('slides.index.eyebrow'), k('slides.index.title'), k('slides.index.lede'), [
    [k('slides.index.p1k'), k('slides.index.p1v')],
    [k('slides.index.p2k'), k('slides.index.p2v')],
    [k('slides.index.p3k'), k('slides.index.p3v')],
  ]),
  demo('index-demo', 'indexing', { autoplay: true }),
  {
    id: 'div2',
    type: 'divider',
    num: '02',
    title: k('part2'),
    sub: k('slides.div2.sub'),
    steps: [
      ['green', k('stage.vecLex')],
      ['blue', k('stage.rerank')],
    ],
  },
  concept('search', 'green', k('slides.search.eyebrow'), k('slides.search.title'), k('slides.search.lede'), [
    [k('slides.search.p1k'), k('slides.search.p1v')],
    [k('slides.search.p2k'), k('slides.search.p2v')],
    [k('slides.search.p3k'), k('slides.search.p3v')],
  ]),
  demo('search-demo', 'search'),
  concept('rerank', 'blue', k('slides.rerank.eyebrow'), k('slides.rerank.title'), k('slides.rerank.lede'), [
    [k('slides.rerank.p1k'), k('slides.rerank.p1v')],
    [k('slides.rerank.p2k'), k('slides.rerank.p2v')],
    [k('slides.rerank.p3k'), k('slides.rerank.p3v')],
  ]),
  demo('rerank-demo', 'rerank', { autoplay: true }),
  {
    id: 'div3',
    type: 'divider',
    num: '03',
    title: k('part3'),
    sub: k('slides.div3.sub'),
    steps: [
      ['green', k('slides.div3.s1')],
      ['green', k('slides.div3.s2')],
      ['green', k('slides.div3.s3')],
    ],
  },
  concept('tests', 'green', k('slides.tests.eyebrow'), k('slides.tests.title'), k('slides.tests.lede'), [
    [k('slides.tests.p1k'), k('slides.tests.p1v')],
    [k('slides.tests.p2k'), k('slides.tests.p2v')],
    [k('slides.tests.p3k'), k('slides.tests.p3v')],
  ]),
  demo('tests-demo', 'tests', { autoplay: true }),
  {
    id: 'summary',
    type: 'summary',
    kicker: k('slides.summary.kicker'),
    title: k('slides.summary.title'),
    lede: k('slides.summary.lede'),
    flow: FLOW,
    flowX: FLOW_X,
  },
  { id: 'end', type: 'end', title: k('slides.end.title'), lede: k('slides.end.lede') },
]

export default defineDeck({
  slug: 'rag-pipeline',
  title: k('title'),
  footer: k('footer'),
  slides: SLIDES,
  chromeless: ['title', 'end'],
  demos: {
    parse: {
      meta: { accent: 'blue', eyebrow: k('demos.parse.eyebrow'), title: k('demos.parse.title') },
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
          pause(k('demos.parse.c1'), 3200),
          {
            hover: '.ov .box[data-k="header"]',
            caption: k('demos.parse.c2'),
            wait: 3600,
          },
          { hover: '.ov .box[data-k="b1"]', caption: k('demos.parse.c3'), wait: 3600 },
          { hover: '.ov .box[data-k="b2"]', caption: k('demos.parse.c4'), wait: 3400 },
          { click: '.seg button[data-v="md"]', caption: k('demos.parse.c5'), wait: 3400 },
          {
            click: '.seg button[data-v="json"]',
            caption: k('demos.parse.c6'),
            wait: 3600,
          },
        ],
        loopDelay: 3200,
        startDelay: 1400,
      },
    },
    ingest: {
      meta: { accent: 'red', eyebrow: k('demos.ingest.eyebrow'), title: k('demos.ingest.title') },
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
          pause(k('demos.ingest.c1'), 3600),
          { input: ['.rng-ov', 0], caption: k('demos.ingest.c2'), wait: 3400 },
          { input: ['.rng-ov', 15], caption: k('demos.ingest.c3'), wait: 3600 },
          { click: '.seg button[data-m="sentence"]', caption: k('demos.ingest.c4'), wait: 3400 },
          { click: '.seg button[data-m="section"]', caption: k('demos.ingest.c5'), wait: 3400 },
          { input: ['.rng-size', 80], caption: k('demos.ingest.c6'), wait: 3600 },
        ],
        loopDelay: 3200,
        startDelay: 1400,
      },
    },
    indexing: {
      meta: { accent: 'yellow', eyebrow: k('demos.indexing.eyebrow'), title: k('demos.indexing.title') },
      component: () => import('./components/demos/DemoIndexing.vue'),
      autoplay: {
        steps: [
          { run: (r) => clickUnless(r, '.ix-ex .chip:nth-of-type(1)'), wait: 300 },
          {
            hover: '.ix-wp .ix-tok[data-hk="tok"]:has(.ix-hh)',
            caption: k('demos.indexing.c1'),
            wait: 3800,
          },
          {
            hover: '.ix-tbl .ix-tr[data-term="a-4521"]',
            caption: k('demos.indexing.c2'),
            wait: 3800,
          },
          {
            click: '.ix-ex .chip:nth-of-type(2)',
            caption: k('demos.indexing.c3'),
            wait: 3800,
          },
          {
            click: '.ix-ex .chip:nth-of-type(3)',
            caption: k('demos.indexing.c4'),
            wait: 4000,
          },
          {
            type: ['.ix-top .field', 'prazo para devolver o dinheiro', 14],
            caption: k('demos.indexing.c5'),
            wait: 3400,
          },
        ],
        loopDelay: 3200,
        startDelay: 1400,
      },
    },
    search: {
      meta: { accent: 'green', eyebrow: k('demos.search.eyebrow'), title: k('demos.search.title') },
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
          pause(k('demos.search.c1'), 4200),
          { hover: '.rcol.f .item.first', caption: k('demos.search.c2'), wait: 4200 },
          {
            run: (r) => {
              hoverEl($(r, '.top'))
              $(r, '.chip[data-q="quero meu dinheiro de volta"]')?.click()
            },
            caption: k('demos.search.c3'),
            wait: 4000,
          },
          {
            run: (r) => $(r, '.chip[data-q="esqueci minha senha e não consigo entrar"]')?.click(),
            caption: k('demos.search.c4'),
            wait: 4000,
          },
          { type: ['.qbox .field', 'OAuth2', 8], caption: k('demos.search.c5'), wait: 3800 },
        ],
        loopDelay: 3200,
        startDelay: 1400,
      },
    },
    rerank: {
      meta: { accent: 'blue', eyebrow: k('demos.rerank.eyebrow'), title: k('demos.rerank.title') },
      component: () => import('./components/demos/DemoRerank.vue'),
      autoplay: {
        steps: [
          { run: (r) => clickUnless(r, '.btn-run', (el) => el.dataset.state !== 'ce'), wait: 300 },
          pause(k('demos.rerank.c1'), 4200),
          { click: '.btn-run', caption: k('demos.rerank.c2'), wait: 4400 },
          pause(k('demos.rerank.c3'), 4000),
          { click: '.btn-run', caption: k('demos.rerank.c4'), wait: 3800 },
          { click: '.btn-run', caption: k('demos.rerank.c5'), wait: 4200 },
        ],
        loopDelay: 3400,
        startDelay: 1400,
      },
    },
    tests: {
      meta: { accent: 'green', eyebrow: k('demos.tests.eyebrow'), title: k('demos.tests.title') },
      component: () => import('./components/demos/DemoTests.vue'),
      autoplay: {
        steps: [
          { run: (r) => clickUnless(r, '.seg button[data-cfg="vetorial"]'), wait: 300 },
          pause(k('demos.tests.c1'), 4000),
          pause(k('demos.tests.c2'), 3800),
          {
            click: '.seg button[data-cfg="hibrida"]',
            caption: k('demos.tests.c3'),
            wait: 4400,
          },
          { click: '.seg button[data-cfg="rerank"]', caption: k('demos.tests.c4'), wait: 4200 },
          { click: '.seg button[data-cfg="vetorial"]', caption: k('demos.tests.c5'), wait: 4000 },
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
