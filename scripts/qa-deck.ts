// QA funcional genérico de um deck (qualquer layer): navegação, links internos, 3D e demos.
// Tudo é descoberto em runtime via window.__deck (slug, go(n), index, ids, scene) e pelo DOM
// (.slide[data-id], classes s-<tipo>) — não importa a definição do deck (aliases do Nuxt).
//
//   node scripts/qa-deck.ts <slug> [--base http://127.0.0.1:3210] [--out dir]
//
//   --base  servidor do Nuxt (padrão http://127.0.0.1:3210); o deck fica em <base>/<slug>#<n>
//   --out   se dado, salva screenshots (agenda, summary, drag, pulse, cada demo) nesse diretório
//
// Checagens de movimento: "sem saltos" (5 trocas de slide a cada 120 ms; depois __deck.scene.busy() tem de
// voltar a false em até 5 s de tempo de cena — ver waitIdle —, sem erros de console) e prefers-reduced-motion (contexto com reducedMotion: 'reduce'
// carrega, navega e assenta sem erros).
//
// Imprime PASS/FAIL por checagem e sai com código 1 se alguma falhar.
import { chromium } from 'playwright-core'
import type { Page } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
function opt(k: string, d: string): string {
  return (args.includes(k) ? args[args.indexOf(k) + 1] : d)!
}
const slug = args.find((a, i) => !a.startsWith('--') && !['--base', '--out'].includes(args[i - 1]!))
if (!slug) {
  console.error('uso: node scripts/qa-deck.ts <slug> [--base http://127.0.0.1:3210] [--out dir]')
  process.exit(2)
}
const BASE = opt('--base', 'http://127.0.0.1:3210').replace(/\/$/, '')
const OUT = opt('--out', '')
if (OUT) mkdirSync(OUT, { recursive: true })
const DECK = `${BASE}/${slug}`
const VW = 1600,
  VH = 900

const results: { name: string; ok: boolean }[] = []
const check = (name: string, ok: boolean, info = '') => {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`)
}
const shot = async (name: string) => {
  if (OUT) await page.screenshot({ path: join(OUT, `qa-${name}.png`) })
}

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome-stable',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage({ viewport: { width: VW, height: VH } })
const errs: string[] = []
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errs.push('console: ' + m.text())
})

const st = () =>
  page.evaluate(() => ({
    i: window.__deck!.index,
    hash: location.hash,
    page: document.querySelector('#page')?.textContent.trim(),
  }))
/** estado coerente com o slide i (0-based): index, hash #i+1, "#page" = "i+1 / N", .slide ativo */
const at = async (i: number) => {
  const s = await page.evaluate(() => ({
    i: window.__deck!.index,
    hash: location.hash,
    page: document.querySelector('#page')?.textContent.trim(),
    active: document.querySelector<HTMLElement>('.slide.active')?.dataset.id,
    ids: window.__deck!.ids,
  }))
  const ok = s.i === i && s.hash === `#${i + 1}` && s.page === `${i + 1} / ${s.ids.length}` && s.active === s.ids[i]
  return { ok, info: `index=${s.i} hash=${s.hash} page="${s.page}" ativo=${s.active}` }
}
const goSlide = async (i: number, wait = 400) => {
  await page.evaluate((n) => window.__deck!.go(n), i)
  await page.waitForTimeout(wait)
}
const tryCheck = async (name: string, fn: () => Promise<void>) => {
  try {
    await fn()
  } catch (e) {
    check(name, false, 'exceção: ' + String((e instanceof Error && e.message) || e).split('\n')[0])
  }
}

/* ------------------------------------------------------------ carga */
await page.goto(DECK + '#1')
let loaded = true
await page
  .waitForFunction((s) => window.__deck?.slug === s, slug, { timeout: 30000 })
  .catch(() => {
    loaded = false
  })
check('carrega e expõe window.__deck', loaded, loaded ? '' : `__deck ausente ou slug ≠ ${slug}`)
if (!loaded) {
  await browser.close()
  process.exit(1)
}

const info = await page.evaluate(() => ({
  ids: [...window.__deck!.ids],
  slides: [...document.querySelectorAll<HTMLElement>('.slide[data-id]')].map((el) => ({
    id: el.dataset.id,
    type: [...el.classList].find((c) => c.startsWith('s-'))?.slice(2),
  })),
}))
const N = info.ids.length
console.log(`deck ${slug}: ${N} slides — ${info.slides.map((s) => s.type).join(', ')}`)
check('DOM tem um .slide[data-id] por id, na mesma ordem', info.slides.map((s) => s.id).join() === info.ids.join())
const idxOf = (type: string) => info.slides.map((s, i) => (s.type === type ? i : -1)).filter((i) => i >= 0)

