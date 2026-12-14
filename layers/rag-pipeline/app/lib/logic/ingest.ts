/* Demo · Ingestão — pure chunking logic (no DOM). Unit of size/overlap: PALAVRAS (words). */
// ---------------------------------------------------------------- types
export interface DocSection {
  title: string
  text: string
}
/** Index range [start, end) over the word list. */
export interface Range {
  start: number
  end: number
}
export interface Word {
  t: string
  sent: number
  sec: number
}
export interface Sentence extends Range {
  sec: number
}
export interface Section extends Range {
  title: string
}
export interface AnalyzedDoc {
  words: Word[]
  sentences: Sentence[]
  sections: Section[]
  n: number
}
export type Chunk = Range
export type Strategy = 'fixed' | 'sentence' | 'section'
export type Chunker = (doc: AnalyzedDoc, size: number, overlap?: number) => Chunk[]
export interface Cut {
  k: number
  pos: number
  mid: boolean
  broken: boolean
}
export interface ChunkStats {
  count: number
  avg: number
  redundancy: number
  cut: number
  sentences: number
  cuts: Cut[]
}

// ---------------------------------------------------------------- data
export const DOC: DocSection[] = [
  {
    title: 'Prazos',
    text: 'O cliente pode pedir o reembolso em até sete dias corridos após a compra. Nesse período, a devolução é integral e não exige justificativa. Entre o oitavo e o trigésimo dia, o pedido ainda é aceito, mas passa por uma análise e tem taxa administrativa de 5%. Depois disso, não há reembolso. Aprovado o pedido, o estorno no cartão de crédito pode levar até duas faturas para aparecer, e o Pix é devolvido em até um dia útil.',
  },
  {
    title: 'Canais de atendimento',
    text: 'A solicitação pode ser feita pelo aplicativo, no menu Meus pedidos, ou pelo chat do site, ambos disponíveis 24 horas. Também é possível ligar para a central, de segunda a sexta, das 8h às 20h. Todo pedido gera um protocolo enviado por e-mail. Guarde esse número. Sem ele, a equipe não consegue localizar a solicitação.',
  },
  {
    title: 'Exceções',
    text: 'Produtos digitais já baixados ou acessados não podem ser reembolsados. Itens personalizados também ficam de fora, salvo defeito de fabricação comprovado por foto ou laudo técnico. Cupons e créditos promocionais usados na compra não voltam em dinheiro: retornam para a carteira do cliente com a validade original. Brindes não têm valor de reembolso. Assinaturas anuais são reembolsadas de forma proporcional aos meses não usados. Em caso de dúvida, vale a regra mais favorável ao consumidor.',
  },
]

// ---------------------------------------------------------- pure logic

/** Splits the parsed document into words, sentences and sections (index ranges, end exclusive). */
export function analyze(sections: DocSection[] = DOC): AnalyzedDoc {
  const words: Word[] = [],
    sentences: Sentence[] = [],
    secs: Section[] = []
  sections.forEach((sec, si) => {
    const s0 = words.length
    for (const st of sec.text.trim().split(/(?<=[.!?])\s+/)) {
      const a = words.length
      for (const t of st.split(/\s+/).filter(Boolean)) words.push({ t, sent: sentences.length, sec: si })
      if (words.length > a) sentences.push({ start: a, end: words.length, sec: si })
    }
    secs.push({ title: sec.title, start: s0, end: words.length })
  })
  return { words, sentences, sections: secs, n: words.length }
}

const clampOverlap = (size: number, overlap: number) => Math.max(0, Math.min(Math.floor(overlap) || 0, size - 1))

/** Tamanho fixo: windows of `size` words, stepping `size - overlap`, blind to sentences and sections. */
export function chunkFixed(doc: AnalyzedDoc | number, size: number, overlap = 0): Chunk[] {
  const n = typeof doc === 'number' ? doc : doc.n
  size = Math.max(1, Math.floor(size))
  const stride = size - clampOverlap(size, overlap),
    out: Chunk[] = []
  for (let s = 0; s < n; s += stride) {
    out.push({ start: s, end: Math.min(s + size, n) })
    if (s + size >= n) break
  }
  return out
}

