// Tira de quadros (contact sheet) de uma transição entre slides, com relógio determinístico.
//
//   node scripts/filmstrip.ts <slug> <deSlide> <paraSlide> [opções]
//   node scripts/filmstrip.ts <slug> --seq "1>5,5>4" [--at 120] [opções]
//
//   --ms 1100        quanto filmar depois do (último) clique, em ms
//   --step 32        intervalo entre quadros, em ms (múltiplo de 16; 32 ≈ 2 frames a 60 fps)
//   --crop x,y,w,h   recorte do palco 1920×1080 (padrão: tudo)
//   --cols 8         colunas da folha;  --w 320  largura de cada quadro na folha
//   --reduce         contexto com prefers-reduced-motion: reduce (clips "reduced" do core)
//   --freeze         ?freeze=1 + window.__clipF: o 3D vira função só dos frames desde o clique (bit a bit igual
//                    entre execuções; flutuação parada). Só com uma navegação (não combina com --seq de vários passos)
//   --seq "a>b,c>d"  navegações em sequência: abre em #a, vai para b; depois de --at ms vai para d (se c ≠ b, passa
//                    por c no mesmo instante), e assim por diante. Serve para testar interrupções (ir e voltar rápido)
//   --at 120         ms entre os cliques da sequência (um número, ou uma lista "120,300" por passo)
//   --base url       servidor (padrão http://127.0.0.1:3210); o deck fica em <base>/<slug>
//   --out dir        pasta da saída (padrão filmstrip-out/); grava <slug>-<de>-<para>[...].png
//
// Cada quadro leva o rótulo "<frame>f" (frames de 60 fps desde o 1º clique, com uma casa decimal se --step 16;
// ">n" marca o quadro de um clique — o 3D desse quadro ainda é o do frame anterior ao clique).
// O 1º quadro, "pre", é o slide de origem assentado.
//
// Relógio: o relógio falso do Playwright fica parado e só anda em passos de 16 ms (rAF, timers e performance.now);
// as animações CSS ficam presas no tempo decorrido desde que nasceram (ver scripts/lib/deck-clock.ts). Sem
// --freeze, o 3D roda de verdade (?det=1): os passos são determinísticos, mas a fase da flutuação depende de
// quantos frames o boot levou — use visual-diff.ts clips para comparações pixel a pixel.
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { advance, bootDeck, flush, go, launch, markGo, newClockPage } from './lib/deck-clock.ts'

const args = process.argv.slice(2)
const VAL = new Set(['--ms', '--step', '--crop', '--cols', '--w', '--seq', '--at', '--base', '--out'])
function opt(k: string): string | undefined
function opt(k: string, d: string): string
function opt(k: string, d?: string): string | undefined {
  return args.includes(k) ? args[args.indexOf(k) + 1] : d
}
const pos = args.filter((a, i) => !a.startsWith('--') && !VAL.has(args[i - 1]!))
const [slug, from, to] = pos
const usage =
  'uso: node scripts/filmstrip.ts <slug> <deSlide> <paraSlide> [--ms 1100] [--step 32] [--crop x,y,w,h] [--reduce] [--freeze] [--seq "1>5,5>4" --at 120] [--base url] [--out dir] [--cols 8]'
if (!slug) {
  console.error(usage)
  process.exit(2)
}

const seq: number[][] = opt('--seq', '')
  ? opt('--seq')!
      .split(',')
      .map((p) => p.split('>').map(Number))
  : [[+from!, +to!]]
if (seq.some((p) => p.length !== 2 || p.some((n) => !Number.isInteger(n) || n < 1))) {
  console.error('slides inválidos\n' + usage)
  process.exit(2)
}
const atList = String(opt('--at', '120')).split(',').map(Number)
const atOf = (i: number): number => atList[Math.min(i, atList.length - 1)]!
const MS = +opt('--ms', '1100'),
  STEP = +opt('--step', '32'),
  COLS = opt('--cols', '8'),
  TW = +opt('--w', '320')
const REDUCE = args.includes('--reduce'),
  FREEZE = args.includes('--freeze')
