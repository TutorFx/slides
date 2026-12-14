#!/usr/bin/env node
// Cria uma nova apresentação (layer Nuxt mínima) a partir de um template.
//
//   node scripts/new-deck.ts <slug> "<Título>" [--with-3d] [--no-agenda] [--dry-run]
//
// Gera layers/<slug>/ com nuxt.config.ts, app/app.config.ts, app/deck.ts, app/pages/<slug>.vue (TypeScript)
// e public/decks/<slug>/ (assets servidos em /decks/<slug>/...). Sem dependências: só node puro.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const RESERVED = new Set(['core', 'dev', 'index', 'decks', '_nuxt'])
const USAGE = 'Uso: node scripts/new-deck.ts <slug> "<Título>" [--with-3d] [--no-agenda] [--dry-run]'

function fail(msg: string): never {
  console.error(`Erro: ${msg}\n${USAGE}`)
  process.exit(1)
}

/* ------------------------------------------------------------ argumentos */
const args = process.argv.slice(2)
if (args.includes('-h') || args.includes('--help')) {
  console.log(USAGE)
  process.exit(0)
}
const KNOWN = new Set(['--with-3d', '--no-agenda', '--dry-run'])
const flags = new Set(args.filter((a) => a.startsWith('--')))
for (const f of flags) if (!KNOWN.has(f)) fail(`opção desconhecida: ${f}`)
const [slug, rawTitle, ...extra] = args.filter((a) => !a.startsWith('--'))
const with3d = flags.has('--with-3d')
const withAgenda = !flags.has('--no-agenda')
const dryRun = flags.has('--dry-run')

if (!slug) fail('informe o slug da apresentação (ex.: minha-apresentacao).')
if (extra.length) fail(`argumentos sobrando: ${extra.join(' ')} (o título tem espaços? use aspas).`)
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug))
  fail(`slug inválido "${slug}": use kebab-case (letras minúsculas, números e hífens, ex.: minha-apresentacao).`)
if (RESERVED.has(slug)) fail(`o slug "${slug}" é reservado.`)
const title = (rawTitle || '').trim()
if (!title) fail('o título é obrigatório.')

const layerDir = join(ROOT, 'layers', slug)
if (existsSync(layerDir)) fail(`já existe uma layer em ${relative(ROOT, layerDir)}/.`)
if (existsSync(join(ROOT, 'app', 'pages', `${slug}.vue`))) fail(`a rota /${slug} já existe em app/pages/${slug}.vue.`)

/* ------------------------------------------------------------ helpers */
const q = (s: string): string => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'` // literal JS com aspas simples
const today = (() => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
})()

/* ------------------------------------------------------------ template dos slides */
const slides = [
  `  {
    id: 'title', type: 'title', kicker: 'Assunto · Contexto', title: ${q(title)},
    lede: 'Uma frase que resume a apresentação.',
    tags: [['blue', 'Tema 1'], ['red', 'Tema 2'], ['yellow', 'Tema 3']],
  },`,
  withAgenda &&
    `  {
    id: 'agenda', type: 'agenda', kicker: 'Agenda', title: 'Duas partes',
    cols: [
      { go: 'div1', n: '01', title: 'Primeira<br>parte', items: [['blue', 'Tema 1'], ['red', 'Tema 2']] },
      { go: 'div2', n: '02', title: 'Segunda<br>parte', items: [['yellow', 'Tema 3']] },
    ],
  },`,
  `  {
    id: 'div1', type: 'divider', num: '01', title: 'Primeira<br>parte',
    sub: 'Uma frase que apresenta esta parte.',
    steps: [['blue', 'Tema 1'], ['red', 'Tema 2']],
  },`,
  `  concept('tema-1', 'blue', '01 · Tema 1', 'Título do<br>conceito',
    'Parágrafo de abertura: a ideia principal em uma ou duas frases.', [
      ['Ponto A', 'Explicação curta do ponto A.'],
      ['Ponto B', 'Explicação curta do ponto B.'],
      ['Ponto C', 'Explicação curta do ponto C.'],
    ]),`,
  `  concept('tema-2', 'red', '02 · Tema 2', 'Outro<br>conceito',
    'Parágrafo de abertura do segundo conceito.', [
      ['Ponto A', 'Explicação curta do ponto A.'],
      ['Ponto B', 'Aceita <code>HTML</code> simples nos valores.'],
    ]),`,
  `  {
    id: 'div2', type: 'divider', num: '02', title: 'Segunda<br>parte',
    sub: 'Uma frase que apresenta esta parte.',
    steps: [['yellow', 'Tema 3']],
  },`,
  `  concept('tema-3', 'yellow', '03 · Tema 3', 'Mais um<br>conceito',
    'Parágrafo de abertura do terceiro conceito.', [
      ['Ponto A', 'Explicação curta do ponto A.'],
      ['Ponto B', 'Explicação curta do ponto B.'],
      ['Ponto C', 'Explicação curta do ponto C.'],
    ]),`,
  `  { id: 'end', type: 'end', title: 'Obrigado', lede: 'Perguntas?' },`,
].filter(Boolean)

