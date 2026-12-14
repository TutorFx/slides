<template>
  <primitive v-for="m in list" :key="m.name" :object="m.root" />
</template>

<script setup lang="ts">
// Modelos + animação (flutuação, pulso, hover, arrasto com inércia). Roda dentro do <TresCanvas>.
// Entradas, saídas e deslocamentos entre slides são CLIPS procedurais (lib/motion.ts): poses-chave por modelo e
// por sub-peça, vindas de deck.scene.motion (ou dos presets do core). layout() dispara os clips; o tick avalia.
import {
  Box3,
  CanvasTexture,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three'
import type { Material, Object3D, WebGLRenderer } from 'three'
import { DEF, EASE, FPS, PRESETS, bodyDur, clipDur, evalClip, get, layer, sample } from '../../lib/motion'
import type { Pivots, Pose } from '../../lib/motion'
import { RoomEnvironment } from '../../lib/RoomEnvironment170'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { useLoop, useTres } from '@tresjs/core'
import { W, H, U } from '../../lib/stage3d'
import type {
  DeckSceneApi,
  MotionClip,
  MotionIdle,
  MotionPartObject,
  ModelMotion,
  ResolvedDeckScene,
  SceneLayoutMap,
} from '../../../types/deck'

type ClipKind = 'enter' | 'exit' | 'move'
/** posição/tamanho da base do layout (x, y em px do palco; S em unidades do mundo) */
interface Placed {
  x: number
  y: number
  S: number
}
/** deslocamento da base entre slides, tocado junto com um clip */
interface ClipMove {
  from: Placed
  to: Placed
  t0: number
  delay: number
  back?: boolean
}
/** clip em execução (ou na fila) de um modelo */
interface Clip {
  kind: ClipKind
  def: MotionClip
  dir: number
  t0: number
  delay: number
  dur: number
  move: ClipMove | undefined
  delta: Pose
  blend: number
  skip: number
  amp?: number // fator de amplitude (move curto)
  ratio?: Pose // escala relativa das peças de uma entrada interrompida pela saída
}
/** beat do idle em execução */
interface Beat {
  def: MotionClip
  t0: number
  dur: number
  dir: number
  tOff?: number
}
/** pivô de uma sub-peça animável */
interface PartPivot {
  pv: Group
  rest: Vector3
  anchor: Vector3
  k: number
}
interface SceneModel {
  name: string
  root: Group
  spin: Group
  body: Group
  squash: Group
  shadow: Mesh<PlaneGeometry, MeshBasicMaterial>
  base: [tiltX: number, spinY: number]
  cur: { x: number; y: number; s: number; S: number }
  tgt: { x: number; y: number; s: number }
  pulse: number
  hover: number
  rotU: number
  tiltU: number
  vel: number
  phase: number
  motion: ModelMotion
  pivots: Pivots
  parts: Record<string, PartPivot>
  mats: Material[]
  on: boolean
  clip: Clip | null
  pclip: Clip | null
  fix: { t0: number; delta: Pose } | null
  queued: Clip | null
  pose: Pose
  tween: null
  idle: number
  alpha: number
  seed: number
  loopPhase: number
  beat: Beat | null
  nextBeat: number | undefined
  loopDur?: number // período do idle.loop (calculado na 1ª vez)
  shadowK?: number // opacidade relativa da sombra (applyPose)
}

// scene = deck.scene: { base, models, orientation, noShadow }
const props = defineProps<{ scene: ResolvedDeckScene }>()
const emit = defineEmits<{ ready: [api: DeckSceneApi] }>()
// (tresScene: `scene` já é a prop) · o canvas do deck é sempre WebGL (TresCanvas sem renderer WebGPU), então o
// renderer do Tres (WebGLRenderer | WebGPU Renderer) é tratado como WebGLRenderer (PMREMGenerator exige WebGL)
const { scene: tresScene, renderer, camera } = useTres()
const gl = renderer as WebGLRenderer

// Modo de captura (screenshots determinísticos): ?det=1 fixa a fase de cada modelo; ?freeze=1 também
// congela o tempo (window.__t3d) e aplica os alvos na hora. window.__s3d.set(nome, {pulse, hover, rotU, tiltU}).
// Com ?freeze=1 os clips vão direto à pose final; window.__clipF = n (frames) "esfrega" o clip atual no frame n.
const QS = new URLSearchParams(location.search)
const FREEZE = QS.has('freeze'),
  DET = FREEZE || QS.has('det')
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches && !QS.has('motion')
const MOTION = props.scene.motion || {}
/** motion do modelo (as chaves $opções são números, não modelos) */
const motionOf = (name: string): ModelMotion => {
  const mo = MOTION[name]
  return mo && typeof mo === 'object' ? mo : {}
}
const BLEND = 12 // frames de mistura ao interromper um clip (a pose atual decai até a do novo clip)
const HOLD = 4 // frames em que o clip anterior desacelera até parar enquanto o novo espera o delay
const PART_GONE = 6 // frames para sumir uma peça que mal tinha entrado quando a saída a interrompe
// movimento reduzido: sem flutuação/balanço/idle (o pulso continua: é resposta a clique). No ?freeze a flutuação
// fica como sempre foi (paridade das capturas).
const IDLE_W = REDUCED && !FREEZE ? 0 : 1
const D2R = Math.PI / 180

tresScene.value.background = new Color('#ffffff')
const pmrem = new PMREMGenerator(gl)
tresScene.value.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
tresScene.value.environmentIntensity = 0.75

// sombra de contato elíptica (estilo ilustração)
const shadowTex = (() => {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!,
    gr = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  gr.addColorStop(0, 'rgba(255,255,255,1)')
  gr.addColorStop(0.45, 'rgba(255,255,255,.55)')
  gr.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 128, 128)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
})()
const shadowGeo = new PlaneGeometry(1, 1)

