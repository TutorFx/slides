/* Demo · Parse — pure logic (no DOM): page data, rule-based layout parser,
   JSON / Markdown serializers and display-token helpers. */

/* ------------------------------------------------------------------- types */
interface LineBase {
  y: number
  size: number
  lh: number
  weight?: number
  justify?: boolean
}
/** Running header/footer line: runs joined with " · ", optional rule below/above. */
export interface RunsLine extends LineBase {
  runs: string[]
  rule?: 'below' | 'above'
  text?: undefined
  cells?: undefined
}
/** Table row. */
export interface CellsLine extends LineBase {
  cells: string[]
  text?: undefined
  runs?: undefined
  rule?: undefined
}
/** Plain text line (heading, paragraph line, bullet). */
export interface TextLine extends LineBase {
  text: string
  runs?: undefined
  cells?: undefined
  rule?: undefined
}
export type PageLine = RunsLine | CellsLine | TextLine
export interface Page {
  source: string
  page: number
  pages: number
  width: number
  height: number
  lines: PageLine[]
}

/** A dehyphenation fix: "reem-" + "bolso" → "reembolso". at = char offset in the joined text, line = index in the
 *  joined line list; lines = [page line of the head, page line of the tail] (only on parsed blocks). */
export interface HyphenFix {
  at: number
  head: string
  tail: string
  word: string
  line: number
}
export interface ParagraphFix extends HyphenFix {
  lines: [number, number]
}

export interface HeadingBlock {
  type: 'heading'
  level: number
  text: string
  src: number[]
  fixes?: undefined
}
export interface ParagraphBlock {
  type: 'paragraph'
  text: string
  fixes: ParagraphFix[]
  src: number[]
}
export interface TableBlock {
  type: 'table'
  header: string[]
  rows: string[][]
  src: number[]
  fixes?: undefined
}
export interface ListBlock {
  type: 'list'
  items: string[]
  src: number[]
  fixes?: undefined
}
export type Block = HeadingBlock | ParagraphBlock | TableBlock | ListBlock
export type BlockType = Block['type']

export type ZoneType = 'header' | 'footer'
export type NoiseType = ZoneType | 'hyphenation'
export interface NoiseItem {
  type: ZoneType
  text: string
  src: number[]
}
export interface ParseResult {
  source: string
  page: number
  section: string | null
  noise_removed: NoiseType[]
  blocks: Block[]
  noise: NoiseItem[]
}
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never
export type JsonBlock = DistributiveOmit<Block, 'src' | 'fixes'>
export interface ParseJSON {
  source: string
  page: number
  section: string | null
  noise_removed: NoiseType[]
  blocks: JsonBlock[]
}

/** Display token [css class, text]. */
export type Tok = [cls: string, text: string]
export interface JsonLine {
  k?: string
  ind: number
  toks: Tok[]
}
export type MdKind = 'fm' | 'blank' | 'h' | 'p' | 'li' | 'th' | 'sep' | 'tr'
export interface MdLine {
  k?: string
  kind: MdKind
  text: string
}
// os `?: undefined` deixam o template testar `sg.fix` / `sg.hy2 != null` direto (narrowing por propriedade)
export type ParagraphSeg = { t: string; fix?: undefined } | { fix: ParagraphFix; t?: undefined }

export interface LineStyle {
  top: string
  fontSize: string
  lineHeight: string
  fontWeight: string
  height?: string
}
export type TextSeg =
  | { t: string; hy1?: undefined; hy2?: undefined }
  | { hy2: string; t?: undefined; hy1?: undefined }
  | { hy1: string; t?: undefined; hy2?: undefined }
// campos ausentes como `?: undefined`: o template (v-for + v-else no mesmo elemento) lê L.segs sem narrowing
export type LineView =
  | { kind: 'runs' | 'row'; cls: string; style: LineStyle; items: string[]; text?: undefined; segs?: undefined }
  | { kind: 'bul' | 'hd'; cls: string; style: LineStyle; text: string; items?: undefined; segs?: undefined }
  | { kind: 'text'; cls: string; style: LineStyle; segs: TextSeg[]; items?: undefined; text?: undefined }

