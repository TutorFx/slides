/* =============================================================================
   Pure logic (node-testable)
   wordpiece(text) · lexTerms(text) · stem(word) · embed(text, dims) · buildIndex(docs)
   ============================================================================= */

/** WordPiece piece. s/e = char span of the piece in the text, ws/we = span of its whole word, w = word index
 *  (all -1 for [CLS]/[SEP]). */
export interface WordPiece {
  t: string
  id: number
  kind: 'special' | 'word' | 'cont' | 'punct'
  s: number
  e: number
  ws: number
  we: number
  w: number
}
interface LexTermBase {
  raw: string
  w: string
  s: number
  e: number
}
/** Stopword (no stem) */
export interface LexStop extends LexTermBase {
  stop: true
  stem: null
}
/** Indexed term */
export interface LexWord extends LexTermBase {
  stop: false
  stem: string
}
/** One term of the BM25 analysis chain (s/e = char span in the original text). */
export type LexTerm = LexStop | LexWord
export interface CorpusDoc {
  id: string
  text: string
}
export interface Posting {
  doc: string
  tf: number
}
export interface InvertedIndex {
  N: number
  avgdl: number
  lengths: Record<string, number>
  terms: Map<string, Posting[]>
  df: (term: string) => number
  idf: (term: string) => number
}
export interface Neighbor extends CorpusDoc {
  cos: number
}
export interface Example {
  key: string // rótulo do chip: chave rag.indexing.examples.<key> (i18n, no componente)
  label: string // rótulo em pt-BR (referência)
  text: string
}

/** FNV-1a, 32 bits. */
export function hash(str: string) {
  let x = 2166136261
  for (let i = 0; i < str.length; i++) {
    x ^= str.charCodeAt(i)
    x = Math.imul(x, 16777619)
  }
  return x >>> 0
}

const strip = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '')

/** Portuguese stopwords, already lowercase and without accents. */
export const STOPWORDS = new Set(
  strip(
    'a o as os ao aos à às de da do das dos e é em no na nos nas num numa um uma uns umas ' +
      'para pra por pelo pela pelos pelas com sem que se ou mas meu minha meus minhas seu sua seus suas ' +
      'não até após como mais foi ser ter eu me te lhe isso isto esse essa este esta já só também ' +
      'entre sobre quando onde porque pois ele ela eles elas nós você vocês lá aqui há tem',
  ).split(' '),
)

/* ---------------------------------------------------------------- WordPiece
   Simulated, WordPiece-like: lowercase, frequent words stay whole, rare/long words
   become a head + "##" continuation pieces, long numbers split in 2-digit pieces.  */

const VOCAB = new Set(
  (
    'a o as os ao aos à às de da do das dos e é em no na nos nas num numa um uma uns umas para pra por pelo pela ' +
    'com sem que se ou mas meu minha seu sua não até após como mais foi ser ter eu me já só também quando onde porque ' +
    'pedido pedidos dia dias úteis prazo entrega produto produtos compra compras erro conta senha login token api ' +
    'dinheiro volta quero veio troca defeito valor sistema cliente preço hoje semana mês ano horas problema ajuda ' +
    'chegou recebi ainda nunca sempre preciso consigo fazer site app email loja frete cartão pix boleto nota fiscal ' +
    'código número via data item modelo tempo envio garantia acesso usuário'
  ).split(' '),
)

// bert-base ids for single punctuation characters and digits ([CLS]=101, [SEP]=102)
const CHAR_ID: Record<string, number> = {
  '!': 999,
  '"': 1000,
  '#': 1001,
  $: 1002,
  '%': 1003,
  '&': 1004,
  "'": 1005,
  '(': 1006,
  ')': 1007,
  '*': 1008,
  '+': 1009,
  ',': 1010,
  '-': 1011,
  '.': 1012,
  '/': 1013,
  ':': 1024,
  ';': 1025,
  '<': 1026,
  '=': 1027,
  '>': 1028,
  '?': 1029,
  '@': 1030,
}

function tokenId(t: string): number {
  if (t in CHAR_ID) return CHAR_ID[t]!
  if (/^\d$/.test(t)) return 1014 + +t
  return VOCAB.has(t) ? 1997 + (hash(t) % 8000) : 10000 + (hash(t) % 19700)
}