const models: Record<string, SceneModel> = {}
const list = shallowRef<SceneModel[]>([])
/** mesmo teste do three (o.isMesh), como type guard */
const isMesh = (o: Object3D): o is Mesh => 'isMesh' in o && !!o.isMesh

function add(name: string, gltf: GLTF, index: number) {
  const inner = gltf.scene
  inner.traverse((o) => {
    if (!isMesh(o)) return
    o.castShadow = true
    o.receiveShadow = true
    // peças pequenas flutuando deixariam manchas de sombra nas superfícies abaixo
    const ns = props.scene.noShadow
    if (ns && (ns.test(o.name) || ns.test(o.parent?.name || ''))) o.castShadow = false
  })
  const box = new Box3().setFromObject(inner)
  const size = box.getSize(new Vector3()),
    center = box.getCenter(new Vector3())
  const k = 1 / Math.max(size.x, size.y, size.z)
  const mo = motionOf(name)
  const pivots: Pivots = {},
    parts: Record<string, PartPivot> = {}
  inner.updateMatrixWorld(true)
  // sub-peças animáveis: cada grupo de nós ganha um pivô no centro (ou em mo.parts[x].pivot, -1..1 da caixa)
  for (const [pname, def] of Object.entries(mo.parts || {})) {
    const d: MotionPartObject =
      typeof def === 'object' && !(def instanceof RegExp) && !Array.isArray(def) ? def : { match: def }
    const match = d.match
    const test = (n: string) =>
      match instanceof RegExp ? match.test(n) : new Array<string>().concat(match).includes(n)
    const nodes: Object3D[] = []
    inner.traverse((o) => {
      if (o !== inner && o.name && test(o.name) && !nodes.some((p) => isAncestor(p, o))) nodes.push(o)
    })
    if (Array.isArray(match)) nodes.sort((a, b) => match.indexOf(a.name) - match.indexOf(b.name))
    if (!nodes.length) {
      console.warn('[scene3d] peça sem nós', name, pname)
      continue
    }
    const groups = d.each ? nodes.map((n) => [n]) : [nodes]
    pivots[pname] = groups.map((g, gi) => {
      const id = d.each ? `${pname}#${gi}` : pname
      const bb = new Box3()
      g.forEach((n) => bb.expandByObject(n))
      const c = bb.getCenter(new Vector3()),
        hs = bb.getSize(new Vector3()).multiplyScalar(0.5)
      if (d.pivot) c.add(new Vector3(...d.pivot).multiply(hs))
      const parent = g[0]!.parent!,
        pv = new Group()
      pv.name = 'pivot:' + id // (nós achados abaixo de inner: sempre têm pai)
      const local = parent.worldToLocal(c.clone())
      pv.position.copy(local)
      parent.add(pv)
      for (const n of g) {
        n.position.sub(local)
        pv.add(n)
      }
      // âncora do colapso (canal c): centro de outro nó, ou o centro do modelo
      const anchorNode = d.anchor && inner.getObjectByName(d.anchor)
      const aw = anchorNode ? new Box3().setFromObject(anchorNode).getCenter(new Vector3()) : center.clone()
      parts[id] = { pv, rest: local.clone(), anchor: parent.worldToLocal(aw), k }
      return id
    })
  }
  inner.position.sub(center)
  const norm = new Group()
  norm.add(inner)
  norm.scale.setScalar(k)
  const spin = new Group()
  spin.add(norm)
  const hw = Math.max(size.x, size.z) * k * 0.5,
    hh = size.y * k * 0.5
  // root (posição/tamanho do layout) > body (offsets e escala do clip) > squash (pivô na base) > lift > spin
  const lift = new Group()
  lift.position.y = hh
  lift.add(spin)
  const squash = new Group()
  squash.position.y = -hh
  squash.add(lift)
  const body = new Group()
  body.add(squash)
  const root = new Group()
  root.add(body)
  const mats = new Set<Material>()
  inner.traverse((o) => {
    if (isMesh(o)) new Array<Material>().concat(o.material).forEach((m) => mats.add(m))
  })
  const shadow = new Mesh(
    shadowGeo,
    new MeshBasicMaterial({ map: shadowTex, color: 0x3c4043, transparent: true, opacity: 0.16, depthWrite: false }),
  )
  shadow.position.set(0, -hh - 0.09, -0.6)
  shadow.scale.set(hw * 2.1, hw * 0.36, 1)
  shadow.renderOrder = -1
  root.add(shadow)
  root.visible = false
  models[name] = {
    name,
    root,
    spin,
    body,
    squash,
    shadow,
    base: props.scene.orientation?.[name] || [0.15, -0.3],
    cur: { x: W / 2, y: H / 2, s: 0, S: 0 },
    tgt: { x: W / 2, y: H / 2, s: 0 },
    pulse: 0,
    hover: 0,
    rotU: 0,
    tiltU: 0,
    vel: 0,
    phase: DET ? index * 1.37 : Math.random() * Math.PI * 2,
    // motion: clips (enter/exit/move), pivôs das peças, pose exibida, tween da base do layout, peso da flutuação
    // camadas: clip = corpo (+ deslocamento da base), pclip = peças (o mesmo clip, ou uma entrada terminando a cascata);
    // fix = resíduo que decai quando as peças trocam de camada
    // queued = clip pedido esperando o delay; beat/nextBeat/seed/loopPhase = idle (moving hold)
    motion: mo,
    pivots,
    parts,
    mats: [...mats],
    on: false,
    clip: null,
    pclip: null,
    fix: null,
    queued: null,
    pose: { 'b:s': 0 },
    tween: null,
    idle: FREEZE ? 1 : 0,
    alpha: 1,
    seed: hash(name),
    loopPhase: (hash(name + '~') % 1000) / 1000,
    beat: null,
    nextBeat: undefined,
  }
}
const isAncestor = (a: Object3D, b: Object3D) => {
  for (let o = b.parent; o; o = o.parent) if (o === a) return true
  return false
}

