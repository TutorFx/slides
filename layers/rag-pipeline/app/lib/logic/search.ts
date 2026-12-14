// Busca híbrida — lógica pura (sem DOM): vetorial + léxica (BM25), fundidas com Reciprocal Rank Fusion.
// Lógica pura da busca híbrida (sem DOM); testável com node.

/* =========================================================================
   Tipos
   ========================================================================= */
export interface SearchDoc {
  title: string
  short: string
}
/** Documento numa lista de uma das buscas (doc = índice em DOCS; rank 1 = melhor). */
export interface RankedDoc {
  doc: number
  score: number
  rank: number
}
export interface RrfEntry {
  doc: number
  score: number
  rank: number
  ranks: (number | null)[]
  parts: number[]
}
/** Linha da fusão: posição/contribuição de cada lista (null = ausente da lista). */
export interface FusedDoc {
  doc: number
  rank: number
  score: number
  vRank: number | null
  lRank: number | null
  vPart: number
  lPart: number
}
export interface QueryTerm {
  t: string
  hit: boolean
}
export interface SearchResult {
  query: string
  k: number
  terms: QueryTerm[]
  cos: number[]
  bm25: number[]
  vector: RankedDoc[]
  lexical: RankedDoc[]
  fused: FusedDoc[]
}

/* =========================================================================
   Dados: base de suporte com 8 documentos
   ========================================================================= */
export const DOCS: SearchDoc[] = [
  { title: 'Como redefinir a senha do portal do cliente', short: 'Redefinir a senha do portal' },
  { title: 'Política de reembolso para compras canceladas em até 7 dias', short: 'Reembolso em até 7 dias' },
  { title: 'API de pagamentos retorna erro 504 (gateway timeout)', short: 'Erro 504 na API de pagamentos' },
  { title: 'Guia de integração da API REST com autenticação OAuth2', short: 'Guia da API com OAuth2' },
  { title: 'Prazo de entrega e rastreamento de pedidos', short: 'Prazo de entrega e rastreio' },
  { title: 'Como recuperar o acesso à conta após bloqueio', short: 'Recuperar acesso à conta' },
  { title: 'Tabela de limites de requisições por minuto da API', short: 'Limites de requisições da API' },
  { title: 'Devolução de produtos com defeito e troca', short: 'Devolução e troca' },
]

// Calibração (v1)
export const K_RRF = 60 // RRF: score(d) = Σ 1/(k + rank_i(d))
export const COS_MIN = 0.25 // cosseno mínimo para contar como match vetorial
export const TRIGRAM_W = 0.12 // peso de cada trigrama de caractere no embedding simulado
export const BM25_K1 = 1.2
export const BM25_B = 0.75
const BUCKETS = 48 // dimensões de hashing dos trigramas

// Embedding simulado: 4 dimensões de "conceito" + 48 de trigramas de caractere (hashing).
// 'autenticacao' fica em `tecnico` (não em `acesso`) — é o que faz "OAuth2" cair no tema API.
const CONCEPTS: Record<string, string> = {
  acesso:
    'senha entrar login acesso acessar conta bloqueio bloqueada bloqueado recuperar redefinir esqueci logar usuario portal',
  financeiro:
    'reembolso devolucao troca estorno dinheiro cancelar canceladas cancelamento defeito pagamento pagamentos compras compra produtos volta',
  tecnico: 'api requisicoes erro timeout integracao oauth2 oauth gateway rest limites 504 endpoint minuto autenticacao',
  logistica: 'entrega pedido pedidos rastreamento prazo chegou frete envio onde chega',
}
const STOPWORDS =
  'a o as os de da do das dos e em no na nos nas um uma uns umas para por com sem que se ao à às é ou ' +
  'meu minha seu sua não até após como mais mas foi ser ter eu me está estou isso já'

/* =========================================================================
   Lógica pura
   ========================================================================= */
const strip = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '')
const fnv1a = (t: string) => {
  let x = 2166136261
  for (const ch of t) {
    x ^= ch.codePointAt(0)!
    x = Math.imul(x, 16777619)
  }
  return x >>> 0
}