/** Splits s in pieces of n chars; a 1-char tail is merged into the previous piece. */
function chunk(s: string, n: number) {
  const r: string[] = []
  for (let i = 0; i < s.length; i += n) r.push(s.slice(i, i + n))
  if (r.length > 1 && r[r.length - 1]!.length === 1) {
    const tail = r.pop()!
    r[r.length - 1] += tail
  }
  return r
}

function splitWord(w: string): string[] {
  if (VOCAB.has(w) || !/[\p{L}\p{N}]/u.test(w)) return [w]
  const out: string[] = []
  ;(w.match(/\p{L}+|\p{N}+/gu) || [w]).forEach((run) => {
    if (/^\p{N}/u.test(run)) out.push(...(run.length <= 3 ? [run] : chunk(run, 2)))
    else if (run.length <= 4) out.push(run)
    else {
      const head = run.slice(0, Math.min(8, Math.ceil(run.length * 0.55)))
      out.push(head, ...chunk(run.slice(head.length), 4))
    }
  })
  return out
}

/**
 * WordPiece-like tokenization.
 * Returns [{ t, id, kind: 'special'|'word'|'cont'|'punct', s, e, ws, we, w }]
 * s/e = char span of the piece in `text`, ws/we = span of its whole word, w = word index.
 */