/* ------------------------------------------------------------------- data
   Coordinates are px on a 512×724 page (A4 proportion).                    */
export const PAGE: Page = {
  source: 'manual_cliente_v3.2.pdf',
  page: 4,
  pages: 18,
  width: 512,
  height: 724,
  lines: [
    { y: 30, size: 14, lh: 18, runs: ['Manual do Cliente v3.2', 'pág. 4'], rule: 'below' },
    { y: 100, size: 24, lh: 32, weight: 500, text: '2. Política de Reembolso' },
    { y: 170, size: 17, lh: 28, justify: true, text: 'Em caso de desistência, o cliente pode pedir o reem-' },
    { y: 198, size: 17, lh: 28, justify: true, text: 'bolso em até 7 dias corridos após a compra, pelo' },
    { y: 226, size: 17, lh: 28, text: 'app ou pelo site, sem nenhum custo.' },
    { y: 298, size: 16, lh: 40, cells: ['Prazo', 'Canal', 'Taxa'] },
    { y: 338, size: 16, lh: 40, cells: ['7 dias', 'App/Site', '0%'] },
    { y: 378, size: 16, lh: 40, cells: ['30 dias', 'Suporte', '5%'] },
    { y: 462, size: 17, lh: 30, text: '• Produtos digitais: sem reembolso' },
    { y: 492, size: 17, lh: 30, text: '• Cupons não são restituídos' },
    { y: 668, size: 14, lh: 18, runs: ['Confidencial · ACME S.A.', '4 / 18'], rule: 'above' },
  ],
}

/* ------------------------------------------------------------ pure logic */
export const BULLET = /^[•▪◦‣–-]\s+/u
const NUMBERED = /^(\d+(?:\.\d+)*)\.?\s+(.+)$/u
const HYPH_END = /(\p{L}+)-$/u
const LOWER_START = /^(\p{Ll}+)/u

/** Plain text of one extracted line (runs joined with " · ", cells with " | "). */
export const lineText = (l: PageLine): string => (l.cells ? l.cells.join(' | ') : l.runs ? l.runs.join(' · ') : l.text)

/** Joins wrapped lines; "reem-" + "bolso…" becomes "reembolso…". */
export function dehyphenate(lines: string[]): { text: string; fixes: HyphenFix[] } {
  let text = ''
  const fixes: HyphenFix[] = []
  lines.forEach((raw, j) => {
    const t = raw.trim()
    if (j === 0) {
      text = t
      return
    }
    const a = text.match(HYPH_END),
      b = t.match(LOWER_START)
    if (a && b) {
      // grupos 1 sempre casam quando a regex casa
      fixes.push({ at: text.length - a[0].length, head: a[1]!, tail: b[1]!, word: a[1]! + b[1]!, line: j })
      text = text.slice(0, -1) + t
    } else text += ' ' + t
  })
  return { text, fixes }
}

const mode = <T>(xs: T[]): T | undefined => {
  const c = new Map<T, number>()
  let best = xs[0],
    n = 0
  for (const x of xs) {
    const k = (c.get(x) || 0) + 1
    c.set(x, k)
    if (k > n) {
      n = k
      best = x
    }
  }
  return best
}

/**
 * Rule-based layout parser. Running header/footer = lines in the top 8% /
 * bottom 10% of the page; heading = font ≥ 1.25× body (numbering → section
 * and level); table = rows of cells; list = bullet lines; paragraph =
 * consecutive body lines (dehyphenated). `src` = indices of source lines.
 */
