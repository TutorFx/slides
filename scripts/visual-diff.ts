// Comparação visual pixel a pixel entre duas versões do deck: referência (REF) × nova (NEW).
// Uso típico: baseline estática (npm run generate copiado e servido em :8766) × dev atual (:3210).
//
//   node scripts/visual-diff.ts <modo> [filtro] [--deck <slug>] [--out dir]
//
//   --deck <slug>  deck novo (padrão rag-pipeline): monta NEW_DECK/NEW_HARNESS para
//                  http://127.0.0.1:3210/<slug>… (NEW_BASE troca o servidor). As variáveis de ambiente
//                  abaixo, se definidas, têm precedência.
//
// URLs são templates ({q} query, {n} slide, {id} demo, {act} ações):
//   REF_DECK / NEW_DECK         ex.: http://127.0.0.1:3210/rag-pipeline?{q}#{n}
//   REF_HARNESS / NEW_HARNESS   ex.: http://127.0.0.1:3210/dev/demo?deck=rag-pipeline&d={id}&act={act}{q}
// O REF padrão é a baseline estática da rag-pipeline em :8766; para outro deck defina REF_DECK/REF_HARNESS.
//
// O nº de slides é lido em runtime (window.__deck no deck novo). Os casos de demos (demos/demofx) e os
// casos de fx3d com modelos nomeados são da rag-pipeline e só rodam com --deck rag-pipeline; para outros
// decks, fx3d compara cada slide com o tempo 3D congelado em t=0 e t=2.2 s, e demos/demofx são pulados.
//
// modos
//   slides       estado final de cada slide (3D congelado: ?freeze=1)
//   fx3d         efeitos 3D com o tempo congelado: flutuação (t), pulso, hover, giro por arrasto
//   transitions  tira de quadros da entrada de cada slide (relógio falso + animações CSS no mesmo instante)
//   demos        estados finais das demos no harness (sem movimento)
//   demofx       tira de quadros das animações das demos após cada ação (relógio falso)
//   clips        poses-chave dos clips 3D (entrada/saída/move) em cada transição, em frames fixos (ver abaixo)
//   all          tudo acima
//
// clips: para cada transição (pares consecutivos A→A+1 e, na rag-pipeline, voltas e saltos — summary→tests-demo,
//   parse→div1, parse-demo→parse, agenda→div2, summary→search, summary→parse), abre o deck em #A com ?freeze=1,
//   assenta, navega para B e captura os frames CLIP_FRAMES (padrão 0,8,16,24,36,60 @60fps) depois do clique.
//   Mecanismo: relógio falso do Playwright parado + animações CSS presas no tempo decorrido + window.__clipF =
//   frames desde o clique (o 3D não depende do relógio real nem de quanto o boot demorou). Diferenças em relação à
//   reprodução real: com ?freeze=1 a flutuação fica parada em t=0 e não some durante os clips. Para ver a reprodução
//   real (misturas de interrupção, flutuação voltando), use scripts/filmstrip.ts.
//   --pairs "3>4,18>11"  substitui a lista de transições; CLIP_FRAMES=0,4,8 (env) troca os frames.
//   O filtro (2º argumento) é uma regex sobre o nome do caso, ex. "^17-18" ou "18-11".
//   Determinismo: NEW × NEW (REF_DECK=http://127.0.0.1:3210/rag-pipeline?{q}#{n}) dá 0.00% em todos os quadros.
//
// Rebaseline (clips e transitions): a baseline de :8766 é anterior aos clips 3D, então REF × NEW nesses modos mostra
// as animações novas inteiras como diferença. Para fixar uma referência nova quando as animações estabilizarem:
//   npm run generate
//   rm -rf ../baseline-clips && cp -r .output/public ../baseline-clips
//   npx serve -l 8767 ../baseline-clips          # ou: python3 -m http.server 8767 -d ../baseline-clips
//   REF_DECK='http://127.0.0.1:8767/rag-pipeline/?{q}#{n}' \
//   REF_HARNESS='http://127.0.0.1:8767/dev/demo/?deck=rag-pipeline&d={id}&act={act}{q}' \
//     node scripts/visual-diff.ts clips
// (o build estático serve /rag-pipeline/ — com barra — e preserva ?query e #n.)
//
// Saída: <out>/<modo>/<caso>.{ref,new,diff}.png + sheet-*.png, e uma tabela com a % de pixels diferentes.
import { chromium } from 'playwright-core'
import type { CDPSession, Page } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { advance, bootDeck, flush, go, markGo, msOfFrame, newClockPage } from './lib/deck-clock.ts'
import type { ClockPage } from './lib/deck-clock.ts'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const mode = args[0] || 'slides'
const filter = args[1] && !args[1].startsWith('--') ? args[1] : ''
const OUT = args.includes('--out') ? args[args.indexOf('--out') + 1]! : 'compare-out'
const SLUG = args.includes('--deck') ? args[args.indexOf('--deck') + 1]! : 'rag-pipeline'
const IS_RAG = SLUG === 'rag-pipeline' // casos específicos (demos, modelos nomeados) só valem para este deck
const env = (k: string, d: string): string => process.env[k] || d
const NEW_BASE = env('NEW_BASE', 'http://127.0.0.1:3210').replace(/\/$/, '')
const T = {
  ref: {
    deck: env('REF_DECK', 'http://127.0.0.1:8766/?{q}#{n}'),
    harness: env('REF_HARNESS', 'http://127.0.0.1:8766/dev/demo?d={id}&act={act}{q}'),
  },
  new: {
    deck: env('NEW_DECK', `${NEW_BASE}/${SLUG}?{q}#{n}`),
    harness: env('NEW_HARNESS', `${NEW_BASE}/dev/demo?deck=${SLUG}&d={id}&act={act}{q}`),
  },
}
type Base = 'ref' | 'new'
const REF = 'ref',
  NEW = 'new'