const sceneBlock = with3d
  ? `  // Cena 3D (opcional): descomente quando houver modelos .glb em public/decks/${slug}/models/.
  // O DeckPlayer só monta o canvas TresJS e o loader quando \`scene\` está definido.
  // scene: {
  //   base: '/decks/${slug}/models/',
  //   models: ['cover'],                       // arquivos cover.glb, ...
  //   orientation: { cover: [0.10, -0.20] },   // [inclinação x, giro y] de repouso
  //   // noShadow: /^(item|dot)/,              // malhas que não projetam sombra
  //   layout: {                                // slide → modelo → [x, y, tamanho] em px do palco 1920×1080
  //     'title': { cover: [1400, 540, 760] },
  //     'end':   { cover: [1400, 540, 700] },
  //   },
  // },
`
  : ''

/* ------------------------------------------------------------ arquivos */
const files = {
  'nuxt.config.ts': `// Apresentação "${title}". Componentes são importados explicitamente (sem auto-import),
// assets ficam em public/decks/${slug}/ e o CSS próprio deve ficar sob .deck-${slug}.
export default defineNuxtConfig({
  components: [],
})
`,
  'app/app.config.ts': `// Metadados exibidos no diretório de apresentações (mesclados com os das outras layers).
export default defineAppConfig({
  decks: {
    ${q(slug)}: {
      title: ${q(title)},
      description: 'Descrição curta da apresentação (uma ou duas frases).',
      date: '${today}',
      tags: [],
      cover: '/decks/${slug}/cover.webp',
      slides: ${slides.length},
    },
  },
})
`,
  'app/deck.ts': `// Apresentação "${title}": conteúdo dos slides${with3d ? ' e (opcional) layout dos modelos 3D' : ''}.
// Tipos genéricos do core: title, agenda, divider, concept, demo, summary, end, custom.
import { defineDeck } from '#layers/core/app/utils/defineDeck'
import type { Accent, ConceptSlide, Slide } from '#layers/core/types/deck'

const concept = (id: string, accent: Accent, eyebrow: string, title: string, lede: string, points: ConceptSlide['points']): ConceptSlide =>
  ({ id, type: 'concept', accent, eyebrow, title, lede, points })

const SLIDES: Slide[] = [
${slides.join('\n')}
]

export default defineDeck({
  slug: ${q(slug)},
  title: ${q(title)},
  footer: ${q(title)},
  slides: SLIDES,
  chromeless: ['title', 'end'],
${sceneBlock}})
`,
  [`app/pages/${slug}.vue`]: `<template>
  <DeckPlayer :deck="deck" />
</template>

<script setup lang="ts">
import deck from '../deck'
</script>
`,
  [`public/decks/${slug}/.gitkeep`]: '',
  ...(with3d ? { [`public/decks/${slug}/models/.gitkeep`]: '' } : {}),
}

/* ------------------------------------------------------------ escrita */
const rel = relative(ROOT, layerDir)
console.log(`${dryRun ? '[simulação] ' : ''}Criando a apresentação "${title}" em ${rel}/`)
for (const [path, content] of Object.entries(files)) {
  const abs = join(layerDir, path)
  console.log(`  + ${rel}/${path}`)
  if (dryRun) continue
  mkdirSync(dirname(abs), { recursive: true })
  writeFileSync(abs, content)
}
if (dryRun) {
  console.log('\nNada foi gravado (--dry-run).')
  process.exit(0)
}

console.log(`
Pronto! ${slides.length} slides de exemplo.
Próximos passos:
  1. Abra http://127.0.0.1:3210/${slug} (o servidor de dev reinicia sozinho ao detectar a nova layer).
  2. Edite os slides em ${rel}/app/deck.ts e a descrição/tags em ${rel}/app/app.config.ts
     (mantenha "slides" do app.config igual ao número de slides).
  3. Gere a capa: node scripts/covers.ts ${slug}${
    with3d
      ? `
  4. Coloque os .glb em ${rel}/public/decks/${slug}/models/ e descomente o bloco "scene" em app/deck.ts.`
      : ''
  }
`)