/**
 * Packs whole sentences (contiguous {start,end} ranges) into chunks of at most `size` words.
 * Overlap = the trailing whole sentences of the previous chunk that fit in `overlap` words
 * (and still leave room for the next sentence). A single sentence longer than `size` stays whole.
 */
export function packSentences(sents: Range[], size: number, overlap = 0): Chunk[] {
  size = Math.max(1, Math.floor(size))
  overlap = clampOverlap(size, overlap)
  const len = (i: number) => sents[i]!.end - sents[i]!.start
  const out: Chunk[] = []
  let cur: number[] = [],
    total = 0
  // emit() só roda com cur não vazio: índices válidos de sents
  const emit = () => out.push({ start: sents[cur[0]!]!.start, end: sents[cur[cur.length - 1]!]!.end })
  for (let i = 0; i < sents.length; i++) {
    const li = len(i)
    if (cur.length && total + li > size) {
      emit()
      while (cur.length && (total > overlap || total + li > size)) total -= len(cur.shift()!)
    }
    cur.push(i)
    total += li
  }
  if (cur.length) emit()
  return out
}

/** Por sentença: whole sentences up to `size`, ignoring section boundaries. */
export function chunkBySentence(doc: AnalyzedDoc, size: number, overlap = 0): Chunk[] {
  return packSentences(doc.sentences, size, overlap)
}

/** Por seção: split at headings first; sections longer than `size` are sub-split by sentence. */
export function chunkBySection(doc: AnalyzedDoc, size: number, overlap = 0): Chunk[] {
  return doc.sections.flatMap((sec) =>
    packSentences(
      doc.sentences.filter((s) => s.start >= sec.start && s.end <= sec.end),
      size,
      overlap,
    ),
  )
}

export const STRATEGIES: Record<Strategy, Chunker> = {
  fixed: chunkFixed,
  sentence: chunkBySentence,
  section: chunkBySection,
}

/**
 * Stats for a chunking. `cut` = sentences that no single chunk contains whole.
 * `cuts` = the end of every chunk but the last, flagged `broken` when it splits a cut sentence.
 */
export function chunkStats(doc: AnalyzedDoc, chunks: Chunk[]): ChunkStats {
  const total = chunks.reduce((a, c) => a + (c.end - c.start), 0)
  const whole = (s: Range) => chunks.some((c) => c.start <= s.start && c.end >= s.end)
  const broken = new Set(doc.sentences.filter((s) => !whole(s)))
  const cuts = chunks.slice(0, -1).map((c, k) => {
    const s = doc.sentences.find((x) => x.start < c.end && c.end < x.end)
    return { k, pos: c.end, mid: !!s, broken: !!s && broken.has(s) }
  })
  return {
    count: chunks.length,
    avg: chunks.length ? total / chunks.length : 0,
    redundancy: doc.n ? (total - doc.n) / doc.n : 0,
    cut: broken.size,
    sentences: doc.sentences.length,
    cuts,
  }
}

// ------------------------------------------------------ slide copy
// Textos da interface: chaves de i18n (rag.ingest.* em i18n/locales/<idioma>/ingest.json), traduzidas pelo componente.
export const MODES: { id: Strategy; label: string }[] = [
  { id: 'fixed', label: 'rag.ingest.mode.fixed' },
  { id: 'sentence', label: 'rag.ingest.mode.sentence' },
  { id: 'section', label: 'rag.ingest.mode.section' },
]
/** Descrição da estratégia: chave de i18n + parâmetros (s = tamanho, o = overlap). */
export interface DescMsg {
  key: string
  params: { s: number; o: number }
}
export const DESC: Record<Strategy, (size: number, overlap: number) => DescMsg> = {
  fixed: (s, o) => ({ key: o ? 'rag.ingest.desc.fixed' : 'rag.ingest.desc.fixedNoOv', params: { s, o } }),
  sentence: (s, o) => ({ key: o ? 'rag.ingest.desc.sentence' : 'rag.ingest.desc.sentenceNoOv', params: { s, o } }),
  section: (s, o) => ({ key: 'rag.ingest.desc.section', params: { s, o } }),
}