const fill = (t: string, v: Record<string, string | number>) =>
  t.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''))
const FUZZ = process.env.FUZZ || '4%'
const PIX = 1920 * 1080

/* ------------------------------------------------------------------ casos */
let SLIDES: number[] = [] // 1..N, descoberto em runtime (countSlides)
const DEMO_CASES: [id: string, act: string][] = [
  ['parse', ''],
  ['parse', 'click:.seg button[data-v="json"]'],
  ['parse', 'click:.seg button[data-v="md"]'],
  ['parse', 'hover:.blk[data-k]:nth-child(3)'],
  ['ingest', ''],
  ['ingest', 'click:.seg button[data-m=sentence]'],
  ['ingest', 'click:.seg button[data-m=section]'],
  ['ingest', 'input:.rng-ov=10'],
  ['ingest', 'input:.rng-size=30;input:.rng-ov=15'],
  ['indexing', ''],
  ['indexing', 'click:.ix-ex button:nth-child(2)'],
  ['indexing', 'click:.ix-ex button:nth-child(3)'],
  ['indexing', 'hover:.ix-tr[data-term]'],
  ['search', ''],
  ['search', 'click:.chip:nth-child(1)'],
  ['search', 'click:.chip:nth-child(3)'],
  ['search', 'click:.chip:nth-child(5)'],
  ['search', 'input:.field=OAuth2'],
  ['search', 'hover:.rcol.f .item:nth-child(2)'],
  ['rerank', ''],
  ['rerank', 'click:.btn-run'],
  ['rerank', 'click:.btn-run;click:.btn-run'],
  ['tests', ''],
  ['tests', 'click:[data-cfg=hibrida]'],
  ['tests', 'click:[data-cfg=rerank]'],
]
const FX_CASES: [id: string, act: string, times: number[]][] = [
  // [demo, ação disparada depois do enter, tempos ms]
  ['parse', '', [0, 300, 700, 1200, 2000, 3500]],
  ['parse', 'click:.seg button[data-v="json"]', [0, 120, 300, 600]],
  ['ingest', '', [0, 200, 500, 900, 1600]],
  ['ingest', 'click:.seg button[data-m=section]', [0, 150, 350, 700]],
  ['indexing', '', [0, 200, 500, 900, 1600]],
  ['indexing', 'click:.ix-ex button:nth-child(2)', [0, 150, 350, 700]],
  ['search', '', [0, 300, 700, 1200, 2000]],
  ['search', 'click:.chip:nth-child(3)', [0, 150, 350, 600, 1000]],
  ['rerank', '', [0, 200, 500, 900]],
  ['rerank', 'click:.btn-run', [0, 150, 300, 500, 800, 1400]],
  ['tests', '', [0, 200, 500, 900]],
  ['tests', 'click:[data-cfg=rerank]', [0, 150, 350, 700]],
]
type Fx3dCase = [name: string, slide: number, set: Record<string, Partial<ModelFx>>, t3d: number]
const FX3D_RAG: Fx3dCase[] = [
  // [nome, slide, ajustes por modelo, __t3d] — modelos da rag-pipeline
  ['01-t0', 1, {}, 0],
  ['01-t2', 1, {}, 2.2],
  ['01-t5', 1, {}, 5.1],
  ['01-pulse', 1, { cover: { pulse: 0.5 } }, 0],
  ['01-hover', 1, { cover: { hover: 1 } }, 0],
  ['01-drag', 1, { cover: { rotU: 0.9, tiltU: 0.35 } }, 0],
  ['03-t3', 3, {}, 3],
  ['10-t1', 10, {}, 1.3],
  ['18-hover', 18, { search: { hover: 1 } }, 0],
  ['18-pulse', 18, { rerank: { pulse: 0.5 } }, 0],
  ['05-corner', 5, { parse: { pulse: 0.5 } }, 0.7],
]
const fx3dCases = (): Fx3dCase[] =>
  IS_RAG
    ? FX3D_RAG
    : SLIDES.flatMap((n): Fx3dCase[] => {
        const s = String(n).padStart(2, '0')
        return [
          [`${s}-t0`, n, {}, 0],
          [`${s}-t2`, n, {}, 2.2],
        ]
      })
