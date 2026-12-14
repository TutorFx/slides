// Descobre as apresentações: toda layer com app/deck.{js,ts} é um deck cujo slug é o nome da pasta.
// Gera o registro #decks ({ slug: () => import(deck) }) usado pelo harness e por ferramentas,
// declara os tipos (#decks e appConfig.decks) e valida a estrutura de cada layer (só avisos).
import { defineNuxtModule, addTemplate, addTypeTemplate, useLogger } from '@nuxt/kit'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export interface FoundDeck {
  slug: string
  file: string
  rootDir: string
  srcDir: string
  publicDir: string
}

const RESERVED = new Set(['core', 'dev', 'index', '_nuxt', 'decks']) // rotas/prefixos do core e do app host
const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * Seletores de topo de <style> não-scoped que não começam com .deck-<slug> ou .demo-*.
 * CSS global de um deck continua carregado após a navegação SPA e vaza para os outros decks.
 * (aproximação textual; ignora @keyframes/@font-face/@property e entra em @media/@supports)
 */
export function unscopedSelectors(src: string, slug: string): string[] {
  const bad: string[] = []
  const okSel = new RegExp(`^(?::root\\s+)?\\.(?:deck-${slug.replace(/-/g, '\\-')}\\b|demo-)`)
  for (const m of src.matchAll(/<style(?![^>]*\b(?:scoped|module)\b)[^>]*>([\s\S]*?)<\/style>/g)) {
    // (o grupo 1 sempre participa do match)
    const css = m[1]!.replace(/\/\*[\s\S]*?\*\//g, '')
    let buf = '',
      skip = 0
    for (const ch of css) {
      if (ch === '{') {
        const sel = buf.trim()
        buf = ''
        if (skip) skip++
        else if (/^@(?:keyframes|-webkit-keyframes|font-face|property|page)/.test(sel)) skip = 1
        else if (!sel.startsWith('@')) {
          for (const s of sel
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean))
            if (!okSel.test(s)) bad.push(s)
        }
      } else if (ch === '}') {
        buf = ''
        if (skip) skip--
      } else if (ch === ';') buf = ''
      else buf += ch
    }
  }
  return [...new Set(bad)]
}

const vueFiles = (dir: string): string[] =>
  !existsSync(dir)
    ? []
    : readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? vueFiles(join(dir, e.name)) : e.name.endsWith('.vue') ? [join(dir, e.name)] : [],
      )

const ok = (n: string) => n === '.DS_Store' // lixo de sistema tolerado em public/

/** Retorna os avisos de estrutura para os decks encontrados (função pura, testável fora do Nuxt). */
export function validateDecks(decks: FoundDeck[]): string[] {
  const out: string[] = []
  const seen = new Map<string, string>()
  for (const d of decks) {
    const at = (m: string) => out.push(`[${d.slug}] ${m} (${d.rootDir})`)
    // (d) slug válido, não reservado e único
    if (!KEBAB.test(d.slug)) at('slug inválido: use kebab-case (a-z, 0-9, -)')
    if (RESERVED.has(d.slug)) at(`slug colide com rota reservada do core: /${d.slug}`)
    if (seen.has(d.slug)) at(`slug duplicado — também definido em ${seen.get(d.slug)}`)
    else seen.set(d.slug, d.rootDir)
    // (a) página da rota
    const pages = [`pages/${d.slug}.vue`, `pages/${d.slug}/index.vue`]
    if (!pages.some((p) => existsSync(join(d.srcDir, p)))) at(`falta a página app/${pages[0]} (ou app/${pages[1]})`)
    // (b) metadado no app.config da layer (aproximação textual: procura a chave do slug)
    const cfg = ['app.config.ts', 'app.config.js', 'app.config.mjs'].map((f) => join(d.srcDir, f)).find(existsSync)
    const key = new RegExp(`(['"\`]?)${d.slug.replace(/-/g, '\\-')}\\1\\s*:`)
    if (!cfg) at('falta app/app.config.ts com decks[slug] (metadados do diretório)')
    else if (!((src) => /\bdecks\s*:/.test(src) && key.test(src))(readFileSync(cfg, 'utf8')))
      at(`app.config sem a chave decks['${d.slug}'] (${relative(d.rootDir, cfg)})`)
    // (c) assets só em public/decks/<slug>/ — o public de todas as layers é mesclado na raiz do site,
    // e uma pasta public/<slug>/ colidiria com a rota /<slug> (o servidor estático redireciona para /<slug>/)
    if (existsSync(d.publicDir)) {
      const extra = readdirSync(d.publicDir).filter((n) => n !== 'decks' && !ok(n))
      const decksDir = join(d.publicDir, 'decks')
      if (existsSync(decksDir))
        extra.push(
          ...readdirSync(decksDir)
            .filter((n) => n !== d.slug && !ok(n))
            .map((n) => `decks/${n}`),
        )
      if (extra.length)
        at(`public/ deve conter só decks/${d.slug}/ — mova para public/decks/${d.slug}/: ${extra.join(', ')}`)
    }
    // (e) CSS global sem escopo do deck
    for (const f of vueFiles(d.srcDir)) {
      const bad = unscopedSelectors(readFileSync(f, 'utf8'), d.slug)
      if (bad.length)
        at(
          `CSS sem escopo em ${relative(d.rootDir, f)} — use <style scoped> ou prefixe com .deck-${d.slug} / .demo-<id>: ${bad.slice(0, 5).join(', ')}${bad.length > 5 ? ' …' : ''}`,
        )
    }
  }
  return out
}