/** Palavras normalizadas: minúsculas, sem acento, [a-z0-9]+. */
export const words = (t: unknown): string[] => strip(String(t ?? '').toLowerCase()).match(/[a-z0-9]+/g) || []
const STOP = new Set(words(STOPWORDS)) // normalizadas também (no v1, "não"/"até"/"após" nunca casavam)
const stem = (w: string) => (w.length > 4 ? w.replace(/(oes|aes|s)$/, '') : w) // stemming leve
/** Termos do índice léxico: sem stopwords, com stemming leve. */
export const terms = (t: unknown) =>
  words(t)
    .filter((w) => !STOP.has(w))
    .map(stem)

const CKEYS = Object.keys(CONCEPTS)
const CSETS = CKEYS.map((k) => new Set(CONCEPTS[k]!.split(' ')))

/** Embedding simulado (normalizado L2): conceitos + trigramas de caractere com hashing. */
export function embed(text: unknown): number[] {
  const ws = words(text)
  const v: number[] = Array(CKEYS.length + BUCKETS).fill(0)
  for (const w of ws)
    CSETS.forEach((set, i) => {
      if (set.has(w)) v[i]! += 1
    })
  const cs = ` ${ws.join(' ')} `
  for (let i = 0; i + 3 <= cs.length; i++) v[CKEYS.length + (fnv1a(cs.slice(i, i + 3)) % BUCKETS)]! += TRIGRAM_W
  const n = Math.hypot(...v) || 1
  return v.map((x) => x / n)
}

export const cosine = (a: number[], b: number[]) => a.reduce((acc, x, i) => acc + x * b[i]!, 0)

const DOC_TERMS = DOCS.map((d) => terms(d.title))
const DOC_VECS = DOCS.map((d) => embed(d.title))
const AVGDL = DOC_TERMS.reduce((acc, d) => acc + d.length, 0) / DOC_TERMS.length

/** BM25 (Okapi) da consulta contra cada documento; devolve um score por documento (ordem de DOCS). */
export function bm25Scores(query: unknown, { k1 = BM25_K1, b = BM25_B }: { k1?: number; b?: number } = {}): number[] {
  const qt = [...new Set(terms(query))]
  const N = DOC_TERMS.length
  return DOC_TERMS.map((d) =>
    qt.reduce((acc, t) => {
      const tf = d.filter((x) => x === t).length
      if (!tf) return acc
      const df = DOC_TERMS.filter((x) => x.includes(t)).length
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5))
      return acc + (idf * tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * d.length) / AVGDL))
    }, 0),
  )
}

/**
 * Reciprocal Rank Fusion. `rankings`: listas de ids, a melhor primeiro.
 * Devolve [{doc, score, rank, ranks[], parts[]}] ordenado. Somas iguais (ex.: ranks 1+3 vs 3+1)
 * são desempatadas pela ordem das listas: vence o melhor rank na primeira lista, depois na segunda…
 */
export function rrf(rankings: number[][], k = K_RRF): RrfEntry[] {
  const acc = new Map<number, Omit<RrfEntry, 'rank'>>()
  rankings.forEach((list, li) =>
    list.forEach((doc, i) => {
      let e = acc.get(doc)
      if (!e) acc.set(doc, (e = { doc, score: 0, ranks: rankings.map(() => null), parts: rankings.map(() => 0) }))
      e.ranks[li] = i + 1
      e.parts[li] = 1 / (k + i + 1)
      e.score += e.parts[li]!
    }),
  )
  const rk = (e: Omit<RrfEntry, 'rank'>, li: number) => e.ranks[li] ?? Infinity
  return [...acc.values()]
    .sort((a, b) => {
      if (Math.abs(b.score - a.score) > 1e-12) return b.score - a.score
      for (let li = 0; li < rankings.length; li++) if (rk(a, li) !== rk(b, li)) return rk(a, li) - rk(b, li)
      return a.doc - b.doc
    })
    .map((e, i) => ({ ...e, rank: i + 1 }))
}