export function parsePage(page: Page): ParseResult {
  const L = page.lines
  // sem linhas de texto não há corpo: NaN faz toda comparação de tamanho dar false (como undefined no JS)
  const body = mode(L.filter((l) => l.text).map((l) => l.size)) ?? NaN
  const zone = (l: PageLine): ZoneType | null =>
    l.y < page.height * 0.08 ? 'header' : l.y > page.height * 0.9 ? 'footer' : null
  const blocks: Block[] = [],
    noise: NoiseItem[] = []
  let section: string | null = null
  for (let i = 0; i < L.length;) {
    const l = L[i]!,
      z = zone(l),
      t = lineText(l)
    if (z) {
      noise.push({ type: z, text: t, src: [i++] })
      continue
    }
    if (l.cells) {
      const src: number[] = []
      while (i < L.length && L[i]!.cells && !zone(L[i]!)) src.push(i++)
      const [header = [], ...rows] = src.map((j) => L[j]!.cells!) // src > 0 linhas, todas com cells
      blocks.push({ type: 'table', header, rows, src })
      continue
    }
    if (l.size >= body * 1.25) {
      const m = t.match(NUMBERED)
      if (m && section == null) section = m[1]!
      blocks.push({ type: 'heading', level: m ? m[1]!.split('.').length + 1 : 2, text: m ? m[2]! : t, src: [i++] })
      continue
    }
    if (BULLET.test(t)) {
      const src: number[] = []
      while (i < L.length && L[i]!.text && !zone(L[i]!) && BULLET.test(L[i]!.text!)) src.push(i++)
      blocks.push({ type: 'list', items: src.map((j) => L[j]!.text!.replace(BULLET, '')), src })
      continue
    }
    const src = [i++]
    while (i < L.length) {
      const n = L[i]!
      if (!n.text || zone(n) || n.size !== l.size || BULLET.test(n.text) || n.y - L[i - 1]!.y > l.size * 2) break
      src.push(i++)
    }
    const { text, fixes } = dehyphenate(src.map((j) => lineText(L[j]!)))
    blocks.push({
      type: 'paragraph',
      text,
      fixes: fixes.map((f) => ({ ...f, lines: [src[f.line - 1]!, src[f.line]!] })),
      src,
    })
  }
  const fixed = blocks.some((b) => b.fixes && b.fixes.length)
  return {
    source: page.source,
    page: page.page,
    section,
    noise_removed: [...noise.map((n) => n.type), ...(fixed ? ['hyphenation' as const] : [])],
    blocks,
    noise,
  }
}

/** The serializable result (what goes to the next stage). */
export function toJSON(r: ParseResult): ParseJSON {
  return {
    source: r.source,
    page: r.page,
    section: r.section,
    noise_removed: r.noise_removed,
    blocks: r.blocks.map(({ src: _src, fixes: _fixes, ...b }) => b),
  }
}

const tk = (cls: string, text: string): Tok => [cls, text]
function valToks(v: unknown): Tok[] {
  if (Array.isArray(v))
    return [tk('p', '['), ...v.flatMap((x: unknown, i) => [...(i ? [tk('p', ', ')] : []), ...valToks(x)]), tk('p', ']')]
  if (v && typeof v === 'object') {
    return [
      tk('p', '{ '),
      ...Object.entries(v).flatMap(([k, x], i) => [
        ...(i ? [tk('p', ', ')] : []),
        tk('k', JSON.stringify(k)),
        tk('p', ': '),
        ...valToks(x),
      ]),
      tk('p', ' }'),
    ]
  }
  return typeof v === 'number' ? [tk('n', String(v))] : [tk('s', JSON.stringify(v))]
}
const tlen = (toks: Tok[]) => toks.reduce((n, t) => n + t[1].length, 0)

/** Compact pretty JSON as display lines: { k (block key), ind, toks: [[cls, text]] }. */
export function jsonLines(r: ParseResult, width = 76): JsonLine[] {
  const doc = toJSON(r)
  const out: JsonLine[] = [{ ind: 0, toks: [tk('p', '{')] }]
  for (const key of ['source', 'page', 'section', 'noise_removed'] as const) {
    out.push({
      k: 'meta',
      ind: 2,
      toks: [tk('k', JSON.stringify(key)), tk('p', ': '), ...valToks(doc[key]), tk('p', ',')],
    })
  }
  out.push({ ind: 2, toks: [tk('k', '"blocks"'), tk('p', ': [')] })
  doc.blocks.forEach((b, i) => {
    const k = 'b' + i,
      end = i < doc.blocks.length - 1 ? ',' : ''
    const one = [...valToks(b), tk('p', end)]
    if (4 + tlen(one) <= width) {
      out.push({ k, ind: 4, toks: one })
      return
    }
    const ents = Object.entries(b)
    ents.forEach(([key, v], j) => {
      out.push({
        k,
        ind: j ? 6 : 4,
        toks: [
          ...(j ? [] : [tk('p', '{ ')]),
          tk('k', JSON.stringify(key)),
          tk('p', ': '),
          ...valToks(v),
          tk('p', j < ents.length - 1 ? ',' : ' }' + end),
        ],
      })
    })
  })
  out.push({ ind: 2, toks: [tk('p', ']')] }, { ind: 0, toks: [tk('p', '}')] })
  return out
}
export const jsonText = (r: ParseResult) =>
  jsonLines(r)
    .map((l) => ' '.repeat(l.ind) + l.toks.map((t) => t[1]).join(''))
    .join('\n')

