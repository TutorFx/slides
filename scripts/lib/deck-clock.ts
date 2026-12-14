// Relógio determinístico para capturas headless do deck (usado por filmstrip.ts e visual-diff.ts).
//
// - Relógio falso do Playwright parado: setTimeout/rAF/performance.now só andam via runFor(), então nada depende
//   da velocidade real da máquina.
// - Linha do tempo das animações CSS/WAAPI parada (CDP Animation.setPlaybackRate 0): a cada passo de 16 ms cada
//   animação é presa em currentTime = tempo falso decorrido desde que ela apareceu.
// - Modo "clip" (?freeze=1): o 3D não usa o relógio; a cada passo window.__clipF recebe os frames (60 fps)
//   decorridos desde markGo(), e window.__t3d fica fixo. Resultado idêntico entre execuções, independente de
//   quanto tempo os modelos levaram para carregar.
// - Modo "det" (?det=1): o 3D roda de verdade sob o relógio falso (mistura de interrupções, flutuação voltando).
//   Os passos são determinísticos, mas a fase da flutuação depende de quantos frames passaram durante o boot.
import { chromium } from 'playwright-core'
import type { Browser, CDPSession, Page } from 'playwright-core'

export const CHROME = process.env.CHROME || '/usr/bin/google-chrome-stable'
export const CHROME_ARGS = [
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
  '--hide-scrollbars',
  '--force-color-profile=srgb',
]
export const STEP_MS = 16
export const msOfFrame = (f: number): number => Math.round((f * 1000) / 60)

export const launch = (): Promise<Browser> => chromium.launch({ executablePath: CHROME, args: CHROME_ARGS })

/** Página de captura: erros coletados, flag de HMR e a sessão CDP que congela as animações. */
export interface ClockPage extends Page {
  errors: string[]
  /** houve HMR/reload do dev server depois do boot (a captura deve ser repetida) */
  hmr: boolean
  /** bootDeck terminou (um 'load' depois disso é reload) */
  booted: boolean
  cdp: CDPSession
  freezeAnims: () => Promise<void>
}

/** contexto 1920×1080 + página com relógio falso parado e animações CSS congeladas; page.errors coleta erros */
export async function newClockPage(
  browser: Browser,
  { reduce = false, viewport = { width: 1920, height: 1080 } } = {},
): Promise<ClockPage> {
  const ctx = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    reducedMotion: reduce ? 'reduce' : 'no-preference',
  })
  const page = Object.assign(await ctx.newPage(), { errors: [] as string[], hmr: false, booted: false })
  page.on('pageerror', (e) => page.errors.push(String(e.message || e)))
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) page.errors.push(m.text())
  })
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) page.errors.push(`${r.status()} ${r.url()}`)
  })
  // dev server: uma atualização HMR (ou reload) no meio da captura invalida o resultado — quem chama pode repetir
  page.on('console', (m) => {
    if (/\[vite\] (hot updated|page reload|server connection lost)|\[hmr\]/i.test(m.text())) page.hmr = true
  })
  page.on('load', () => {
    if (page.booted) page.hmr = true
  })
  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(1000)
  const cdp = await ctx.newCDPSession(page)
  const freezeAnims = async () => {
    await cdp.send('Animation.enable')
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 })
  }
  const clockPage: ClockPage = Object.assign(page, { cdp, freezeAnims })
  await clockPage.freezeAnims()
  clockPage.on('load', () => clockPage.freezeAnims().catch(() => {}))
  return clockPage
}

/**
 * Um passo: prende cada animação CSS/WAAPI no tempo decorrido desde que nasceu. No modo clip, já deixa
 * __clipF com o valor do PRÓXIMO instante (now + next ms), porque o rAF que desenha o 3D roda dentro do runFor.
 * (Por isso os passos são sempre de 16 ms inteiros: cada runFor(16) contém exatamente um rAF, qualquer que seja a
 * fase do relógio; um passo parcial poderia não conter nenhum e a tela ficaria com o __clipF do passo anterior.)
 */