const TRANS_T = [0, 60, 120, 200, 320, 480, 700, 1000]
const CLIP_F = (process.env.CLIP_FRAMES || '0,8,16,24,36,60').split(',').map(Number)
// transições extras da rag-pipeline (por id): voltas e saltos via agenda/summary
const CLIP_EXTRA_RAG: [from: string, to: string][] = [
  ['summary', 'tests-demo'],
  ['parse', 'div1'],
  ['parse-demo', 'parse'],
  ['agenda', 'div2'],
  ['summary', 'search'],
  ['summary', 'parse'],
]
let IDS: string[] = [] // ids dos slides (deck novo), para nomear os casos

/* ------------------------------------------------------------------ util */
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome-stable',
  args: [
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--hide-scrollbars',
    '--force-color-profile=srgb',
  ],
})
/** página de captura: errors coleta erros; com clock, cdp/freezeAnims congelam as animações */
type DiffPage = Page & { errors: string[]; cdp?: CDPSession; freezeAnims?: () => Promise<void> }
async function newPage({ clock = false, still = false } = {}): Promise<DiffPage> {
  const ctx = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    reducedMotion: still ? 'reduce' : 'no-preference',
  })
  const page: DiffPage = Object.assign(await ctx.newPage(), { errors: [] as string[] })
  page.on('pageerror', (e) => page.errors.push(String(e.message || e)))
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) page.errors.push(m.text())
  })
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) page.errors.push(`${r.status()} ${r.url()}`)
  })
  if (clock) {
    await page.clock.install({ time: 0 })
    await page.clock.pauseAt(1000) // tempo só anda via runFor(): nada depende da velocidade real da página
    // linha do tempo de animação parada: CSS/WAAPI só avançam quando advance() define currentTime
    const cdp = await ctx.newCDPSession(page)
    const freezeAnims = async () => {
      await cdp.send('Animation.enable')
      await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 })
    }
    Object.assign(page, { cdp, freezeAnims })
    await freezeAnims()
    page.on('load', () => freezeAnims().catch(() => {}))
  }
  return page
}
const deckUrl = (base: Base, n: number, q: string) => fill(T[base].deck, { n, q })
const harnessUrl = (base: Base, id: string, act: string, q = '') =>
  fill(T[base].harness, { id, act: encodeURIComponent(act), q })