let hoverName: string | null = null,
  dragging: SceneModel | null = null,
  t = 0,
  last = performance.now()
const ray = new Raycaster(),
  ndc = new Vector2()

const { onBeforeRender } = useLoop()
onBeforeRender(() => {
  const now = performance.now()
  let dt = Math.min(0.05, (now - last) / 1000)
  last = now
  t += dt
  if (FREEZE) {
    dt = 0
    t = window.__t3d ?? 0
  }
  const k = 1 - Math.exp(-dt * 6.5)
  for (const m of Object.values(models)) {
    stepClip(m, dt)
    m.pulse = Math.max(0, m.pulse - dt * 1.5)
    if (!FREEZE) {
      m.hover += ((hoverName === m.name ? 1 : 0) - m.hover) * k
      // flutuação/idle: some em BLEND frames quando um clip começa (sem salto) e volta aos poucos depois dele
      m.idle = m.clip ? Math.max(0, m.idle - (dt * FPS) / BLEND) : Math.min(1, m.idle + dt / 0.6)
    }
    let P = m.pose
    const bs = get(P, 'b:s')
    m.cur.s = m.cur.S * bs // escala exibida (pick/hover usam)
    const p = Math.sin(m.pulse * Math.PI)
    const s = m.cur.S * (1 + 0.05 * p + 0.07 * m.hover)
    m.root.visible = m.cur.S * bs > 0.004 && get(P, 'b:o') > 0.01
    if (!m.root.visible) {
      if (m.beat) m.beat = null
      continue
    }
    const idle = EASE.inOut(m.idle) * IDLE_W
    const ia = idleLayer(m, idle)
    if (ia) {
      P = { ...P }
      for (const [key, off] of Object.entries(ia)) P[key] = layerOff(key, get(P, key), off)
    }
    const bobW = FREEZE ? idle : idle * (m.motion.idle?.bob ?? 1) // ?freeze: flutuação do preset (paridade)
    const bob = Math.sin(t * 0.9 + m.phase) * 6 * bobW - 26 * p
    m.root.position.set((m.cur.x - W / 2) * U, -(m.cur.y + bob - H / 2) * U, 0)
    m.root.scale.setScalar(Math.max(1e-4, s))
    if (dragging !== m && !FREEZE) {
      m.rotU += m.vel
      m.vel *= 0.92
      m.rotU *= 0.985
      m.tiltU *= 0.95
    }
    m.spin.rotation.set(
      m.base[0] + m.tiltU + get(P, 'b:rx') * D2R,
      m.base[1] + Math.sin(t * 0.42 + m.phase) * 0.17 * bobW + m.rotU + p * 0.5 + get(P, 'b:ry') * D2R,
      0,
    )
    applyPose(m, P, get(P, 'b:s'))
    m.shadow.material.opacity = 0.16 * (1 - (0.25 * (bob + 6)) / 32) * m.shadowK! // (applyPose acabou de definir)
  }
})

