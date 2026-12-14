#!/usr/bin/env node
// Mede a fluidez real do deck com a GPU da máquina (ANGLE/OpenGL, não SwiftShader) e relógio real.
// Uso: node scripts/perf.ts [slug] [--base http://127.0.0.1:3211] [--dpr 1,2] [--runs 2] [--only nome] [--json out.json]
// Sirva um build de produção (`npm run generate` → .output/public), não o dev server (HMR/código sem minificar).
// Por cenário: intervalos entre frames (p50/p95/p99/máx), frames "engasgados" (> 1,5× o intervalo típico),
// tempo de JS do rAF por frame (soma dos callbacks), long tasks e renderer.info (draw calls, triângulos, programas).
import { chromium } from 'playwright-core'

const a = process.argv.slice(2)
function opt(k: string): string | undefined
function opt(k: string, d: string): string
function opt(k: string, d?: string): string | undefined {
  const i = a.indexOf('--' + k)
  return i >= 0 ? a[i + 1] : d
}
const slug = a[0] && !a[0].startsWith('--') ? a[0] : 'rag-pipeline'
const BASE = opt('base', 'http://127.0.0.1:3211')
const DPRS = opt('dpr', '1,2').split(',').map(Number)
const RUNS = +opt('runs', '2')
const ONLY = opt('only', '')

/** cenário parado (ms de gravação) ou percurso (steps: [slide, espera ms]) */
type Scenario = { name: string; at: number } & (
  | { ms: number; steps?: undefined }
  | { steps: [slide: number, waitMs: number][]; ms?: undefined }
)
const SCEN: Scenario[] = [
  { name: 'idle-capa', at: 1, ms: 6000 },
  { name: 'idle-demo-autoplay', at: 5, ms: 8000 },
  { name: 'idle-summary', at: 18, ms: 6000 },
  { name: 'percorrer-1-19', at: 1, steps: Array.from({ length: 18 }, (_, i): [number, number] => [i + 2, 1400]) },
  {
    name: 'nav-rapida',
    at: 3,
    steps: [
      [4, 150],
      [5, 150],
      [6, 150],
      [7, 150],
      [6, 150],
      [5, 2500],
    ],
  },
]

const pct = (xs: number[], p: number): number =>
  xs.length ? xs[Math.min(xs.length - 1, Math.floor(p * xs.length))]! : 0
const r1 = (x: number): number => Math.round(x * 10) / 10

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync=false', '--hide-scrollbars'],
})
const out: Record<string, unknown>[] = []
for (const dpr of DPRS) {
  for (const sc of SCEN.filter((s) => !ONLY || s.name.includes(ONLY))) {
    for (let run = 0; run < RUNS; run++) {
      const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: dpr })
      const page = await ctx.newPage()
      await page.addInitScript(() => {
        // instrumenta o rAF: tempo de JS por frame = soma dos callbacks do mesmo frame
        const raf = window.requestAnimationFrame.bind(window)
        const pf: PerfProbe = { js: 0, frames: [], jsPer: [], rec: false, lt: 0 }
        window.__pf = pf
        let pending = 0
        window.requestAnimationFrame = (cb) =>
          raf((ts) => {
            const t0 = performance.now()
            try {
              cb(ts)
            } finally {
              pending += performance.now() - t0
            }
          })
        const tick = (ts: number) => {
          const P = pf
          if (P.rec) {
            P.frames.push(ts)
            P.jsPer.push(pending)
          }
          pending = 0
          raf(tick)
        }
        raf(tick)
        try {
          new PerformanceObserver((l) => {
            if (pf.rec) pf.lt += l.getEntries().length
          }).observe({ type: 'longtask', buffered: false })
        } catch {}
      })
      await page.goto(`${BASE}/${slug}/?perf=1&autoplay=${sc.name.includes('autoplay') ? 1 : 0}#${sc.at}`, {
        waitUntil: 'load',
      })
      await page.waitForFunction(() => window.__s3dReady && window.__deck, null, { timeout: 30000 })
      await page.waitForFunction(() => !window.__deck!.scene?.busy?.(), null, { timeout: 15000 }).catch(() => {})
      await page.waitForTimeout(800)
      const gpu = await page.evaluate(() => {
        const g = document.querySelector<HTMLCanvasElement>('#gl canvas')!.getContext('webgl2')!
        const e = g.getExtension('WEBGL_debug_renderer_info')
        return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'
      })
      await page.evaluate(() => {
        const r = window.__r3d?.renderer
        if (r) {
          r.info.autoReset = true
        }
        const P = window.__pf!
        P.frames = []
        P.jsPer = []
        P.lt = 0
        P.rec = true
        P.p0 = r?.info.programs?.length ?? 0
      })
      if (sc.steps)
        for (const [n, wait] of sc.steps) {
          await page.evaluate((n) => window.__deck!.go(n - 1), n)
          await page.waitForTimeout(wait)
        }
      else await page.waitForTimeout(sc.ms)
      const res = await page.evaluate(() => {
        const P = window.__pf!
        P.rec = false
        const r = window.__r3d?.renderer
        const d = P.frames.slice(1).map((t, i) => t - P.frames[i]!)
        return {
          d,
          js: P.jsPer.slice(1),
          lt: P.lt,
          info: r
            ? {
                calls: r.info.render.calls,
                tris: r.info.render.triangles,
                programs: r.info.programs?.length,
                newPrograms: (r.info.programs?.length ?? 0) - P.p0!,
                geoms: r.info.memory.geometries,
                tex: r.info.memory.textures,
              }
            : null,
          canvas: (() => {
            const c = document.querySelector<HTMLCanvasElement>('#gl canvas')!
            return `${c.width}×${c.height}`
          })(),
        }
      })
      const ds = [...res.d].sort((x, y) => x - y),
        js = [...res.js].sort((x, y) => x - y)
      const med = pct(ds, 0.5)
      const row = {
        dpr,
        scen: sc.name,
        run,
        gpu,
        canvas: res.canvas,
        frames: ds.length,
        fps: r1(1000 / (res.d.reduce((s, x) => s + x, 0) / Math.max(1, res.d.length))),
        p50: r1(med),
        p95: r1(pct(ds, 0.95)),
        p99: r1(pct(ds, 0.99)),
        max: r1(ds.at(-1) || 0),
        jank: res.d.filter((x) => x > med * 1.5).length,
        js50: r1(pct(js, 0.5)),
        js95: r1(pct(js, 0.95)),
        jsMax: r1(js.at(-1) || 0),
        longtasks: res.lt,
        ...res.info,
      }
      out.push(row)
      console.log(
        `dpr${dpr} ${sc.name.padEnd(20)} #${run} ${row.canvas.padEnd(10)} fps ${String(row.fps).padStart(5)}  p50 ${row.p50}  p95 ${row.p95}  p99 ${row.p99}  máx ${row.max}  jank ${row.jank}/${row.frames}  js p50 ${row.js50} p95 ${row.js95} máx ${row.jsMax}  lt ${row.longtasks}  calls ${row.calls} progs ${row.programs}(+${row.newPrograms})`,
      )
      await ctx.close()
    }
  }
}
console.log('GPU:', out[0]?.gpu)
if (opt('json')) (await import('node:fs')).writeFileSync(opt('json')!, JSON.stringify(out, null, 2))
await browser.close()