export function wordpiece(text: string): WordPiece[] {
  const out: WordPiece[] = [{ t: '[CLS]', id: 101, kind: 'special', s: -1, e: -1, ws: -1, we: -1, w: -1 }]
  const re = /[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu
  let m: RegExpExecArray | null,
    wi = 0
  while ((m = re.exec(text))) {
    const word = m[0].toLowerCase(),
      ws = m.index,
      we = ws + m[0].length
    const punct = !/[\p{L}\p{N}]/u.test(word)
    let off = 0
    splitWord(word).forEach((p, k) => {
      const t = k ? '##' + p : p
      const s = Math.min(ws + off, we),
        e = Math.min(ws + off + p.length, we)
      out.push({ t, id: tokenId(t), kind: k ? 'cont' : punct ? 'punct' : 'word', s, e, ws, we, w: wi })
      off += p.length
    })
    wi++
  }
  out.push({ t: '[SEP]', id: 102, kind: 'special', s: -1, e: -1, ws: -1, we: -1, w: -1 })
  return out
}

/* ------------------------------------------------------------- lexical lane */

/** Light Portuguese stemmer (RSLP-inspired): plural → suffix → final vowel. Codes/numbers untouched. */
export function stem(w: string): string {
  if (/[0-9-]/.test(w) || w.length <= 3) return w
  let s = w
  if (/[oa]es$/.test(s)) s = s.slice(0, -3) + 'ao'
  else if (s.endsWith('ais') && s.length > 4) s = s.slice(0, -3) + 'al'
  else if (s.endsWith('eis') && s.length > 4) s = s.slice(0, -3) + 'il'
  else if (s.endsWith('ns')) s = s.slice(0, -2) + 'm'
  else if (/[rsz]es$/.test(s) && s.length > 5) s = s.slice(0, -2)
  else if (/[^su]s$/.test(s)) s = s.slice(0, -1)
  const rules: [RegExp, number][] = [
    [/[ai]mento$/, 4],
    [/mente$/, 4],
    [/[aiu]?cao$/, 3],
    [/idade$/, 3],
    [/(ismo|ista)$/, 3],
    [/[ai]vel$/, 3],
    [/(ado|ada|ido|ida)$/, 4],
    [/(ar|er|ir)$/, 3],
  ]
  for (const [re, min] of rules) {
    const m = s.match(re)
    if (m && s.length - m[0].length >= min) {
      s = s.slice(0, -m[0].length)
      break
    }
  }
  if (/[aeo]$/.test(s) && !s.endsWith('ao') && s.length - 1 >= 3) s = s.slice(0, -1) // keep "-ão" words (cartão)
  return s
}

/**
 * BM25 analysis chain: lowercase + strip accents → split (keeps codes like "a-4521") → stopwords → stem.
 * Returns [{ raw, w, stop, stem, s, e }] (s/e = char span in the original text).
 */
export function lexTerms(text: string): LexTerm[] {
  let norm = ''
  const map: number[] = []
  for (let i = 0; i < text.length;) {
    const ch = String.fromCodePoint(text.codePointAt(i)!) // i < length
    const n = strip(ch.toLowerCase())
    for (let k = 0; k < n.length; k++) {
      norm += n[k]
      map.push(i)
    }
    i += ch.length
  }
  map.push(text.length)
  const out: LexTerm[] = []
  const re = /[a-z0-9]+(?:-[a-z0-9]+)*/g
  let m: RegExpExecArray | null
  while ((m = re.exec(norm))) {
    // map tem uma entrada por char de norm, mais o fim: os dois índices existem
    const w = m[0],
      s = map[m.index]!,
      e = map[m.index + w.length]!
    const stop = STOPWORDS.has(w)
    out.push(
      stop
        ? { raw: text.slice(s, e), w, stop, stem: null, s, e }
        : { raw: text.slice(s, e), w, stop, stem: stem(w), s, e },
    )
  }
  return out
}

/* ------------------------------------------------------------ dense lane
   Simulated embedding: each word activates "concept" directions (so synonyms land
   close together) plus a small hashed direction per subword token. Deterministic.   */

const CONCEPTS: Record<string, string> = {
  dinheiro:
    'reembolso:1.2 reembolsos:1.2 reembolsar:1.2 estorno:1.2 estornar:1.2 devolucao:1 devolver:1 dinheiro:1 ' +
    'volta:.8 valor:.5 pagamento:.5 pagar:.5 pago:.4 cobranca:.6 cobrado:.6 credito:.5 compra:.3 cancelamento:.5 ' +
    'cancelar:.5 pix:.5 cartao:.4 boleto:.5 preco:.4 fatura:.5',
  pedido:
    'pedido:.55 pedidos:.55 entrega:.9 entregar:.9 rastreio:1 rastrear:1 rastreamento:1 frete:.9 envio:.9 ' +
    'enviado:.8 chegou:.6 chegar:.6 encomenda:.9 compra:.4 compras:.4',
  prazo: 'prazo:1 dias:.35 dia:.35 uteis:.3 horas:.4 semana:.4 data:.4',
  defeito:
    'troca:.9 trocar:.9 defeito:1 defeituoso:1 quebrado:.85 quebrada:.85 quebrou:.85 danificado:.9 estragado:.9 ' +
    'garantia:.8 produto:.35 produtos:.35',
  tecnico:
    'erro:1 falha:.9 api:1 504:.8 500:.8 timeout:1 gateway:.8 servidor:.8 integracao:.8 endpoint:.9 bug:.9 ' +
    'sistema:.6 checkout:.5 oauth2:.5 oauth:.5 sku:.2 pagamento:.2',
  acesso:
    'senha:1 login:1 conta:.7 acesso:.9 acessar:.9 entrar:.8 bloqueada:.9 bloqueio:.9 autenticacao:.9 ' +
    'token:.8 oauth2:.9 oauth:.9 usuario:.6',
  item: 'produto:.6 produtos:.6 sku:.8 item:.6 modelo:.4',
}
const LEX = new Map<string, [concept: string, weight: number][]>()
for (const [c, list] of Object.entries(CONCEPTS)) {
  for (const it of list.split(' ')) {
    const [w = '', wt] = it.split(':')
    if (!LEX.has(w)) LEX.set(w, [])
    LEX.get(w)!.push([c, Number(wt)])
  }
}
const TOKEN_W = 0.3

const vecCache = new Map<string, Float32Array>()
/** Deterministic pseudo-random unit vector for a key (mulberry32 seeded by hash). */
function unitVec(key: string, dims: number): Float32Array {
  const ck = key + '|' + dims
  let v = vecCache.get(ck)
  if (v) return v
  v = new Float32Array(dims)
  let seed = hash(key) | 0,
    n = 0
  for (let i = 0; i < dims; i++) {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), seed | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    const x = (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1
    v[i] = x
    n += x * x
  }
  n = Math.sqrt(n)
  for (let i = 0; i < dims; i++) v[i] = v[i]! / n
  if (vecCache.size > 5000) vecCache.clear()
  vecCache.set(ck, v)
  return v
}

/** Simulated sentence embedding (unit length, Float32Array of `dims`). Zero vector for empty text. */
export function embed(text: string, dims = 768): Float32Array {
  const v = new Float32Array(dims)
  const add = (u: Float32Array, k: number) => {
    for (let i = 0; i < dims; i++) v[i] = v[i]! + u[i]! * k
  }
  const cw: Record<string, number> = {}
  for (const t of lexTerms(text)) for (const [c, k] of LEX.get(t.w) || []) cw[c] = (cw[c] || 0) + k
  for (const c in cw) add(unitVec('concept:' + c, dims), Math.min(cw[c]!, 1.6))
  for (const p of wordpiece(text)) if (p.kind !== 'special') add(unitVec('tok:' + p.t, dims), TOKEN_W)
  let n = 0
  for (let i = 0; i < dims; i++) n += v[i]! * v[i]!
  if (n > 0) {
    n = Math.sqrt(n)
    for (let i = 0; i < dims; i++) v[i] = v[i]! / n
  }
  return v
}

export function cosine(a: ArrayLike<number>, b: ArrayLike<number>) {
  let d = 0,
    na = 0,
    nb = 0
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!,
      y = b[i]!
    d += x * y
    na += x * x
    nb += y * y
  }
  return na && nb ? d / Math.sqrt(na * nb) : 0
}