/* ------------------------------------------------------------ idle ("moving hold") */
// motion.<modelo>.idle = { loop?, beats?, every?, scaleSmall?, bob? } — ver types/deck.d.ts. Só roda sem clip;
// desligado em movimento reduzido e no ?freeze (pose final idêntica). Sem `idle`: só a flutuação de sempre.
const chOf = (key: string) => key.slice(key.lastIndexOf(':') + 1)
/** aplica um desvio do repouso (off) num canal: escalas multiplicam (1 + off), o resto soma */
const layerOff = (key: string, base: number, off: number) => {
  const ch = chOf(key)
  return ch === 's' || ch === 'sx' ? base * (1 + off) : base + off
}
/** PRNG determinístico (mulberry32) com semente por modelo: beats não sincronizam entre modelos e repetem com ?det */
const hash = (str: string) => {
  let h = 2166136261
  for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return h >>> 0
}
const rng = (m: SceneModel) => {
  let a = (m.seed += 0x6d2b79f5)
  a = Math.imul(a ^ (a >>> 15), a | 1)
  a ^= a + Math.imul(a ^ (a >>> 7), a | 61)
  return ((a ^ (a >>> 14)) >>> 0) / 4294967296
}
const between = (m: SceneModel, [lo, hi]: [number, number] = [4, 9]) => lo + (hi - lo) * rng(m)
/** amplitude pelo tamanho na tela: ~0.4 no canto (176 px) / summary (196 px), 1 a partir de ~560 px */
function idleAmp(m: SceneModel, id: MotionIdle) {
  if (id.scaleSmall === false) return 1
  const sm = id.scaleSmall ?? 0.4,
    px = m.cur.S / U
  return sm + (1 - sm) * Math.min(1, Math.max(0, (px - 196) / (560 - 196)))
}
/** desvios do repouso { chave: off } do idle neste tick (já com peso e amplitude), ou null */
function idleLayer(m: SceneModel, w: number): Pose | null {
  const id = m.motion.idle
  if (!id || FREEZE || REDUCED) return null
  const out: Pose = {},
    ampK = idleAmp(m, id)
  const addOff = (pose: Pose, k: number) => {
    for (const [key, v] of Object.entries(pose)) {
      if (key === 'b:p' || key === 'b:o') continue
      const ch = chOf(key),
        d = ch === 's' || ch === 'sx' ? v - 1 : v - DEF[ch]! // (todo canal tem padrão em DEF)
      out[key] = (out[key] ?? 0) + d * k
    }
  }
  if (id.loop && w > 0) {
    const L = (m.loopDur ??= id.loop.dur || clipDur(id.loop, counts(m)) || 1)
    addOff(evalClip(id.loop, (t * FPS + m.loopPhase * L) % L, m.pivots, 1, {}), w * ampK)
  }
  // beats: ações secundárias ocasionais. Clip, hover ou arrasto interrompem: o beat decai em BLEND frames.
  const calm = !m.clip && !m.queued && !m.pclip && hoverName !== m.name && dragging !== m
  if (m.beat) {
    const b = m.beat
    if (!calm && b.tOff === undefined) b.tOff = t
    const fw = b.tOff === undefined ? 1 : easeW((t - b.tOff) * FPS, BLEND)
    const f = (t - b.t0) * FPS
    if (f >= b.dur || fw <= 0) {
      m.beat = null
      m.nextBeat = undefined
    } else addOff(evalClip(b.def, f, m.pivots, b.dir, {}), w * ampK * ampK * fw) // beats somem mais rápido que a respiração no pequeno
  } else if (!calm || m.idle < 1) m.nextBeat = undefined // reagenda depois que tudo acalmar
  else if (id.beats?.length) {
    m.nextBeat ??= t + between(m, id.every)
    if (t >= m.nextBeat) {
      const def = id.beats[Math.floor(rng(m) * id.beats.length)]!
      m.beat = { def, t0: t, dur: clipDur(def, counts(m)), dir: def.mirror !== false && rng(m) < 0.5 ? -1 : 1 }
    }
  }
  return out
}

/* ------------------------------------------------------------ clips */
const clipFor = (m: SceneModel, kind: ClipKind): MotionClip =>
  REDUCED ? PRESETS.reduced[kind] : m.motion[kind] || PRESETS[kind]
/** frames desde o início do clip (negativo = ainda no delay). O clip é amostrado em max(0, f) + skip. */
const frameOf = (c: Clip) => (FREEZE ? (window.__clipF ?? 1e9) : (t - c.t0) * FPS) - c.delay
const head = (m: SceneModel) => m.queued || m.clip // último clip pedido (pode estar esperando o delay)
const counts = (m: SceneModel) => Object.fromEntries(Object.entries(m.pivots).map(([n, ids]) => [n, ids.length]))
const easeW = (f: number, blend: number) => 1 - EASE.inOut(Math.min(1, Math.max(0, f) / blend))
const isPart = (key: string) => !key.startsWith('b:')
const isLive = (m: SceneModel) => !(m.cur.S * get(m.pose, 'b:s') <= 0.004 || (FREEZE && window.__clipF === undefined))

/**
 * Casamento de pose (entrada ↔ saída interrompidas): frame do clip novo cuja escala visível (s × o) do corpo casa
 * com a exibida — a entrada sobe a partir dela, a saída desce a partir dela. Sem isso o Δ de escala somaria à
 * curva do clip (uma entrada logo após uma saída "incharia" o modelo; uma saída no começo da entrada o re-cresceria).
 */
function matchFrame(def: MotionClip, kind: ClipKind, vis: number) {
  const body = def.body
  if (!(body?.s || body?.o)) return 0
  const v = (f: number) => (body.s ? sample(body.s, f) : 1) * (body.o ? sample(body.o, f) : 1)
  const end = bodyDur(def)
  let peak = 0
  for (let f = 0; f <= end; f += 0.5) if (v(f) > v(peak) + 1e-6) peak = f
  if (kind === 'enter') {
    const goal = Math.min(vis, v(peak) - 1e-3)
    for (let f = 0; f <= peak; f += 0.5) if (v(f) >= goal) return f
    return peak
  }
  if (vis >= 0.9 * v(peak)) return 0 // quase cheio: saída completa, com antecipação
  for (let f = peak; f <= end; f += 0.5) if (v(f) <= vis) return f
  return 0
}

/** escala os desvios do repouso de uma pose avaliada pelo fator de amplitude do clip (c.amp; p fica intacto) */
function amp(c: Clip, pose: Pose) {
  const k = c.amp ?? 1
  if (k >= 1) return pose
  for (const key of Object.keys(pose)) {
    if (key === 'b:p') continue
    const ch = chOf(key),
      d = DEF[ch] ?? 0
    pose[key] = d + (pose[key]! - d) * k
  }
  return pose
}

/**
 * pose composta das camadas: corpo do clip bc (frame fb) + peças do pclip pc (frame fp). Se pc ≠ bc, as tracks de
 * peças de bc entram como camada aditiva por cima das de pc. Cada Δ decai no frame do próprio clip.
 */
