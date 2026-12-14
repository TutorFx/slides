/* =====================================================================
   Demo · Rerank — o cross-encoder reordena o topo da busca híbrida.
   Data + pure logic (named exports, no DOM). The slide is app/components/demos/DemoRerank.vue.
   ===================================================================== */

// ---------------------------------------------------------------- types
export type Relevance = 'relevante' | 'parcial' | 'irrelevante'
/** Candidato do topo da busca: rrf = score da fusão, ce = score do cross-encoder. */
export interface Candidate {
  id: string
  title: string
  rrf: number
  ce: number
  rel: Relevance
}
/** Score exibido: RRF (ordem original) ou cross-encoder (reordenado). */
export type ScoreMode = 'rrf' | 'ce'
export interface RerankState {
  mode: ScoreMode
  order: Candidate[]
  moves: Record<string, number>
  relevant: number
  precision: number
  latency: number
}

// ---------------------------------------------------------------- data
export const QUERY = 'minha conta foi bloqueada, como recupero o acesso?'
export const RRF_K = 60 // RRF = Σ 1 / (k + posição), listas vetorial e léxica
export const RRF_MAX = 2 / (RRF_K + 1) // 1º lugar nas duas listas ≈ 0,0328 (teto da barra)
export const CONTEXT_K = 3 // quantos docs vão para o prompt do LLM
export const RERANK_MS = 120 // custo ilustrativo: 6 pares no cross-encoder

/** Top-6 da busca híbrida (ordem RRF), score do cross-encoder e rótulo de relevância. */
export const CANDIDATES: Candidate[] = [
  { id: 'senha', title: 'Como redefinir a senha do portal do cliente', rrf: 0.0325, ce: 0.71, rel: 'relevante' },
  { id: 'politica', title: 'Política de segurança: bloqueio após 5 tentativas', rrf: 0.032, ce: 0.64, rel: 'parcial' },
  {
    id: 'limites',
    title: 'Tabela de limites de requisições por minuto da API',
    rrf: 0.0315,
    ce: 0.06,
    rel: 'irrelevante',
  },
  { id: 'recuperar', title: 'Como recuperar o acesso à conta após bloqueio', rrf: 0.0311, ce: 0.97, rel: 'relevante' },
  {
    id: 'oauth',
    title: 'Guia de integração da API com autenticação OAuth2',
    rrf: 0.0306,
    ce: 0.12,
    rel: 'irrelevante',
  },
  { id: 'telefone', title: 'Desbloqueio de conta via suporte por telefone', rrf: 0.0301, ce: 0.88, rel: 'relevante' },
]

/** Rótulo: chave de i18n `rag.rerank.rel.<key>` (traduzida no componente). */
export const RELEVANCE: Record<Relevance, { key: string; cls: string }> = {
  relevante: { key: 'relevant', cls: 'tag accent-green' },
  parcial: { key: 'partial', cls: 'tag accent-yellow' },
  irrelevante: { key: 'irrelevant', cls: 'tag neutral' },
}

// ---------------------------------------------------------- pure logic
const NF: Record<string, Intl.NumberFormat> = {}
/** Number with fixed decimals in `locale`: fmt(0.0325, 4) → "0,0325" (pt-BR) / "0.0325" (en). */
export function fmt(v: number, d = 2, locale = 'pt-BR') {
  NF[locale + d] ??= new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d })
  return NF[locale + d]!.format(v)
}

/** Reciprocal Rank Fusion of 1-based ranks: rrf(1, 2) ≈ 0,0325. */
export const rrf = (...ranks: number[]) => ranks.reduce((acc, r) => acc + 1 / (RRF_K + r), 0)

/** Copy sorted by `key`, descending (stable). */
export const rankBy = <K extends PropertyKey, T extends Record<K, number>>(list: T[], key: K): T[] =>
  [...list].sort((a, b) => b[key] - a[key])

export const relevantInTop = (order: Candidate[], k = CONTEXT_K) =>
  order.slice(0, k).filter((c) => c.rel === 'relevante').length
export const precisionAt = (order: Candidate[], k = CONTEXT_K) => relevantInTop(order, k) / k

/** Positions gained (+) or lost (−) per id going from `before` to `after`. */
export function rankMoves(before: Candidate[], after: Candidate[]): Record<string, number> {
  const pos = new Map(after.map((c, i) => [c.id, i]))
  return Object.fromEntries(before.map((c, i) => [c.id, i - pos.get(c.id)!])) // mesmos ids nas duas listas
}

/** Bar length in [0, 1]: RRF relative to its ceiling, cross-encoder as is. */
export const barFraction = (c: Candidate, mode: ScoreMode) => (mode === 'ce' ? c.ce : c.rrf / RRF_MAX)
export const scoreLabel = (c: Candidate, mode: ScoreMode, locale?: string) =>
  mode === 'ce' ? fmt(c.ce, 2, locale) : fmt(c.rrf, 4, locale)

/** Everything the slide shows for one state (original RRF order or reranked). */
export function rerankState(reranked: boolean, list: Candidate[] = CANDIDATES): RerankState {
  const base = rankBy(list, 'rrf')
  const order = reranked ? rankBy(list, 'ce') : base
  return {
    mode: reranked ? 'ce' : 'rrf',
    order,
    moves: rankMoves(base, order),
    relevant: relevantInTop(order),
    precision: Math.round(precisionAt(order) * 100),
    latency: reranked ? RERANK_MS : 0,
  }
}

/** Grid row of a list slot: slots 0–2, then the cut line (row 4), then slots 3–5. */
export const slotRow = (i: number) => (i < CONTEXT_K ? i + 1 : i + 2)