/* ------------------------------------------------------------ inverted index */

/** Tiny corpus already in the index; the chunk being typed becomes d5. */
export const CORPUS: CorpusDoc[] = [
  { id: 'd1', text: 'Devolução do dinheiro da compra' },
  { id: 'd2', text: 'Rastreio e prazo do pedido' },
  { id: 'd3', text: 'Erro 504 na API de pagamento' },
  { id: 'd4', text: 'Troca de produto em até 30 dias' },
]

/**
 * Builds an inverted index. docs: [{id, text}] or [string] (ids d1, d2, …).
 * Returns { N, avgdl, lengths, terms: Map(term → [{doc, tf}]), df(term), idf(term) } — idf as in BM25.
 */
export function buildIndex(docs: (CorpusDoc | string)[]): InvertedIndex {
  const terms = new Map<string, Posting[]>(),
    lengths: Record<string, number> = {}
  docs.forEach((d, i) => {
    const id = typeof d === 'string' ? 'd' + (i + 1) : d.id
    const ts = lexTerms(typeof d === 'string' ? d : d.text)
      .filter((t): t is LexWord => !t.stop)
      .map((t) => t.stem)
    lengths[id] = ts.length
    const tf = new Map<string, number>()
    ts.forEach((t) => tf.set(t, (tf.get(t) || 0) + 1))
    for (const [t, n] of tf) {
      if (!terms.has(t)) terms.set(t, [])
      terms.get(t)!.push({ doc: id, tf: n })
    }
  })
  const N = docs.length
  const avgdl = N ? Object.values(lengths).reduce((a, b) => a + b, 0) / N : 0
  const df = (t: string) => terms.get(t)?.length || 0
  const idf = (t: string) => Math.log(1 + (N - df(t) + 0.5) / (df(t) + 0.5))
  return { N, avgdl, lengths, terms, df, idf }
}

let DOC_VECS: Float32Array[] | null = null
/** Corpus docs ranked by (simulated) cosine similarity to `text` (pass `q` to reuse its embedding). */
export function neighbors(text: string, k = 3, q = embed(text)): Neighbor[] {
  const vecs = (DOC_VECS ||= CORPUS.map((d) => embed(d.text)))
  return CORPUS.map((d, i) => ({ ...d, cos: cosine(q, vecs[i]!) }))
    .sort((a, b) => b.cos - a.cos)
    .slice(0, k)
}

/* ------------------------------------------------------------ slide data */

export const EXAMPLES: Example[] = [
  { key: 'original', label: 'Original', text: 'Reembolso do pedido #A-4521 em até 7 dias úteis' },
  { key: 'codes', label: 'Siglas e códigos', text: 'Erro 504 na API OAuth2 do SKU TX-900' },
  { key: 'chat', label: 'Conversacional', text: 'quero meu dinheiro de volta, o produto veio quebrado' },
]
export const HEAT = 64 // cells shown (of 768 dims)
export const HEAT_SCALE = 2.4 / Math.sqrt(768) // |value| that maps to full color
export const MAX_ROWS = 6