function compose(m: SceneModel, bc: Clip | null, fb: number, pc: Clip | null, fp: number): Pose {
  const pose: Pose = {}
  // (ab/ap só são lidos com o clip presente)
  const ab = bc ? Math.max(0, fb) + bc.skip : 0,
    ap = pc ? Math.max(0, fp) + pc.skip : 0
  if (bc) Object.assign(pose, amp(bc, evalClip(bc.def, ab, m.pivots, bc.dir, {}, 'body')))
  if (pc && pc === bc) Object.assign(pose, amp(bc, evalClip(bc.def, ab, m.pivots, bc.dir, {}, 'parts')))
  else {
    if (pc) evalClip(pc.def, ap, m.pivots, pc.dir, pose, 'parts')
    if (bc)
      for (const [key, v] of Object.entries(amp(bc, evalClip(bc.def, ab, m.pivots, bc.dir, {}, 'parts'))))
        pose[key] = layer(key, get(pose, key), v)
    if (pc) {
      const w = easeW(fp, pc.blend)
      for (const [key, d] of Object.entries(pc.delta)) if (isPart(key)) pose[key] = get(pose, key) + d * w
    }
  }
  if (bc) {
    const w = easeW(fb, bc.blend)
    for (const [key, d] of Object.entries(bc.delta)) pose[key] = get(pose, key) + d * w
  }
  // peças de uma entrada interrompida pela saída: saem do tamanho exibido; as que mal tinham começado (< 90%)
  // somem já nos primeiros PART_GONE frames, sem esperar o delay da peça na saída (não "ficam paradas" visíveis)
  if (bc?.ratio) {
    const g = easeW(fb, PART_GONE)
    for (const [key, r] of Object.entries(bc.ratio)) pose[key] = get(pose, key) * (r < 0.9 ? r * g : r)
  }
  return pose
}

/**
 * pede um clip. Ele só assume quando o delay acaba (commit): até lá as camadas atuais continuam tocando, então
 * cascatas e esperas não congelam o modelo no meio de um movimento.
 */
function play(
  m: SceneModel,
  kind: ClipKind,
  { delay = 0, dir = 1, move }: { delay?: number; dir?: number; move?: Omit<ClipMove, 't0' | 'delay'> } = {},
) {
  const def = clipFor(m, kind)
  // (o move recebe t0/delay do clip: Object.assign devolve o próprio objeto, já com os campos)
  const cDelay = delay + (def.delay || 0)
  const mv = move && Object.assign(move, { t0: t, delay: cDelay })
  const c: Clip = {
    kind,
    def,
    dir,
    t0: t,
    delay: cDelay,
    dur: clipDur(def, counts(m)),
    move: mv,
    delta: {},
    blend: def.blend ?? BLEND,
    skip: 0,
  }
  // estimativa do casamento de pose (o layout usa para calcular esperas); refeito no commit
  if (isLive(m) && kind !== 'move') c.skip = matchFrame(def, kind, get(m.pose, 'b:s') * get(m.pose, 'b:o'))
  m.queued = c
  if (frameOf(c) >= 0) commit(m, c)
}

/** o clip assume: guarda a diferença entre a pose exibida e a pose inicial das camadas (decai em BLEND frames) */
function commit(m: SceneModel, c: Clip) {
  m.queued = null
  const live = isLive(m)
  // saída de um modelo que não aparece (entrada que nem começou): descarta, fica s = 0 — nunca "surge e sai"
  if (c.kind === 'exit' && !live && !FREEZE) {
    m.clip = null
    m.pclip = null
    m.fix = null
    m.pose = { 'b:s': 0 }
    return
  }
  c.skip = live && c.kind !== 'move' ? matchFrame(c.def, c.kind, get(m.pose, 'b:s') * get(m.pose, 'b:o')) : 0
  if (c.move) {
    c.move.from = pickCur(m) // a base pode ter andado durante o delay (clip anterior ainda tocando)
    // move que interrompe uma escala parcial (entrada no meio, saída revertida): a escala exibida vira a base de
    // partida, e o move interpola dela até o alvo. Sem isso o Δ de s decairia (o corpo cresceria até 1) enquanto a
    // base ainda viaja — o modelo inflaria antes de encolher para o canto.
    if (c.kind === 'move' && live) {
      const k = get(m.pose, 'b:s')
      // (x/y do corpo são frações do tamanho da BASE: compensa para a posição exibida não mudar)
      if (Math.abs(k - 1) > 1e-3 && k > 1e-3) {
        c.move.from.S *= k
        m.cur.S = c.move.from.S
        m.pose = { ...m.pose, 'b:s': 1, 'b:x': get(m.pose, 'b:x') / k, 'b:y': get(m.pose, 'b:y') / k }
      }
    }
    if (!FREEZE && (t - c.move.t0) * FPS - c.move.delay > 0) Object.assign(c.move, { t0: t, delay: 0 })
  }
  // move com pouco deslocamento líquido (ex. ir e voltar rápido): antecipação/inclinação/squash proporcionais
  if (c.kind === 'move' && c.move && !FREEZE) {
    const mv = c.move,
      px = Math.max(Math.hypot(mv.to.x - mv.from.x, mv.to.y - mv.from.y), Math.abs(mv.to.S - mv.from.S) / U)
    c.amp = Math.min(1, px / 240)
  }
  // um move não corta a cascata de peças de uma entrada em andamento: o corpo toca o move, as peças seguem a entrada
  const pc = m.pclip
  const keep = c.kind === 'move' && pc?.kind === 'enter' && frameOf(pc) + pc.skip < pc.dur
  const npc = keep ? pc : c
  const start = compose(m, c, 0, npc, keep ? frameOf(pc) : 0)
  // modelo invisível não tem pose a preservar; na captura (?freeze) também não há resíduo de clips anteriores
  if (live) {
    for (const key of new Set([...Object.keys(m.pose), ...Object.keys(start)])) {
      if (key === 'b:p' || (keep && isPart(key))) continue // peças mantidas seguem o mesmo clip: nada a misturar
      // saída: peças ainda crescendo (cascata da entrada interrompida) saem do tamanho exibido — escala relativa
      // constante em vez de Δ que decai (o Δ as faria terminar de crescer antes de sumir)
      const ch = chOf(key)
      if (
        c.kind === 'exit' &&
        isPart(key) &&
        (ch === 's' || ch === 'sx') &&
        get(start, key) > 1e-3 &&
        get(m.pose, key) < get(start, key)
      ) {
        ;(c.ratio ??= {})[key] = get(m.pose, key) / get(start, key)
        continue
      }
      const d = get(m.pose, key) - get(start, key)
      if (Math.abs(d) > 1e-4) c.delta[key] = d
    }
  }
  m.clip = c
  m.pclip = npc
  m.fix = null // o resíduo anterior já está na pose exibida → entra no Δ
}