/** nº de slides lido do deck novo (window.__deck!.ids); avisa se a referência tiver outro número */
async function countSlides() {
  const n: Partial<Record<Base, number>> = {}
  for (const [base, tag] of [
    [NEW, 'new'],
    [REF, 'ref'],
  ] as const) {
    const page = await newPage({ still: true })
    await page.goto(deckUrl(base, 1, 'freeze=1'))
    n[tag] = await page
      .waitForFunction(
        () => window.__deck && (window.__deck!.ids?.length || document.querySelectorAll('.slide').length),
        null,
        { timeout: 30000 },
      )
      .then((h) => h.jsonValue())
      .catch(() => 0)
    if (tag === 'new') IDS = await page.evaluate(() => [...(window.__deck?.ids || [])]).catch(() => [])
    await page.context().close()
  }
  if (!n.new) throw new Error(`deck novo sem window.__deck: ${deckUrl(NEW, 1, '')}`)
  if (n.ref !== n.new) console.log(`aviso: ref tem ${n.ref || '?'} slides, novo tem ${n.new} — usando ${n.new}`)
  SLIDES = Array.from({ length: n.new }, (_, i) => i + 1)
  console.log(`deck ${SLUG}: ${n.new} slides`)
}

async function waitDeck(page: Page) {
  await page.waitForFunction(() => window.__deck && window.__s3dReady && document.fonts.status === 'loaded', null, {
    timeout: 30000,
  })
}
async function settle(page: Page) {
  // termina transições/animações CSS e WAAPI, espera 2 frames
  await page.evaluate(() =>
    document.getAnimations().forEach((a) => {
      try {
        a.finish()
      } catch {}
    }),
  )
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
}
function diff(dir: string, name: string): number {
  const [r, n, d] = ['ref', 'new', 'diff'].map((k) => join(dir, `${name}.${k}.png`))
  let ae = 0
  try {
    execFileSync('compare', ['-metric', 'AE', '-fuzz', FUZZ, r!, n!, d!], { stdio: 'pipe' })
  } catch (e) {
    ae = parseFloat(String(e instanceof Error && 'stderr' in e ? e.stderr : undefined)) || 0
  }
  return (ae / PIX) * 100
}
function sheet(dir: string, names: string[], file: string, cols = 3) {
  // ref | new | diff por linha
  const files = names.flatMap((n) => ['ref', 'new', 'diff'].map((k) => join(dir, `${n}.${k}.png`)))
  execFileSync('montage', [
    ...files,
    '-tile',
    `${cols}x`,
    '-geometry',
    '640x360+3+3',
    '-background',
    '#777',
    join(dir, file),
  ])
}
const results: { mode: string; name: string; pct: number; errs: string[] }[] = []
const record = (m: string, name: string, pct: number, errs: string[]) => {
  results.push({ mode: m, name, pct, errs })
  console.log(
    `${m.padEnd(12)} ${name.padEnd(46)} ${pct.toFixed(2).padStart(6)}%${errs.length ? '  ERR ' + errs.join(' | ').slice(0, 160) : ''}`,
  )
}

/* ------------------------------------------------------------------ modos */
async function runSlides() {
  const dir = join(OUT, 'slides')
  mkdirSync(dir, { recursive: true })
  const names: string[] = []
  for (const n of SLIDES) {
    if (filter && !String(n).match(new RegExp(`^(${filter})$`))) continue
    const name = String(n).padStart(2, '0'),
      errs = []
    for (const [base, tag] of [
      [REF, 'ref'],
      [NEW, 'new'],
    ] as const) {
      const page = await newPage({ still: true })
      await page.goto(deckUrl(base, n, 'freeze=1'))
      await waitDeck(page)
      await page.waitForTimeout(1500)
      await settle(page)
      await page.waitForTimeout(300)
      await page.screenshot({ path: join(dir, `${name}.${tag}.png`) })
      errs.push(...page.errors.map((e) => tag + ': ' + e))
      await page.context().close()
    }
    record('slides', name, diff(dir, name), errs)
    names.push(name)
  }
  for (let i = 0; i < names.length; i += 4)
    sheet(dir, names.slice(i, i + 4), `sheet-${String(i / 4 + 1).padStart(2, '0')}.png`)
}