const pin = (page: Page, next = 0, clipF?: number) =>
  page.evaluate<void, [number, number | undefined]>(
    ([next, clipF]) => {
      const born = (window.__born ||= new WeakMap()),
        T = performance.now()
      for (const a of document.getAnimations()) {
        if (!born.has(a)) born.set(a, T)
        try {
          a.pause()
          a.currentTime = T - born.get(a)!
        } catch {}
      }
      if (window.__goT !== undefined) window.__clipF = clipF ?? ((T + next - window.__goT) * 60) / 1000
    },
    [next, clipF],
  )

/**
 * Avança o relógio falso em round(ms / 16) passos de 16 ms, prendendo as animações a cada passo.
 * Retorna os ms avançados de fato. clipF (modo clip): valor exato de __clipF no último frame desenhado.
 */
export async function advance(page: Page, ms: number, { clipF }: { clipF?: number } = {}): Promise<number> {
  const steps = Math.max(0, Math.round(ms / STEP_MS))
  for (let i = 0; i < steps; i++) {
    await pin(page, STEP_MS, i === steps - 1 ? clipF : undefined)
    await page.clock.runFor(STEP_MS)
  }
  await pin(page, 0, steps ? clipF : undefined)
  return steps * STEP_MS
}

/** espera dois frames de verdade do compositor (o canvas WebGL desenhado no último rAF falso chega à tela) */
export const flush = (page: Page): Promise<void> => page.waitForTimeout(30)

/**
 * Abre a URL do deck e avança o relógio até window.__deck existir, fontes carregadas e (se houver cena) os
 * modelos prontos; depois assenta `settleMs` e exige __deck.scene.busy() falso (mais 500 ms por vez, até 10 s).
 * fast: assenta com page.clock.fastForward em saltos de 250 ms (bem mais rápido; use só com ?freeze=1, em que o
 * 3D não depende do relógio). Retorna { hasScene, extra } (extra = ms além de settleMs que foram necessários).
 */
export async function bootDeck(
  page: ClockPage,
  url: string,
  { settleMs = 2500, timeout = 60000, fast = false } = {},
): Promise<{ hasScene: boolean; extra: number }> {
  await page.goto(url)
  const t0 = Date.now()
  for (let steps = 0; ; steps++) {
    const s = await page.evaluate(() => ({
      deck: !!window.__deck,
      fonts: document.fonts.status === 'loaded',
      scene: !!document.querySelector('#stage canvas'),
      ready: !!(window.__s3dReady && window.__deck?.scene),
      // demos são componentes assíncronos (import em tempo real): todas montadas antes de assentar
      demos: [...document.querySelectorAll('.slide.s-demo .demo-root')].every((r) => r.firstElementChild),
    }))
    // sem canvas depois de ~5 s de relógio falso com o deck pronto: deck sem cena 3D
    if (s.deck && s.fonts && s.demos && (s.ready || (!s.scene && steps > 300))) break
    if (Date.now() - t0 > timeout)
      throw new Error(`deck não ficou pronto em ${timeout / 1000}s: ${url} ${JSON.stringify(s)}`)
    await page.clock.runFor(STEP_MS)
    await page.waitForTimeout(20)
  }
  // fastForward comprime cadeias de timers (um elo por salto): se o slide aberto é uma demo, que se anima com
  // timers, assenta passo a passo mesmo no modo rápido
  if (fast && (await page.evaluate(() => !!document.querySelector('.slide.active.s-demo')))) fast = false
  if (fast) {
    // só para ?freeze=1: o 3D não precisa de frames; saltos de 250 ms (timers disparam, poucos renders)
    for (let left = settleMs; left > 0; left -= 250) {
      await page.clock.fastForward(Math.min(250, left))
      await pin(page)
    }
  } else await advance(page, settleMs)
  page.booted = true
  let extra = 0
  const hasScene = await page.evaluate(() => !!window.__deck!.scene)
  while (hasScene && (await page.evaluate(() => window.__deck!.scene!.busy?.())) && extra < 10000) {
    await advance(page, 500)
    extra += 500
  }
  return { hasScene, extra }
}

/** marca o instante da navegação (modo clip: __clipF = 0 antes do go, para os clips nascerem no frame 0) */
export const markGo = (page: Page): Promise<void> =>
  page.evaluate(() => {
    window.__goT = performance.now()
    window.__clipF = 0
  })
export const go = (page: Page, slide: number): Promise<void> => page.evaluate((i) => window.__deck!.go(i), slide - 1)