/** desloca o relógio dos clips ativos (e do move/resíduo deles) em s segundos: atrasa ou congela o clip */
function hold(m: SceneModel, sec: number) {
  for (const c of new Set([m.clip, m.pclip]))
    if (c) {
      c.t0 += sec
      if (c.move && c.move !== m.queued?.move) c.move.t0 += sec
    }
  if (m.fix) m.fix.t0 += sec
}

function stepClip(m: SceneModel, dt = 0) {
  // clip novo esperando o delay: o anterior desacelera até parar na pose exibida em HOLD frames (não continua
  // encolhendo/entrando durante a espera) e o novo parte dali
  if (m.queued && !FREEZE && (m.clip || m.pclip || m.fix)) {
    const waited = (t - m.queued.t0) * FPS
    hold(m, dt * Math.min(1, Math.max(0, waited / HOLD)))
  }
  if (m.queued && frameOf(m.queued) >= 0) commit(m, m.queued)
  const c = m.clip,
    pc = m.pclip
  if (!c && !pc && !m.fix) return
  const fb = c ? frameOf(c) : 0,
    fp = !pc ? 0 : pc === c ? fb : frameOf(pc)
  const pose = compose(m, c, fb, pc, fp)
  if (m.fix) {
    const w = easeW((t - m.fix.t0) * FPS, BLEND)
    for (const [key, d] of Object.entries(m.fix.delta)) pose[key] = get(pose, key) + d * w
    if (w <= 0) m.fix = null
  }
  // deslocamento da base (move): progresso p ao longo de um arco, com o mesmo timing do clip
  if (c?.move) {
    const mv = c.move
    // (voltando para a origem: sem antecipação — ela continuaria o movimento que acabou de ser desfeito)
    // (o clip move sempre tem body.p: presets e decks)
    const pr =
      c.kind === 'move'
        ? mv.back
          ? Math.max(0, get(pose, 'b:p'))
          : get(pose, 'b:p')
        : sample(clipFor(m, 'move').body!.p!, FREEZE ? 1e9 : (t - mv.t0) * FPS - (mv.delay || 0))
    const dx = mv.to.x - mv.from.x,
      dy = mv.to.y - mv.from.y,
      len = Math.hypot(dx, dy) || 1
    // arco perpendicular à trajetória, sempre para cima (y do palco cresce para baixo)
    let nx = -dy / len,
      ny = dx / len
    if (ny > 0) {
      nx = -nx
      ny = -ny
    }
    const bulge = (clipFor(m, 'move').arc ?? PRESETS.move.arc) * len * Math.sin(Math.PI * Math.min(1, Math.max(0, pr)))
    m.cur.x = mv.from.x + dx * pr + nx * bulge
    m.cur.y = mv.from.y + dy * pr + ny * bulge
    m.cur.S = mv.from.S + (mv.to.S - mv.from.S) * pr
    // inclinação do move proporcional ao quanto anda na horizontal (o sentido já vem do espelhamento)
    if (c.kind === 'move') pose['b:rz'] = get(pose, 'b:rz') * Math.min(1, Math.abs(dx) / 300 + 0.3)
  }
  m.pose = pose
  // fim da camada de peças separada: as peças passam a ser só as do clip do corpo; a diferença (≈0) decai
  if (pc && pc !== c && fp + pc.skip >= pc.dur && fp >= pc.blend) {
    m.pclip = c
    if (!FREEZE) {
      const after = compose(m, c, fb, c, fb),
        delta: Pose = {} // (pose já inclui o resíduo anterior, se houver)
      for (const [key, v] of Object.entries(pose))
        if (isPart(key) && Math.abs(v - get(after, key)) > 1e-4) delta[key] = v - get(after, key)
      if (Object.keys(delta).length) m.fix = { t0: t, delta }
    }
  }
  const mvDone = !c?.move || c.kind === 'move' || (t - c.move.t0) * FPS - (c.move.delay || 0) > 90 || FREEZE
  if (c && fb + c.skip >= c.dur && fb >= c.blend && mvDone) {
    m.clip = null
    if (c.move) Object.assign(m.cur, { x: c.move.to.x, y: c.move.to.y, S: c.move.to.S })
    if (m.pclip === c) {
      m.pclip = null
      m.pose = c.kind === 'exit' ? { 'b:s': 0 } : {}
    } else m.pose = Object.fromEntries(Object.entries(pose).filter(([key]) => isPart(key))) // peças ainda na cascata
    if (m.fix) m.pose = pose // resíduo ainda decaindo: mantém a pose exibida até o próximo tick
  }
}

