// Gera a capa (slide 1) de cada apresentação em layers/<slug>/public/decks/<slug>/cover.webp (pt-BR, padrão)
// e, se a layer tiver i18n/locales/, uma por idioma extra: cover.<código>.webp (ex. cover.en.webp).
// Uso: node scripts/covers.ts [slug ...] [--base http://127.0.0.1:3210]
import { chromium } from 'playwright-core'
import { existsSync, readdirSync, mkdirSync, statSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const bi = args.indexOf('--base')
const base = (bi >= 0 ? args.splice(bi, 2)[1]! : 'http://127.0.0.1:3210').replace(/\/$/, '')

// Decks = pastas em layers/ com app/deck.js ou app/deck.ts
const layers = join(root, 'layers')
const all = readdirSync(layers).filter((d) => ['js', 'ts'].some((e) => existsSync(join(layers, d, 'app', `deck.${e}`))))
const slugs = args.length ? args : all
for (const s of slugs)
  if (!all.includes(s)) {
    console.error(`deck desconhecido: ${s} (disponíveis: ${all.join(', ')})`)
    process.exit(1)
  }

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome-stable',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const DEFAULT_LOCALE = 'pt-BR'
const EXTRA_LOCALES = ['en'] // = i18n.locales do core, menos o padrão
const jobs = slugs.flatMap((slug) => [
  { slug, locale: DEFAULT_LOCALE, file: 'cover.webp' },
  ...(existsSync(join(layers, slug, 'i18n', 'locales'))
    ? EXTRA_LOCALES.map((locale) => ({ slug, locale, file: `cover.${locale}.webp` }))
    : []),
])
let fail = 0
for (const { slug, locale, file } of jobs) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
  await ctx.addCookies([{ name: 'deck_locale', value: locale, url: base }]) // idioma salvo (plugins/locale.client.ts)
  const page = await ctx.newPage()
  try {
    await page.goto(`${base}/${slug}?freeze=1#1`, { waitUntil: 'load' })
    await page.addStyleTag({ content: '#loader, .chrome, .progress { display:none !important }' })
    await page.waitForFunction(() => window.__deck && document.fonts.status === 'loaded', null, { timeout: 30000 })
    // Cena 3D: espera os modelos; se o deck não tiver cena em ~8 s, segue sem ela
    const hasScene = await page
      .waitForFunction(() => window.__deck?.scene, null, { timeout: 8000 })
      .then(
        () => true,
        () => false,
      )
    if (hasScene)
      await page
        .waitForFunction(() => window.__s3dReady, null, { timeout: 60000 })
        .catch(() => console.warn(`[${slug}] aviso: __s3dReady não chegou; capturando assim mesmo`))
    await page.waitForTimeout(1500) // deixa as entradas .anim terminarem
    const png = join(tmpdir(), `cover-${slug}-${locale}-${process.pid}.png`)
    await page.screenshot({ path: png })
    const out = join(layers, slug, 'public', 'decks', slug, file)
    mkdirSync(dirname(out), { recursive: true })
    execFileSync('magick', [png, '-resize', '1280x720', '-quality', '80', '-define', 'webp:method=6', out])
    rmSync(png)
    console.log(`${out.replace(root + '/', '')}  ${(statSync(out).size / 1024).toFixed(1)} KB`)
  } catch (e) {
    fail++
    console.error(`[${slug} ${locale}] falhou: ${(e instanceof Error ? e.message : String(e)).split('\n')[0]}`)
  } finally {
    await ctx.close()
  }
}
await browser.close()
process.exit(fail ? 1 : 0)