async function runFx3d() {
  const dir = join(OUT, 'fx3d')
  mkdirSync(dir, { recursive: true })
  const names: string[] = []
  for (const [name, n, set, t] of fx3dCases()) {
    if (filter && !name.match(filter)) continue
    const errs = []
    for (const [base, tag] of [
      [REF, 'ref'],
      [NEW, 'new'],
    ] as const) {
      const page = await newPage({ still: true })
      await page.goto(deckUrl(base, n, 'freeze=1'))
      await waitDeck(page)
      await page.waitForTimeout(300)
      await settle(page)
      await page.evaluate<void, [Fx3dCase[2], number]>(
        ([set, t]) => {
          window.__t3d = t
          for (const [m, v] of Object.entries(set)) window.__s3d!.set(m, v)
        },
        [set, t],
      )
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      await page.screenshot({ path: join(dir, `${name}.${tag}.png`) })
      errs.push(...page.errors.map((e) => tag + ': ' + e))
      await page.context().close()
    }
    record('fx3d', name, diff(dir, name), errs)
    names.push(name)
  }
  for (let i = 0; i < names.length; i += 4)
    sheet(dir, names.slice(i, i + 4), `sheet-${String(i / 4 + 1).padStart(2, '0')}.png`)
}

async function runTransitions() {
  const dir = join(OUT, 'transitions')
  mkdirSync(dir, { recursive: true })
  for (const n of SLIDES.slice(1)) {
    if (filter && !String(n).match(new RegExp(`^(${filter})$`))) continue
    const names: string[] = [],
      errsAll: Record<Base, string[]> = { ref: [], new: [] }
    const pages = {} as Record<Base, DiffPage> // preenchido no laço abaixo (ref e new)
    for (const [base, tag] of [
      [REF, 'ref'],
      [NEW, 'new'],
    ] as const) {
      const page = await newPage({ clock: true })
      await page.goto(deckUrl(base, n - 1, 'det=1'))
      await page
        .waitForFunction(() => window.__deck && window.__s3dReady && document.fonts.status === 'loaded', null, {
          timeout: 30000,
          polling: 100,
        })
        .catch(async () => {
          await page.clock.runFor(500)
        })
      await advance(page, 2500) // parado no slide anterior
      await page.evaluate((i) => window.__deck!.go(i), n - 1)
      pages[tag] = page
    }
    let prev = 0
    for (const t of TRANS_T) {
      const name = `${String(n).padStart(2, '0')}-t${String(t).padStart(4, '0')}`
      for (const tag of ['ref', 'new'] as const) {
        await advance(pages[tag], t - prev)
        await pages[tag].screenshot({ path: join(dir, `${name}.${tag}.png`) })
      }
      prev = t
      names.push(name)
      record('transitions', name, diff(dir, name), [])
    }
    for (const tag of ['ref', 'new'] as const) {
      errsAll[tag] = pages[tag].errors
      await pages[tag].context().close()
    }
    if (errsAll.ref.length || errsAll.new.length) console.log('   errors', JSON.stringify(errsAll).slice(0, 300))
    sheet(dir, names, `sheet-${String(n).padStart(2, '0')}.png`)
  }
}