/** Markdown (with YAML front matter) as display lines: { k, kind, text }. */
export function markdownLines(r: ParseResult): MdLine[] {
  const out: MdLine[] = []
  const fm = (text: string) => out.push({ k: 'meta', kind: 'fm', text })
  fm('---')
  fm(`source: ${r.source}`)
  fm(`page: ${r.page}`)
  fm(`section: "${r.section}"`)
  fm(`noise_removed: [${r.noise_removed.join(', ')}]`)
  fm('---')
  r.blocks.forEach((b, i) => {
    const k = 'b' + i
    out.push({ kind: 'blank', text: '' })
    if (b.type === 'heading') out.push({ k, kind: 'h', text: `${'#'.repeat(b.level)} ${b.text}` })
    else if (b.type === 'paragraph') out.push({ k, kind: 'p', text: b.text })
    else if (b.type === 'list') b.items.forEach((it) => out.push({ k, kind: 'li', text: `- ${it}` }))
    else if (b.type === 'table') {
      const all = [b.header, ...b.rows]
      const w = b.header.map((_, c) => Math.max(3, ...all.map((row) => row[c]?.length ?? 0)))
      const row = (cells: string[]) => `| ${cells.map((c, j) => c.padEnd(w[j] ?? 0)).join(' | ')} |`
      out.push(
        { k, kind: 'th', text: row(b.header) },
        { k, kind: 'sep', text: `| ${w.map((n) => '-'.repeat(n)).join(' | ')} |` },
        ...b.rows.map((rw): MdLine => ({ k, kind: 'tr', text: row(rw) })),
      )
    }
  })
  return out
}
export const toMarkdown = (r: ParseResult) =>
  markdownLines(r)
    .map((l) => l.text)
    .join('\n') + '\n'

/* ------------------------------------------------------ display helpers */
/** Texto de UI como chave de i18n (rag.parse.*) + parâmetros; o componente traduz com t(). n = contagem (plural). */
export interface UiText {
  key: string
  params?: Record<string, number | string>
  n?: number
}
/** meta() em sintaxe de método (parâmetro bivariante): cada entrada recebe o bloco do próprio tipo, e
 *  TYPES[b.type].meta(b) continua chamável com um Block qualquer. label = chave de i18n. */
export interface TypeInfo {
  label: string
  icon: string
  cls: string
  meta(b: Block): UiText
}
export const TYPES: Record<BlockType, TypeInfo> = {
  heading: {
    label: 'rag.parse.type.heading',
    icon: 'title',
    cls: 'ty-title accent-blue',
    meta: (b: HeadingBlock) => ({ key: 'rag.parse.meta.level', params: { n: b.level } }),
  },
  paragraph: {
    label: 'rag.parse.type.paragraph',
    icon: 'notes',
    cls: 'ty-para',
    meta: (b: ParagraphBlock) => ({ key: 'rag.parse.meta.chars', params: { n: b.text.length }, n: b.text.length }),
  },
  table: {
    label: 'rag.parse.type.table',
    icon: 'table',
    cls: 'ty-table accent-yellow',
    meta: (b: TableBlock) => ({
      key: 'rag.parse.meta.table',
      params: { rows: b.rows.length, cols: b.header.length },
    }),
  },
  list: {
    label: 'rag.parse.type.list',
    icon: 'format_list_bulleted',
    cls: 'ty-list accent-green',
    meta: (b: ListBlock) => ({ key: 'rag.parse.meta.items', params: { n: b.items.length }, n: b.items.length }),
  },
}
/** rótulo (chave de i18n) de cada tipo de ruído removido */
export const NOISE_LABEL: Record<NoiseType, string> = {
  header: 'rag.parse.noise.header',
  footer: 'rag.parse.noise.footer',
  hyphenation: 'rag.parse.noise.hyphenation',
}
export const NOISE_KEY: Record<NoiseType, string> = { header: 'header', footer: 'footer', hyphenation: 'hyph' }
export const isNumCol = (rows: string[][], j: number) => rows.every((r) => /^\d+([.,]\d+)?\s?%?$/.test(r[j] ?? ''))