/** aplica a pose: corpo (offsets/escala/squash/inclinação) e pivôs das peças */
function applyPose(m: SceneModel, P: Pose, bs: number) {
  m.body.position.set(get(P, 'b:x'), get(P, 'b:y'), 0)
  m.body.scale.setScalar(Math.max(1e-4, bs))
  const q = get(P, 'b:sq'),
    sy = 1 + q,
    sx = 1 / Math.sqrt(Math.max(0.05, sy))
  m.squash.scale.set(sx, sy, sx)
  m.squash.rotation.z = get(P, 'b:rz') * D2R
  // sombra: acompanha a escala e "descola" quando o corpo sobe
  const lift = Math.max(0, get(P, 'b:y'))
  m.shadowK = (Math.min(1, bs) / (1 + 3 * lift)) * get(P, 'b:o')
  m.shadow.scale.x = m.shadow.userData.sx ??= m.shadow.scale.x
  m.shadow.scale.x = (m.shadow.userData.sx * bs * sx) / (1 + 1.5 * lift)
  m.shadow.position.x = get(P, 'b:x')
  for (const [id, pt] of Object.entries(m.parts)) {
    const g = (ch: string) => get(P, id + ':' + ch),
      c = g('c'),
      kk = 1 / pt.k
    pt.pv.position.copy(pt.rest).lerp(pt.anchor, c)
    pt.pv.position.x += g('x') * kk
    pt.pv.position.y += g('y') * kk
    pt.pv.position.z += g('z') * kk
    pt.pv.rotation.set(g('rx') * D2R, g('ry') * D2R, g('rz') * D2R)
    const ps = Math.max(1e-4, g('s')),
      pq = 1 + g('sq'),
      px = 1 / Math.sqrt(Math.max(0.05, pq))
    pt.pv.scale.set(ps * px * g('sx'), ps * pq, ps * px)
  }
  setAlpha(m, get(P, 'b:o'))
}
function setAlpha(m: SceneModel, a: number) {
  if (Math.abs(a - m.alpha) < 1e-3) return
  for (const mat of m.mats) {
    mat.userData.op ??= mat.opacity
    mat.userData.tr ??= mat.transparent // material já transparente no GLB continua transparente com a = 1
    const tr = a < 0.999 || mat.userData.tr
    if (mat.transparent !== tr) {
      mat.transparent = tr
      mat.needsUpdate = true
    }
    mat.opacity = mat.userData.op * a
  }
  m.alpha = a
}

/**
 * Movimento reduzido: o fade liga material.transparent, o que troca a variante do shader (define OPAQUE). Compila as
 * duas variantes no carregamento (o renderer guarda os programas por material), para o 1º fade não engasgar.
 * Os modelos ainda não estão na cena: compile(modelo, câmera, cena) usa as luzes/sombras/ambiente da cena.
 */
async function prewarm() {
  const cam = camera.value
  if (!cam) return
  const ms = Object.values(models),
    mats = ms.flatMap((m) => m.mats).filter((mat) => !mat.transparent)
  const pass = (tr: boolean) => {
    for (const mat of mats) {
      mat.transparent = tr
      mat.needsUpdate = true
    }
    return Promise.all(ms.map((m) => gl.compileAsync(m.root, cam, tresScene.value)))
  }
  try {
    await pass(true)
  } catch (e) {
    console.warn('[scene3d] prewarm', e)
  }
  try {
    await pass(false)
  } catch (e) {
    console.warn('[scene3d] prewarm', e)
  }
}

