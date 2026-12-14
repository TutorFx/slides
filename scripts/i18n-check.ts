#!/usr/bin/env node
// Confere as traduções de todas as layers (app host, core e decks), sem precisar do dev server:
//   - paridade: as mesmas chaves em todos os idiomas (por layer, somando os arquivos de i18n/locales/);
//   - sintaxe: cada mensagem compila no vue-i18n (pega "@" ou "{" sem escape, que quebrariam o carregamento);
//   - vazios: mensagens em branco.
//
//   node scripts/i18n-check.ts            → sai com código 1 se houver problema
//
// Idiomas = subpastas/arquivos de <layer>/i18n/locales/: `<código>.json` ou `<código>/*.json`.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { baseCompile } from '@intlify/message-compiler'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const layers = [ROOT, ...readdirSync(join(ROOT, 'layers')).map((d) => join(ROOT, 'layers', d))]

type Flat = Map<string, { msg: unknown; file: string }>
const problems: string[] = []

function flatten(obj: unknown, file: string, out: Flat, prefix = ''): void {
  if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
    for (const [k, v] of Object.entries(obj)) flatten(v, file, out, prefix ? `${prefix}.${k}` : k)
    return
  }
  if (out.has(prefix)) problems.push(`chave duplicada "${prefix}" em ${file} e ${out.get(prefix)!.file}`)
  out.set(prefix, { msg: obj, file })
}

for (const layer of layers) {
  const dir = join(layer, 'i18n', 'locales')
  if (!existsSync(dir)) continue
  const locales = new Map<string, Flat>()
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry)
    const code = entry.replace(/\.json$/, '')
    const files = statSync(p).isDirectory()
      ? readdirSync(p)
          .filter((f) => f.endsWith('.json'))
          .map((f) => join(p, f))
      : entry.endsWith('.json')
        ? [p]
        : []
    if (!files.length) continue
    const flat: Flat = locales.get(code) ?? new Map()
    for (const f of files) {
      const rel = relative(ROOT, f)
      try {
        flatten(JSON.parse(readFileSync(f, 'utf8')), rel, flat)
      } catch (e) {
        problems.push(`${rel}: JSON inválido (${(e as Error).message})`)
      }
    }
    locales.set(code, flat)
  }

  const all = new Set([...locales.values()].flatMap((m) => [...m.keys()]))
  for (const [code, flat] of locales) {
    const missing = [...all].filter((k) => !flat.has(k))
    if (missing.length)
      problems.push(
        `[${relative(ROOT, layer) || '.'}] ${code}: faltam ${missing.length} chave(s): ${missing.join(', ')}`,
      )
    for (const [key, { msg, file }] of flat) {
      if (typeof msg !== 'string') {
        problems.push(`${file}: "${key}" não é texto (${JSON.stringify(msg)})`)
        continue
      }
      if (!msg.trim()) problems.push(`${file}: "${key}" está vazia`)
      const errs: string[] = []
      baseCompile(msg, { onError: (e: Error) => errs.push(e.message), warnHtmlMessage: false } as never)
      if (errs.length) problems.push(`${file}: "${key}" não compila (${errs.join('; ')}): ${msg}`)
    }
  }
  if (locales.size)
    console.log(
      `${relative(ROOT, layer) || '.'}: ${[...locales].map(([c, m]) => `${c} ${m.size}`).join(' · ')} mensagens`,
    )
}

if (problems.length) {
  console.error(`\n${problems.length} problema(s):\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
console.log('i18n ok')