async function runDemos() {
  if (!IS_RAG) {
    console.log(`demos: casos específicos da rag-pipeline — pulado para ${SLUG}`)
    return
  }
  const dir = join(OUT, 'demos')
  mkdirSync(dir, { recursive: true })
  const byDemo: Record<string, string[]> = {}
  for (const [id, act] of DEMO_CASES) {
    if (filter && !id.match(filter)) continue
    const name = `${id}-${(act || 'initial').replace(/[^a-z0-9]+/gi, '_').slice(0, 40)}`,
      errs = []
    for (const [base, tag] of [
      [REF, 'ref'],
      [NEW, 'new'],
    ] as const) {
      const page = await newPage()
      await page.goto(harnessUrl(base, id, act))
      await page
        .waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 20000 })
        .catch(() => errs.push(tag + ': not ready'))
      await page.waitForTimeout(250)
      await settle(page)
      await page.screenshot({ path: join(dir, `${name}.${tag}.png`) })
      const ds = await page.evaluate(() => ({ e: document.body.dataset.errors, o: document.body.dataset.overflow }))
      if (ds.e) errs.push(`${tag}: ${ds.e}`)
      if (ds.o) errs.push(`${tag}: overflow ${ds.o}`)
      errs.push(...page.errors.map((e) => tag + ': ' + e))
      await page.context().close()
    }
    record('demos', name, diff(dir, name), errs)
    ;(byDemo[id] ||= []).push(name)
  }
  for (const [id, names] of Object.entries(byDemo)) sheet(dir, names, `sheet-${id}.png`)
}

async function runDemoFx() {
  if (!IS_RAG) {
    console.log(`demofx: casos específicos da rag-pipeline — pulado para ${SLUG}`)
    return
  }
  const dir = join(OUT, 'demofx')
  mkdirSync(dir, { recursive: true })
  for (const [id, act, times] of FX_CASES) {
    if (filter && !id.match(filter)) continue
    const key = `${id}-${(act || 'enter').replace(/[^a-z0-9]+/gi, '_').slice(0, 30)}`
    const pages = {} as Record<Base, DiffPage>,
      names: string[] = [] // pages: preenchido no laço abaixo
    for (const [base, tag] of [
      [REF, 'ref'],
      [NEW, 'new'],
    ] as const) {
      const page = await newPage({ clock: true })
      // sem act na URL: a ação é disparada aqui, sob o relógio falso
      await page.goto(harnessUrl(base, id, '', '&motion=1'))
      for (let i = 0; i < 100; i++) {
        // o harness espera fontes + timers: avança até ficar pronto
        if (await page.evaluate(() => document.body.dataset.ready === '1')) break
        await page.clock.runFor(16)
        await page.waitForTimeout(30)
      }
      if (act) {
        await advance(page, 2500) // termina a entrada
        const [op, sel] = [act.slice(0, act.indexOf(':')), act.slice(act.indexOf(':') + 1)]
        if (op === 'click') await page.evaluate((s) => document.querySelector<HTMLElement>(s)?.click(), sel)
      }
      pages[tag] = page
    }
    let prev = 0
    for (const t of times) {
      const name = `${key}-t${String(t).padStart(4, '0')}`
      for (const tag of ['ref', 'new'] as const) {
        await advance(pages[tag], t - prev)
        await pages[tag].screenshot({ path: join(dir, `${name}.${tag}.png`) })
      }
      prev = t
      names.push(name)
      record('demofx', name, diff(dir, name), [
        ...pages.ref.errors.map((e) => 'ref: ' + e),
        ...pages.new.errors.map((e) => 'new: ' + e),
      ])
    }
    for (const tag of ['ref', 'new'] as const) await pages[tag].context().close()
    sheet(dir, names, `sheet-${key}.png`)
  }
}

function clipPairs(): [number, number][] {
  const arg = args.includes('--pairs') ? args[args.indexOf('--pairs') + 1] : ''
  if (arg)
    return arg.split(',').map((p): [number, number] => {
      const [a, b] = p.split('>').map(Number)
      return [a!, b!]
    })
  const pairs = SLIDES.slice(1).map((n): [number, number] => [n - 1, n])
  if (IS_RAG)
    for (const [a, b] of CLIP_EXTRA_RAG) {
      const ia = IDS.indexOf(a) + 1,
        ib = IDS.indexOf(b) + 1
      if (ia && ib) pairs.push([ia, ib])
      else console.log(`clips: transição ${a}→${b} ignorada (id ausente)`)
    }
  return pairs
}