const api: DeckSceneApi = {
  /** true enquanto algum modelo toca um clip ou a flutuação ainda está voltando (testes esperam por isso) */
  busy: () => Object.values(models).some((m) => m.clip || m.queued || m.pclip || m.fix || (m.on && m.idle < IDLE_W)), // (beats do idle não contam; reduzido: sem flutuação a esperar)
  /**
   * map: { nome: [x, y, tamanhoPx, { delay }?] } em px do palco. Modelos fora do mapa saem (clip exit).
   * opts.dir: +1 avançando, -1 voltando (espelha x/rz das entradas e saídas; inverte a ordem da cascata).
   */
  layout(map: SceneLayoutMap, { dir = 1 } = {}) {
    const all = Object.values(models)
    const exits = all.filter((m) => m.on && !map[m.name])
    const enters = all.filter((m) => map[m.name] && (!m.on || head(m)?.kind === 'exit'))
    const stag = MOTION.$stagger ?? 5
    // saídas: começam já, em leve cascata na direção da navegação
    exits
      .toSorted((a, b) => (a.cur.x - b.cur.x) * dir)
      .forEach((m, i) => {
        m.on = false
        // entrada que ainda nem começou (esperando o delay): é descartada sem saída. Se o modelo ainda aparece (estava
        // saindo e ia reentrar), a saída em curso continua
        const q = m.queued
        if (q?.kind === 'enter' && frameOf(q) < 0) {
          m.queued = null
          if (!isLive(m) || m.clip?.kind === 'exit') return
        }
        play(m, 'exit', { dir, delay: i * 2 })
      })
    // entradas: esperam a saída liberar o palco (~70% da saída mais longa); várias entradas viram cascata
    const leaving = exits.filter((m) => head(m)?.kind === 'exit')
    const exitEnd = Math.max(
      0,
      ...leaving.map((m) => {
        const h = head(m)!
        return h.delay + h.dur - h.skip
      }),
    ) // (leaving: head é a saída)
    const wait = leaving.length ? Math.ceil(exitEnd * (MOTION.$enterAfterExit ?? 0.7)) : 2
    // um move só espera as saídas quando o caminho dele (caixa da origem ∪ alvo, em px do palco) cruza a caixa de
    // algum modelo saindo
    const exitBoxes = leaving.map((m) => boxOf(m.cur.x, m.cur.y, (m.cur.S / U) * get(m.pose, 'b:s')))
    const hits = (a: [number, number, number, number]) =>
      exitBoxes.some((b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3])
    const moveWaitFor = (m: SceneModel, to: Placed) => {
      const a = boxOf(m.cur.x, m.cur.y, (m.cur.S / U) * get(m.pose, 'b:s')),
        b = boxOf(to.x, to.y, to.S / U)
      return hits([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])])
        ? (MOTION.$moveAfterExit ?? 10)
        : 0
    }
    enters.sort((a, b) => (map[a.name]![0] - map[b.name]![0]) * dir) // (enters: só modelos presentes no mapa)
    for (const m of all) {
      const v = map[m.name]
      if (!v) continue
      const to: Placed = { x: v[0], y: v[1], S: v[2] * U },
        extra = v[3]?.delay || 0
      const visible = m.cur.S * get(m.pose, 'b:s') > 0.004
      if (enters.includes(m)) {
        const delay = wait + enters.indexOf(m) * stag + extra
        if (visible) play(m, 'enter', { dir, delay, move: { from: { ...pickCur(m) }, to } })
        else {
          Object.assign(m.cur, { x: to.x, y: to.y, S: to.S })
          play(m, 'enter', { dir, delay })
        }
        m.on = true
      } else {
        const same = Math.abs(to.x - m.cur.x) < 1 && Math.abs(to.y - m.cur.y) < 1 && Math.abs(to.S - m.cur.S) < 1e-4
        if (same && !head(m)?.move) continue
        // entrada que ainda nem apareceu (esperando o delay): mantém o clip de entrada e só desloca a base. Já visível,
        // o corpo toca o move a partir da escala exibida e as peças terminam a cascata da entrada (camadas, commit()).
        const h = head(m)
        if (h && h.kind === 'enter' && (frameOf(h) < 0 || m.cur.S * get(m.pose, 'b:s') <= 0.004)) {
          if (visible) h.move = { from: pickCur(m), to, t0: t, delay: 0 }
          else {
            Object.assign(m.cur, { x: to.x, y: to.y, S: to.S })
            h.move = undefined
          } // invisível: só muda de lugar
          m.tgt = { x: to.x, y: to.y, s: to.S }
          continue
        }
        // voltando para a origem do move em curso (ir e voltar rápido): sem espera
        const back =
          h?.kind === 'move' &&
          h.move &&
          Math.hypot(to.x - h.move.from.x, to.y - h.move.from.y) < 2 &&
          Math.abs(to.S - h.move.from.S) < 1e-3
        play(m, 'move', {
          dir: to.x < m.cur.x ? -1 : 1,
          delay: (back ? 0 : moveWaitFor(m, to)) + extra,
          move: { from: pickCur(m), to, back },
        })
      }
      m.tgt = { x: to.x, y: to.y, s: to.S }
    }
    for (const m of exits) m.tgt.s = 0
  },
  pulse(name: string) {
    if (models[name]) models[name].pulse = 1
  },
  hover(name: string | null) {
    hoverName = name
  },
  /** nome do modelo sob o ponto (sx, sy) do palco, ou null */
  pick(sx: number, sy: number) {
    const cam = camera.value
    if (!cam) return null
    ndc.set((sx / W) * 2 - 1, -((sy / H) * 2 - 1))
    ray.setFromCamera(ndc, cam)
    const vis = Object.values(models).filter((m) => m.root.visible && m.cur.s > 0.05)
    const hit = ray.intersectObjects(
      vis.map((m) => m.spin),
      true,
    )[0]
    if (!hit) return null
    return (
      vis.find((m) => {
        let o: Object3D | null = hit.object
        while (o) {
          if (o === m.spin) return true
          o = o.parent
        }
        return false
      })?.name ?? null
    )
  },
  dragStart(name: string) {
    dragging = models[name] || null
  },
  dragBy(dx: number, dy: number) {
    if (!dragging) return
    dragging.vel = dx * 0.006
    dragging.rotU += dragging.vel
    dragging.tiltU = Math.max(-0.5, Math.min(0.5, dragging.tiltU + dy * 0.004))
  },
  dragEnd() {
    dragging = null
  },
  has(name: string) {
    return !!models[name]
  },
}
/** caixa [x0, y0, x1, y1] (px do palco) de um modelo de tamanho px centrado em (x, y) */
const boxOf = (x: number, y: number, px: number): [number, number, number, number] => [
  x - px / 2,
  y - px / 2,
  x + px / 2,
  y + px / 2,
]
const pickCur = (m: SceneModel): Placed => ({ x: m.cur.x, y: m.cur.y, S: m.cur.S })

const loader = new GLTFLoader()
const root = useRuntimeConfig().app.baseURL.replace(/\/$/, '') + props.scene.base.replace(/\/?$/, '/')
Promise.all(
  props.scene.models.map((n, i) =>
    loader
      .loadAsync(`${root}${n}.glb`)
      .then((g) => add(n, g, i))
      .catch((e) => console.warn('[scene3d] model failed', n, e)),
  ),
).then(async () => {
  if (REDUCED) await prewarm()
  list.value = props.scene.models.filter((n) => models[n]).map((n) => models[n]!)
  if (DET) window.__s3d = { set: (name, v) => Object.assign(models[name]!, v), models }
  window.__s3dReady = true
  if (/[?&]perf\b/.test(location.search)) window.__r3d = { renderer: gl, scene: tresScene.value } // scripts/perf.mjs: renderer.info
  emit('ready', api)
})
</script>