export default defineNuxtModule({
  meta: { name: 'decks' },
  setup(_, nuxt) {
    const logger = useLogger('decks')
    const decks: FoundDeck[] = nuxt.options._layers.flatMap(({ config }) => {
      const rootDir = config.rootDir
      const srcDir = config.srcDir || join(rootDir, 'app')
      const file = ['deck.js', 'deck.ts'].map((f) => join(srcDir, f)).find(existsSync)
      const publicDir = resolve(rootDir, config.dir?.public || 'public') // dir.public já pode vir absoluto
      return file ? [{ slug: basename(rootDir), file, rootDir, srcDir, publicDir }] : []
    })

    const warnings = validateDecks(decks)
    warnings.forEach((w) => logger.warn(w))
    const n = decks.length
    if (!warnings.length)
      logger.success(
        `${n} ${n === 1 ? 'apresentação' : 'apresentações'}: ${decks.map((d) => d.slug).join(', ') || '—'}`,
      )

    // registro em runtime (em caso de slug duplicado, vence a primeira layer — a de maior prioridade)
    const unique = decks.filter((d, i) => decks.findIndex((o) => o.slug === d.slug) === i)
    const tpl = addTemplate({
      filename: 'decks-registry.mjs',
      getContents: () =>
        `export const deckLoaders = {\n${unique.map((d) => `  ${JSON.stringify(d.slug)}: () => import(${JSON.stringify(d.file)}),`).join('\n')}\n}\n`,
    })
    nuxt.options.alias['#decks'] = tpl.dst

    // tipos: módulo #decks (com os slugs reais) e appConfig.decks
    const typesFile = fileURLToPath(new URL('../types/deck', import.meta.url))
    const typesFrom = (buildDir: string) => JSON.stringify(relative(join(buildDir, 'types'), typesFile))
    // #decks: declaração de módulo AMBIENTE (arquivo sem import/export no topo). Num arquivo-módulo ela viraria
    // augmentation e exigiria que '#decks' resolvesse para um arquivo (o registro é virtual, não fica em disco).
    // Dentro de um módulo ambiente um import declarado não pode usar caminho de arquivo: usa import() de tipo.
    addTypeTemplate({
      filename: 'types/decks-registry.d.ts',
      getContents: () => `declare module '#decks' {
  type Deck = import(${JSON.stringify(typesFile)}).Deck
  /** Carregadores das apresentações descobertas (layers com app/deck.{js,ts}). */
  export const deckLoaders: {
${unique.map((d) => `    ${JSON.stringify(d.slug)}: () => Promise<{ default: Deck }>`).join('\n')}
  } & Record<string, (() => Promise<{ default: Deck }>) | undefined>
}
`,
    })
    addTypeTemplate({
      filename: 'types/decks.d.ts',
      getContents: (ctx) => {
        const types = typesFrom(ctx.nuxt.options.buildDir)
        return `import type { DeckMeta } from ${types}

declare module 'nuxt/schema' {
  interface CustomAppConfig { decks?: Record<string, DeckMeta> }
}
declare module '@nuxt/schema' {
  interface CustomAppConfig { decks?: Record<string, DeckMeta> }
}

export {}
`
      },
    })
  },
})