async function runClips() {
  const dir = join(OUT, 'clips')
  mkdirSync(dir, { recursive: true })
  for (const [a, b] of clipPairs()) {
    const key = `${String(a).padStart(2, '0')}-${String(b).padStart(2, '0')}`
    if (filter && !key.match(filter)) continue
    console.log(`clips ${key}: ${IDS[a - 1] || a} → ${IDS[b - 1] || b}`)
    let names: string[], errs: string[]
    for (let attempt = 1; ; attempt++) {
      const pages = {} as Record<Base, ClockPage> // preenchido pelo Promise.all abaixo (ref e new)
      try {
        await Promise.all(
          (
            [
              [REF, 'ref'],
              [NEW, 'new'],
            ] as const
          ).map(async ([base, tag]) => {
            const page = await newClockPage(browser)
            const { extra } = await bootDeck(page, deckUrl(base, a, 'freeze=1'), { fast: true })
            if (extra) console.log(`   ${tag}: cena ainda ocupada após o assentamento (+${extra} ms)`)
            await markGo(page)
            await go(page, b)
            pages[tag] = page
          }),
        )
        let elapsed = 0
        names = []
        for (const f of CLIP_F) {
          // passos inteiros de 16 ms até ~f frames (≥ 1 passo: f0 = primeiro frame desenhado depois do clique);
          // o 3D é desenhado com __clipF = f exato, as animações CSS ficam a ±8 ms disso
          const steps = Math.max(1, Math.round((msOfFrame(f) - elapsed) / 16))
          const name = `${key}-f${String(f).padStart(3, '0')}`
          for (const tag of ['ref', 'new'] as const) {
            await advance(pages[tag], steps * 16, { clipF: f })
            await flush(pages[tag])
            await pages[tag].screenshot({ path: join(dir, `${name}.${tag}.png`) })
          }
          elapsed += steps * 16
          names.push(name)
        }
      } catch (e) {
        // reload do dev server no meio do boot/captura (contexto destruído, arquivo com erro de sintaxe...)
        if (attempt >= 3) throw e
        console.log(
          `   falhou (${String((e instanceof Error && e.message) || e)
            .split('\n')[0]!
            .slice(0, 100)}) — repetindo o caso`,
        )
        for (const p of Object.values(pages))
          await p
            .context()
            .close()
            .catch(() => {})
        await new Promise((r) => setTimeout(r, 3000))
        continue
      }
      const hmr = pages.ref.hmr || pages.new.hmr
      errs = [...pages.ref.errors.map((e) => 'ref: ' + e), ...pages.new.errors.map((e) => 'new: ' + e)]
      for (const tag of ['ref', 'new'] as const) await pages[tag].context().close()
      if (!hmr) break
      if (attempt >= 3) {
        errs.push('HMR/reload durante a captura nas 3 tentativas')
        break
      }
      console.log('   HMR/reload do dev server durante a captura — repetindo o caso')
    }
    names.forEach((name, i) => record('clips', name, diff(dir, name), i ? [] : errs))
    sheet(dir, names, `sheet-${key}.png`)
  }
}

const MODES: Record<string, () => Promise<void>> = {
  slides: runSlides,
  fx3d: runFx3d,
  transitions: runTransitions,
  demos: runDemos,
  demofx: runDemoFx,
  clips: runClips,
}
const run = mode === 'all' ? Object.keys(MODES) : [mode]
if (!run.every((m) => MODES[m])) {
  console.error(`modo desconhecido: ${mode} (slides | fx3d | transitions | demos | demofx | clips | all)`)
  process.exit(2)
}
if (
  run.some((m) => ['slides', 'fx3d', 'transitions', 'clips'].includes(m)) &&
  !(IS_RAG && run.every((m) => m === 'fx3d'))
)
  await countSlides()
for (const m of run) await MODES[m]!()
await browser.close()
mkdirSync(OUT, { recursive: true })
writeFileSync(join(OUT, `results-${mode}.json`), JSON.stringify(results, null, 2))
const worst = [...results].sort((a, b) => b.pct - a.pct).slice(0, 8)
console.log('\npior:', worst.map((r) => `${r.name} ${r.pct.toFixed(2)}%`).join(', '))