/* ------------------------------------------------------------ navegação por teclado */
await tryCheck('ArrowRight percorre todos os slides', async () => {
  let r = await at(0),
    bad = r.ok ? '' : `início: ${r.info}`
  for (let k = 1; k < N && !bad; k++) {
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(60)
    r = await at(k)
    if (!r.ok) bad = `passo ${k}: ${r.info}`
  }
  if (!bad) {
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(60)
    r = await at(N - 1)
    if (!r.ok) bad = `além do fim: ${r.info}`
  }
  check('ArrowRight percorre todos os slides', !bad, bad)
})
await tryCheck('Home', async () => {
  await page.keyboard.press('Home')
  await page.waitForTimeout(150)
  const r = await at(0)
  check('Home → slide 1', r.ok, r.ok ? '' : r.info)
})
await tryCheck('End', async () => {
  await page.keyboard.press('End')
  await page.waitForTimeout(150)
  const r = await at(N - 1)
  check(`End → slide ${N}`, r.ok, r.ok ? '' : r.info)
})
await tryCheck('ArrowLeft', async () => {
  await page.keyboard.press('ArrowLeft')
  await page.waitForTimeout(150)
  const r = await at(N - 2)
  check('ArrowLeft volta um slide', r.ok, r.ok ? '' : r.info)
})

/* ------------------------------------------------------------ hash */
await tryCheck('hash', async () => {
  const targets = [...new Set([Math.floor(N / 2), 1, N - 1, 0])]
  let bad = ''
  for (const i of targets) {
    await page.evaluate(
      (h) => {
        location.hash = h
      },
      `#${i + 1}`,
    )
    await page.waitForTimeout(250)
    const r = await at(i)
    if (!r.ok) {
      bad = `#${i + 1}: ${r.info}`
      break
    }
  }
  check('mudança de location.hash navega', !bad, bad)
  const mid = Math.floor(N / 2)
  await page.goto('about:blank')
  await page.goto(`${DECK}#${mid + 1}`)
  await page
    .waitForFunction(() => window.__deck, null, { timeout: 15000 })
    .catch(async (e) => {
      console.log(
        await page.evaluate(() => ({
          h: location.href,
          s: document.querySelectorAll('.slide').length,
          b: document.body.innerText.slice(0, 300),
        })),
      )
      throw e
    })
  await page.waitForTimeout(200)
  const r = await at(mid)
  check(`carga direta em #${mid + 1}`, r.ok, r.ok ? '' : r.info)
})

/* ------------------------------------------------------------ agenda: [data-go] */
for (const ai of idxOf('agenda')) {
  await tryCheck(`agenda ${ai + 1}`, async () => {
    await goSlide(ai, 900)
    await shot(`agenda-${ai + 1}`)
    const gos = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.slide.active [data-go]')].map((e) => e.dataset.go),
    )
    check(`agenda #${ai + 1} tem links [data-go]`, gos.length > 0, `${gos.length} links`)
    for (const [k, id] of gos.entries()) {
      await goSlide(ai, 700)
      await page.locator('.slide.active [data-go]').nth(k).click()
      await page.waitForTimeout(300)
      const want = info.ids.indexOf(id!),
        r = await at(want)
      check(
        `agenda #${ai + 1} → [data-go="${id}"]`,
        want >= 0 && r.ok,
        want < 0 ? 'id inexistente no deck' : r.ok ? `#${want + 1}` : r.info,
      )
    }
  })
}

/* ------------------------------------------------------------ summary: .flow-node */
for (const si of idxOf('summary')) {
  await tryCheck(`summary ${si + 1}`, async () => {
    await goSlide(si, 900)
    await shot(`summary-${si + 1}`)
    const n = await page.locator('.slide.active .flow-node').count()
    check(`summary #${si + 1} tem .flow-node`, n > 0, `${n} nós`)
    for (let k = 0; k < n; k++) {
      await goSlide(si, 700)
      const label = (await page.locator('.slide.active .flow-node').nth(k).innerText()).split('\n')[0]
      await page.locator('.slide.active .flow-node').nth(k).click()
      await page.waitForTimeout(300)
      const s = await st(),
        r = await at(s.i)
      // o destino (f.target) não está no DOM: confere que saiu do summary para um slide válido e coerente
      check(
        `summary #${si + 1} → nó ${k + 1} "${label}"`,
        s.i !== si && s.i >= 0 && r.ok,
        r.ok ? `#${s.i + 1} (${info.ids[s.i]})` : r.info,
      )
    }
  })
}