/** Busca híbrida completa. Listas trazem só documentos com match (cosseno > 0,25; BM25 > 0). */
export function search(query: string | null | undefined, { k = K_RRF }: { k?: number } = {}): SearchResult {
  const qv = embed(query)
  const cos = DOC_VECS.map((d) => cosine(qv, d))
  const bm25 = bm25Scores(query)
  const ranked = (scores: number[], keep: (score: number) => boolean): RankedDoc[] =>
    scores
      .map((score, doc) => ({ doc, score }))
      .filter((e) => keep(e.score))
      .sort((a, b) => b.score - a.score || a.doc - b.doc)
      .map((e, i) => ({ ...e, rank: i + 1 }))
  const vector = ranked(cos, (x) => x > COS_MIN)
  const lexical = ranked(bm25, (x) => x > 1e-9)
  // léxica primeiro: em empate exato no RRF, decide o match de termo exato
  const fused = rrf([lexical.map((e) => e.doc), vector.map((e) => e.doc)], k).map((e) => ({
    doc: e.doc,
    rank: e.rank,
    score: e.score,
    // duas listas: ranks/parts têm sempre 2 entradas
    vRank: e.ranks[1]!,
    lRank: e.ranks[0]!,
    vPart: e.parts[1]!,
    lPart: e.parts[0]!,
  }))
  const qterms = [...new Set(terms(query))].map((t) => ({ t, hit: DOC_TERMS.some((d) => d.includes(t)) }))
  return { query: String(query ?? ''), k, terms: qterms, cos, bm25, vector, lexical, fused }
}

/* ---------------------------------------------------------------- insight */
export const SUGGESTIONS = [
  'esqueci minha senha e não consigo entrar',
  'erro 504 na api',
  'quero meu dinheiro de volta',
  'onde está meu pedido',
  'OAuth2',
]
/** Consulta normalizada (palavras unidas por espaço) — usada para casar sugestões e histórias. */
export const norm = (t: unknown) => words(t).join(' ')
// {v:…} vetorial · {l:…} léxica · {f:…} fusão — palavras destacadas na cor da coluna
const STORIES = new Map<string, string>(
  (
    [
      [
        'esqueci minha senha e não consigo entrar',
        'Só a {v:vetorial} achou “Recuperar acesso à conta”: mesmo sentido, nenhuma palavra em comum.',
      ],
      [
        'erro 504 na api',
        'A {v:vetorial} vê só o tema “API”; a {l:léxica} acerta o termo exato “504” e a {f:fusão} leva o documento ao topo.',
      ],
      [
        'quero meu dinheiro de volta',
        'Nenhuma palavra em comum com a base: a {l:léxica} fica vazia; a {v:vetorial} entende a intenção.',
      ],
      [
        'onde está meu pedido',
        '{v:Vetorial} e {l:léxica} concordam (mesmo termo, mesmo sentido), e a {f:fusão} só confirma.',
      ],
      ['OAuth2', 'Sigla exata: a {l:léxica} isola o guia de OAuth2; a {v:vetorial} traz também vizinhos do tema API.'],
    ] satisfies [string, string][]
  ).map(([q, t]): [string, string] => [norm(q), t]),
)

/** Frase-resumo do resultado (marcação {v|l|f:texto}). Feita à mão para as sugestões, genérica no resto. */
export function insight(res: SearchResult): string {
  const story = STORIES.get(norm(res.query))
  if (story) return story
  const { vector: V, lexical: L, fused: F } = res
  if (!words(res.query).length) return 'Digite uma consulta ou escolha uma sugestão.'
  if (!V.length && !L.length) return 'Nenhum documento casou: nenhum termo em comum e cosseno abaixo de 0,25.'
  if (!L.length) return 'Nenhum termo em comum: só a {v:vetorial} encontrou documentos, pelo sentido.'
  if (!V.length) return 'Só a {l:léxica} encontrou: o termo casa, mas o sentido fica abaixo do limiar.'
  // V e L não vazios aqui, então F também não
  const top = `“${DOCS[F[0]!.doc]!.short}”`
  return V[0]!.doc !== L[0]!.doc
    ? `{v:Vetorial} e {l:léxica} discordam no 1º lugar; a {f:fusão} fica com ${top}.`
    : `{v:Vetorial} e {l:léxica} concordam no 1º lugar: ${top}.`
}
