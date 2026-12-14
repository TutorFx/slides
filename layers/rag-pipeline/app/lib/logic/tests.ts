/* =====================================================================
   Demo · Testes — dados e lógica pura (sem DOM), usados por components/demos/DemoTests.vue.
   Dados e lógica pura da demo de testes.
   ===================================================================== */

// ---------------------------------------------------------------- types
export type MetricKey = 'recall' | 'mrr' | 'ndcg' | 'fid'
export type ConfigKey = 'vetorial' | 'hibrida' | 'rerank'
export interface Metric {
  key: MetricKey
  label: string // rótulo pt-BR (a demo exibe rag.tests.metric.<key>)
  color: string
}
export interface Config {
  key: ConfigKey
  label: string // rótulo pt-BR (a demo exibe rag.tests.cfg.<key>)
  m: Record<MetricKey, number>
}
/** Caso do golden set: rank = posição do doc esperado em cada configuração. */
export interface GoldenCase {
  q: string
  doc: string
  rank: Record<ConfigKey, number>
}
export interface ChartOptions {
  W: number
  H: number
  padL: number
  padR: number
  padT: number
  padB: number
  barW: number
  gap: number
}
export interface ChartLayout extends Omit<ChartOptions, 'gap'> {
  plotW: number
  plotH: number
  slot: number
  groupW: number
  base: number
  y: (v: number) => number
  x: (gi: number, mi: number) => number
}

// ---------------------------------------------------------------- data
export const METRICS: Metric[] = [
  { key: 'recall', label: 'Recall@5', color: 'blue' },
  { key: 'mrr', label: 'MRR', color: 'red' },
  { key: 'ndcg', label: 'nDCG@10', color: 'yellow' },
  { key: 'fid', label: 'Fidelidade', color: 'green' },
]

/** Métricas agregadas no golden set completo (ilustrativas, as mesmas do v1). */
export const CONFIGS: Config[] = [
  { key: 'vetorial', label: 'Só vetorial', m: { recall: 0.68, mrr: 0.52, ndcg: 0.58, fid: 0.74 } },
  { key: 'hibrida', label: 'Híbrida', m: { recall: 0.84, mrr: 0.63, ndcg: 0.71, fid: 0.81 } },
  { key: 'rerank', label: 'Híbrida + rerank', m: { recall: 0.91, mrr: 0.82, ndcg: 0.86, fid: 0.9 } },
]

export const BASELINE: ConfigKey = 'vetorial'
export const GATE: { metric: MetricKey; label: string; min: number } = { metric: 'recall', label: 'Recall@5', min: 0.8 }
export const CONTEXT_K = 3 // um caso passa se o doc esperado chega ao contexto do LLM (top-3)
export const GOLDEN_SIZE = 200 // tamanho do golden set; a tela mostra uma amostra

/** Amostra do golden set: pergunta → doc esperado, e a posição desse doc em cada configuração. */
export const GOLDEN: GoldenCase[] = [
  {
    q: 'esqueci minha senha',
    doc: 'Como redefinir a senha do portal do cliente',
    rank: { vetorial: 1, hibrida: 1, rerank: 1 },
  },
  {
    q: 'erro 504 na API de pagamentos',
    doc: 'API de pagamentos retorna erro 504',
    rank: { vetorial: 9, hibrida: 1, rerank: 1 },
  },
  {
    q: 'minha conta foi bloqueada',
    doc: 'Como recuperar o acesso à conta após bloqueio',
    rank: { vetorial: 7, hibrida: 4, rerank: 1 },
  },
  {
    q: 'quero meu dinheiro de volta',
    doc: 'Política de reembolso em até 7 dias',
    rank: { vetorial: 1, hibrida: 2, rerank: 1 },
  },
  {
    q: 'onde está meu pedido?',
    doc: 'Prazo de entrega e rastreamento de pedidos',
    rank: { vetorial: 2, hibrida: 1, rerank: 1 },
  },
]

// ---------------------------------------------------------- pure logic
const NF: Record<string, Intl.NumberFormat> = {}
/** Number with fixed decimals in the given locale: fmt(0.8) → "0,80" (pt-BR) · fmt(0.8, 2, 'en') → "0.80". */
export function fmt(v: number, d = 2, locale = 'pt-BR') {
  NF[`${locale}:${d}`] ??= new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d })
  return NF[`${locale}:${d}`]!.format(v)
}
/** Signed delta: +0,16 / −0,05 / 0,00 (pt-BR) · +0.16 (en). */
export const fmtDelta = (d: number, locale = 'pt-BR') => (d > 0 ? '+' : d < 0 ? '−' : '') + fmt(Math.abs(d), 2, locale)

export const config = (key: ConfigKey) => CONFIGS.find((c) => c.key === key)
export const metricValue = (cfg: ConfigKey, metric: MetricKey) => config(cfg)!.m[metric] // CONFIGS cobre todo ConfigKey
/** Difference vs. the baseline config, rounded to 2 decimals. */
export const delta = (cfg: ConfigKey, metric: MetricKey) =>
  Math.round((metricValue(cfg, metric) - metricValue(BASELINE, metric)) * 100) / 100
export const passes = (c: GoldenCase, cfg: ConfigKey, k = CONTEXT_K) => c.rank[cfg] <= k
export const passCount = (cfg: ConfigKey, cases: GoldenCase[] = GOLDEN) => cases.filter((c) => passes(c, cfg)).length
export function gate(cfg: ConfigKey) {
  const value = metricValue(cfg, GATE.metric)
  return { value, min: GATE.min, ok: value >= GATE.min }
}

/** Grouped bar chart geometry (groups = configs, bars = metrics), in SVG px. */
export function chartLayout({
  W = 940,
  H = 450,
  padL = 64,
  padR = 0,
  padT = 34,
  padB = 52,
  barW = 44,
  gap = 10,
}: Partial<ChartOptions> = {}): ChartLayout {
  const plotW = W - padL - padR,
    plotH = H - padT - padB
  const slot = plotW / CONFIGS.length
  const groupW = METRICS.length * barW + (METRICS.length - 1) * gap
  const y = (v: number) => padT + plotH * (1 - v)
  const x = (gi: number, mi: number) => padL + slot * gi + (slot - groupW) / 2 + mi * (barW + gap)
  return { W, H, padL, padR, padT, padB, barW, plotW, plotH, slot, groupW, base: y(0), y, x }
}

/** Bar outline with rounded top corners only. */
export function barPath(x: number, w: number, base: number, hgt: number, r = 6) {
  if (hgt <= 0.5) return `M${x} ${base}H${x + w}V${base}H${x}Z`
  const rr = Math.min(r, hgt, w / 2),
    top = base - hgt
  return `M${x} ${base}V${top + rr}Q${x} ${top} ${x + rr} ${top}H${x + w - rr}Q${x + w} ${top} ${x + w} ${top + rr}V${base}Z`
}