/* ------------------------------------------------------------ 3D: pick, cursor, drag, pulse */
const hasScene = await page.evaluate(() => !!window.__deck!.scene || !!document.querySelector('#stage canvas'))
if (hasScene) {
  await tryCheck('3D', async () => {
    const sceneOk = await page
      .waitForFunction(() => window.__deck?.scene, null, { timeout: 30000 })
      .then(
        () => true,
        () => false,
      )
    check('cena 3D pronta (__deck.scene)', sceneOk)
    if (!sceneOk) return
    // procura, slide a slide, um ponto do palco com modelo visível (grade grossa 1920×1080)
    let found: { name: string; x: number; y: number; slide?: number } | null = null
    for (let i = 0; i < N && !found; i++) {
      await goSlide(i, 200)
      // espera as animações de entrada/move assentarem (pick num ponto do meio da trajetória é instável)
      await page
        .waitForFunction(() => !window.__deck!.scene!.busy?.(), null, { timeout: 8000, polling: 100 })
        .catch(() => {})
      found = await page.evaluate(() => {
        const sc = window.__deck!.scene!
        for (let y = 60; y < 1080; y += 60)
          for (let x = 60; x < 1920; x += 60) {
            const name = sc.pick(x, y)
            // exige vizinhança também com modelo, para não cair na borda
            if (
              name &&
              sc.pick(x - 20, y) === name &&
              sc.pick(x + 20, y) === name &&
              sc.pick(x, y - 20) === name &&
              sc.pick(x, y + 20) === name
            )
              return { name, x, y }
          }
        return null
      })
      if (found) found.slide = i
    }
    check(
      'pick encontra um modelo visível',
      !!found,
      found
        ? `"${found.name}" em (${found.x}, ${found.y}) no slide #${found.slide! + 1}`
        : 'nenhum slide com modelo sob a grade',
    )
    if (!found) return
    // espiona a API da cena (o DeckPlayer chama os mesmos métodos do objeto)
    await page.evaluate(() => {
      const sc = window.__deck!.scene!
      window.__qa = { calls: [] }
      // Object.assign: cada método tem uma assinatura; o espião repassa os argumentos como vieram
      for (const k of ['dragStart', 'dragBy', 'dragEnd', 'pulse'] as const) {
        const f: (...a: never[]) => void = sc[k].bind(sc)
        Object.assign(sc, {
          [k]: (...a: never[]) => {
            window.__qa!.calls.push([k, ...a])
            return f(...a)
          },
        })
      }
    })
    const calls = () => page.evaluate(() => window.__qa!.calls.splice(0))
    const box = (await page.locator('#stage').boundingBox())!
    const scale = box.width / 1920
    const x = box.x + found.x * scale,
      y = box.y + found.y * scale
    // um elemento interativo por cima do modelo invalidaria o teste
    const topEl = await page.evaluate<string, [number, number]>(
      ([x, y]) => {
        const e = document.elementFromPoint(x, y)
        return e?.closest('button, a, input, select, textarea, label, .demo-root, .flow-node, [data-go]')
          ? e.outerHTML.slice(0, 80)
          : ''
      },
      [x, y],
    )
    if (topEl) console.log('   aviso: elemento interativo sobre o modelo:', topEl)

    await page.mouse.move(x - 300, y - 300)
    await page.mouse.move(x, y, { steps: 4 })
    await page.waitForTimeout(100)
    const cur = await page.evaluate(() => document.querySelector<HTMLElement>('#stage')!.style.cursor)
    check('cursor "grab" sobre o modelo', cur === 'grab', `cursor="${cur}"`)

    // clique antes do arrasto: depois de girar, o modelo pode não estar mais sob o ponto
    await page.mouse.click(x, y)
    await page.waitForTimeout(150)
    let c = await calls()
    check(
      'clique no modelo dispara pulse',
      c.some((k) => k[0] === 'pulse' && k[1] === found.name),
      `chamadas: ${c.map((k) => k.slice(0, 2).join(':')).join(',') || '-'}`,
    )
    await shot('pulse')
    await page.waitForTimeout(1200) // pulso termina
    await calls()

    await page.mouse.down()
    const curDown = await page.evaluate(() => document.querySelector<HTMLElement>('#stage')!.style.cursor)
    await page.mouse.move(x + 200, y + 40, { steps: 8 })
    await page.mouse.up()
    await page.waitForTimeout(100)
    c = await calls()
    const by = c.filter((k) => k[0] === 'dragBy')
    const dragOk =
      c[0]?.[0] === 'dragStart' &&
      c[0][1] === found.name &&
      by.length > 0 &&
      c.some((k) => k[0] === 'dragEnd') &&
      !c.some((k) => k[0] === 'pulse')
    check(
      'arrasto gira o modelo (dragStart/dragBy/dragEnd, sem pulse)',
      dragOk && curDown === 'grabbing',
      `cursor no down="${curDown}", chamadas: ${c.map((k) => k[0]).join(',') || '-'}`,
    )
    await shot('drag')

    await page.mouse.move(5, 5)
  })
} else console.log('(deck sem cena 3D: checagens 3D puladas)')