/** Syntax tokens [[cls, text]] of one Markdown display line. */
export function mdToks(l: MdLine): Tok[] {
  const t = l.text
  switch (l.kind) {
    case 'fm': {
      if (t === '---') return [['c', t]]
      const i = t.indexOf(': '),
        v = t.slice(i + 2)
      return [
        ['k', t.slice(0, i)],
        ['p', ': '],
        [/^\d+$/.test(v) ? 'n' : 's', v],
      ]
    }
    case 'h': {
      const m = t.match(/^(#+ )(.*)$/)!
      return [
        ['k', m[1]!],
        ['b', m[2]!],
      ]
    } // linhas 'h' sempre começam com "# "
    case 'li':
      return [
        ['k', '- '],
        ['', t.slice(2)],
      ]
    case 'th':
    case 'tr':
      return t
        .split(/(\|)/)
        .filter(Boolean)
        .map((x): Tok => (x === '|' ? ['c', x] : [l.kind === 'th' ? 'b' : '', x]))
    case 'sep':
      return [['c', t]]
    default:
      return [['', t]]
  }
}

/** Paragraph text split around its dehyphenation fixes: [{ t } | { fix }]. */
export function paragraphSegs(b: ParagraphBlock): ParagraphSeg[] {
  const out: ParagraphSeg[] = []
  let at = 0
  for (const f of b.fixes) {
    out.push({ t: b.text.slice(at, f.at) }, { fix: f })
    at = f.at + f.word.length
  }
  out.push({ t: b.text.slice(at) })
  return out
}

/**
 * How each extracted line is drawn on the page: { kind, cls, style, ... }.
 * kind: runs | row (cells) | bul | hd | text (segs: { t } | { hy2 } | { hy1 }).
 */
export function pageLineViews(page: Page, r: ParseResult): LineView[] {
  const fixHead = new Map<number, ParagraphFix>(),
    fixTail = new Map<number, ParagraphFix>()
  r.blocks.forEach((b) =>
    (b.fixes || []).forEach((f) => {
      fixHead.set(f.lines[0], f)
      fixTail.set(f.lines[1], f)
    }),
  )
  const firstCells = new Set(r.blocks.filter((b) => b.type === 'table').map((b) => b.src[0]))
  return page.lines.map((l, i): LineView => {
    const style: LineStyle = {
      top: l.y + 'px',
      fontSize: l.size + 'px',
      lineHeight: l.lh + 'px',
      fontWeight: String(l.weight || 400),
    }
    if (l.runs) return { kind: 'runs', cls: `pl runs ${l.rule || ''}`, style, items: l.runs }
    if (l.cells)
      return {
        kind: 'row',
        cls: 'pl row' + (firstCells.has(i) ? ' th' : ''),
        style: { ...style, height: l.lh + 'px' },
        items: l.cells,
      }
    if (BULLET.test(l.text)) return { kind: 'bul', cls: 'pl bul', style, text: l.text.replace(BULLET, '') }
    if (l.size >= 20) return { kind: 'hd', cls: 'pl hd', style, text: l.text }
    const fh = fixHead.get(i),
      ft = fixTail.get(i)
    let t = l.text
    const segs: TextSeg[] = []
    if (ft) {
      segs.push({ hy2: t.slice(0, ft.tail.length) })
      t = t.slice(ft.tail.length)
    }
    if (fh) segs.push({ t: t.slice(0, t.length - fh.head.length - 1) }, { hy1: fh.head })
    else segs.push({ t })
    return { kind: 'text', cls: 'pl' + (l.justify ? ' j' : ''), style, segs }
  })
}