if (FREEZE && seq.length > 1) {
  console.error('--freeze só vale para uma navegação (os clips de passos diferentes leriam o mesmo __clipF)')
  process.exit(2)
}
const BASE = opt('--base', 'http://127.0.0.1:3210').replace(/\/$/, '')
// x,y,w,h: o uso pede os 4 números (um --crop incompleto já falhava no screenshot)
const crop = opt('--crop', '0,0,1920,1080').split(',').map(Number) as [x: number, y: number, w: number, h: number]
const OUT = opt('--out', 'filmstrip-out')
const name = `${slug}-${seq.map(([a, b], i) => (i ? b : `${a}-${b}`)).join('-')}${REDUCE ? '-reduce' : ''}${FREEZE ? '-freeze' : ''}`
const tmp = join(OUT, `_${name}`)
rmSync(tmp, { recursive: true, force: true })
mkdirSync(tmp, { recursive: true })

// instantes (ms desde o 1º clique) de cada navegação: [ms, slideAlvo, passarPor?]
const navs: { ms: number; to: number; via: number | null }[] = [],
  t0 = Date.now()
let at = 0
seq.forEach(([a, b], i) => {
  if (i) at += atOf(i - 1)
  const prevTo = i ? seq[i - 1]![1] : a
  navs.push({ ms: at, to: b!, via: a !== prevTo ? a! : null })
})
const END = at + MS

const browser = await launch()
const page = await newClockPage(browser, { reduce: REDUCE })
const url = `${BASE}/${slug}?${FREEZE ? 'freeze=1' : 'det=1'}#${seq[0]![0]}`
const { extra } = await bootDeck(page, url, { fast: FREEZE })
if (extra) console.log(`aviso: cena ainda ocupada após assentar (+${extra} ms)`)

const shots: string[] = []
async function snap(label: string) {
  await flush(page)
  const f = join(tmp, `${String(shots.length).padStart(4, '0')}.png`)
  await page.screenshot({ path: f, clip: { x: crop[0], y: crop[1], width: crop[2], height: crop[3] }, timeout: 120000 })
  execFileSync('magick', [
    f,
    '-gravity',
    'NorthWest',
    '-pointsize',
    String(Math.max(18, Math.round((15 * crop[2]) / Math.min(crop[2], TW)))),
    '-fill',
    '#fff',
    '-undercolor',
    '#c5221fcc',
    '-annotate',
    '+8+6',
    ` ${label} `,
    f,
  ])
  shots.push(f)
}
await snap('pre')

// linha do tempo: cliques nos instantes de navs, quadros a cada STEP ms. O relógio anda em passos inteiros de 16 ms
// (um rAF por passo), então STEP e os instantes dos cliques são arredondados para múltiplos de 16 ms.
const q16 = (ms: number): number => Math.round(ms / 16) * 16
const step = Math.max(16, q16(STEP))
for (const n of navs) n.ms = q16(n.ms)
let t = 0,
  ni = 0
for (let ms = 0; ms <= q16(END); ms += step) {
  const marks: number[] = []
  while (ni < navs.length && navs[ni]!.ms <= ms) {
    const n = navs[ni++]!
    t += await advance(page, n.ms - t)
    if (FREEZE) await markGo(page)
    if (n.via) await go(page, n.via)
    await go(page, n.to)
    marks.push(n.to)
  }
  // o 1º quadro depois do clique é o primeiro frame desenhado (16 ms, "1f"); com --step 16 não repete esse quadro
  if (Math.max(ms, 16) <= t && !marks.length) continue
  t += await advance(page, Math.max(ms, 16) - t)
  const fr = t / (1000 / 60)
  await snap(`${step < 32 ? fr.toFixed(1) : Math.round(fr)}f${marks.map((m) => ' >' + m).join('')}`)
}

const busy = await page.evaluate(() => !!window.__deck!.scene?.busy?.())
const w = Math.min(crop[2], TW),
  h = Math.round((w * crop[3]) / crop[2])
const file = join(OUT, `${name}.png`)
execFileSync('magick', [
  'montage',
  ...shots,
  '-tile',
  `${COLS}x`,
  '-geometry',
  `${w}x${h}+2+2`,
  '-background',
  '#888',
  file,
])
rmSync(tmp, { recursive: true, force: true })
if (page.hmr) console.log('AVISO: o dev server fez HMR/reload durante a filmagem (arquivos mudaram) — rode de novo')
if (page.errors.length) console.log('erros na página:\n  ' + page.errors.slice(0, 8).join('\n  '))
console.log(
  `gravado ${file} — ${shots.length} quadros (${navs.length} clique${navs.length > 1 ? 's' : ''}, ${END} ms filmados${busy ? ', cena ainda ocupada no fim' : ''}) em ${((Date.now() - t0) / 1000).toFixed(1)} s`,
)
await browser.close()