/* ------------------------------------------------------------ demos */
for (const di of idxOf('demo')) {
  await tryCheck(`demo ${di + 1}`, async () => {
    await goSlide(di, 600)
    // a demo é um componente assíncrono: espera até 10 s por conteúdo (ou pelo fallback)
    await page
      .waitForFunction(
        () => {
          const s = document.querySelector('.slide.active')
          return (
            s?.querySelector('.demo-fallback') ||
            (s?.querySelector('.demo-root')?.querySelectorAll('*').length ?? 0) > 3
          )
        },
        null,
        { timeout: 10000 },
      )
      .catch(() => {})
    const d = await page.evaluate(() => {
      const s = document.querySelector('.slide.active'),
        root = s?.querySelector<HTMLElement>('.demo-root')
      return {
        root: !!root,
        fallback: !!s?.querySelector('.demo-fallback'),
        els: root ? root.querySelectorAll('*').length : 0,
        text: root ? root.innerText.trim().length : 0,
        title: s?.querySelector('.title')?.textContent.trim(),
      }
    })
    const ok = d.root && !d.fallback && d.els > 3
    check(
      `demo #${di + 1} (${info.ids[di]}) monta`,
      ok,
      `${d.fallback ? 'FALLBACK ' : ''}${d.els} elementos, ${d.text} chars de texto${d.title ? `, "${d.title.slice(0, 40)}"` : ''}`,
    )
    await shot(`demo-${di + 1}`)
  })
}

/* ------------------------------------------------------------ movimento: navegação rápida sem travar */
/**
 * Espera __deck.scene.busy() falso por até `limit` s de TEMPO DE CENA: soma de min(dt, 50 ms) por frame, o mesmo
 * relógio do SceneModels. Em GPU real é igual ao tempo de parede; no Chrome headless com swiftshader numa máquina
 * carregada (poucos fps) o prazo de parede se estica na mesma proporção, sem falso FAIL.
 * → { ok, scene: s de cena, wall: s de parede, fps }
 */
interface IdleResult {
  ok: boolean
  scene: number
  wall: number
  fps: number
}
const waitIdle = (pg: Page, limit: number) =>
  pg.evaluate(
    (limit) =>
      new Promise<IdleResult>((r) => {
        const w0 = performance.now()
        let last = w0,
          at = 0,
          n = 0
        const f = () => {
          const now = performance.now()
          at += Math.min(0.05, (now - last) / 1000)
          last = now
          n++
          const res = (ok: boolean) =>
            r({ ok, scene: at, wall: (now - w0) / 1000, fps: n / Math.max(1e-3, (now - w0) / 1000) })
          if (!window.__deck?.scene?.busy?.()) return res(true)
          if (at > limit) return res(false)
          requestAnimationFrame(f)
        }
        requestAnimationFrame(f)
      }),
    limit,
  )
const idle = (pg: Page, s: number) => waitIdle(pg, s).then((x) => x.ok)
const fmtIdle = (x: IdleResult) =>
  `${x.ok ? 'assentou' : 'busy() ainda true'} após ${x.scene.toFixed(1)} s de cena (${x.wall.toFixed(1)} s de parede, ${x.fps.toFixed(0)} fps)`
/** 5 trocas a cada 120 ms (ida e volta entre slides vizinhos, partindo do meio), depois espera a cena assentar */
async function rapidNav(pg: Page, label: string) {
  const mid = Math.max(1, Math.floor(N / 2)),
    seqN = [mid + 1, mid, mid + 1, mid + 2, mid + 1].map((i) => Math.min(N - 1, i))
  await pg.evaluate((n) => window.__deck!.go(n), mid)
  await idle(pg, 10)
  const before = errs.length
  for (const i of seqN) {
    await pg.evaluate((n) => window.__deck!.go(n), i)
    await pg.waitForTimeout(120)
  }
  const w = await waitIdle(pg, 5),
    ok = w.ok
  const r = await (async () => {
    const s = await pg.evaluate(() => ({ i: window.__deck!.index, hash: location.hash }))
    return s.i === seqN.at(-1) && s.hash === `#${seqN.at(-1)! + 1}`
  })()
  const newErrs = errs.slice(before).filter((e) => !/favicon\.ico/.test(e))
  check(
    `${label}: 5 trocas em 120 ms → cena assenta em até 5 s, sem erros`,
    ok && r && !newErrs.length,
    `${fmtIdle(w)}${r ? '' : ', slide final errado'}${newErrs.length ? `, ${newErrs.length} erros: ${newErrs.slice(0, 3).join(' | ').slice(0, 300)}` : ''}`,
  )
}
if (hasScene && N > 2) await tryCheck('sem saltos', () => rapidNav(page, 'sem saltos'))

/* ------------------------------------------------------------ prefers-reduced-motion */
await tryCheck('reduced-motion', async () => {
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, reducedMotion: 'reduce' })
  const pg = await ctx.newPage(),
    rerrs: string[] = []
  pg.on('pageerror', (e) => rerrs.push('pageerror: ' + e.message))
  pg.on('console', (m) => {
    if (m.type() === 'error') rerrs.push('console: ' + m.text())
  })
  await pg.goto(DECK + '#1')
  const ok = await pg
    .waitForFunction((s) => window.__deck?.slug === s && matchMedia('(prefers-reduced-motion: reduce)').matches, slug, {
      timeout: 30000,
    })
    .then(
      () => true,
      () => false,
    )
  let sceneOk = true,
    settled = true,
    navOk = ok,
    settledInfo = ''
  if (ok && hasScene)
    sceneOk = await pg
      .waitForFunction(() => window.__deck!.scene, null, { timeout: 30000 })
      .then(
        () => true,
        () => false,
      )
  if (ok) {
    for (const i of [...new Set([1, Math.floor(N / 2), N - 1, Math.floor(N / 2) - 1, 0])].filter(
      (i) => i >= 0 && i < N,
    )) {
      await pg.evaluate((n) => window.__deck!.go(n), i)
      await pg.waitForTimeout(150)
      if (await pg.evaluate((n) => window.__deck!.index !== n || location.hash !== `#${n + 1}`, i)) navOk = false
    }
    if (hasScene && sceneOk) {
      const w = await waitIdle(pg, 5)
      settled = w.ok
      settledInfo = fmtIdle(w)
    }
  }
  const bad = rerrs.filter((e) => !/favicon\.ico/.test(e))
  check(
    'prefers-reduced-motion: carrega, navega e assenta sem erros',
    ok && sceneOk && navOk && settled && !bad.length,
    [
      !ok && 'não carregou (ou matchMedia não reflete reduce)',
      !sceneOk && 'cena 3D não ficou pronta',
      !navOk && 'navegação incoerente',
      !settled && 'cena não assentou',
      settledInfo,
      bad.length && `${bad.length} erros: ${bad.slice(0, 3).join(' | ').slice(0, 300)}`,
    ]
      .filter(Boolean)
      .join(', '),
  )
  await ctx.close()
})

/* ------------------------------------------------------------ erros */
const relevant = errs.filter((e) => !/favicon\.ico/.test(e))
check(
  'sem erros de console / pageerror',
  relevant.length === 0,
  relevant.length ? `${relevant.length}: ${relevant.slice(0, 5).join(' | ').slice(0, 400)}` : '',
)

await browser.close()
const fails = results.filter((r) => !r.ok)
console.log(
  `\n${results.length - fails.length}/${results.length} PASS${fails.length ? ' — falhas: ' + fails.map((f) => f.name).join('; ') : ''}`,
)
process.exit(fails.length ? 1 : 0)
