// Autoplay roteirizado de uma demo ("slideshow"): executa passos sobre o DOM da demo, com legenda, em loop.
// Pensado para apresentar sem interagir. Um passo:
//   { click: 'sel' } | { hover: 'sel' } | { input: ['sel', valor] } | { type: ['sel', 'texto', cps?] }
//   | { run: (root) => {} }   + opcionais: caption: 'texto', wait: ms (pausa DEPOIS do passo, padrão 1400)
// script = { steps: [...], startDelay?: ms (padrão 1200), loopDelay?: ms (padrão 2600), loop?: true }
// Pausa quando o apresentador interage com a demo (pointerdown/keydown dentro dela) e retoma após `resumeAfter` ms.
import type { Ref } from 'vue'
import type { AutoplayScript, AutoplayStep } from '../../types/deck'

export interface UseAutoplayOptions {
  onCaption?: (caption: string) => void
  onStep?: (i: number) => void
  restart?: () => unknown // volta a demo ao estado inicial antes de recomeçar (pode ser assíncrono)
  resumeAfter?: number // ms sem interação até retomar (padrão 12000)
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((res, rej) => {
    const id = setTimeout(res, ms)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(id)
        rej(new DOMException('abort', 'AbortError'))
      },
      { once: true },
    )
  })
const fire = (el: Element, type: string, init: MouseEventInit = {}) =>
  el.dispatchEvent(new (type.startsWith('pointer') ? PointerEvent : MouseEvent)(type, { bubbles: true, ...init }))
function setValue(el: HTMLElement, v: string | number) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v) // dispara o v-model corretamente
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
}
const isAbort = (e: unknown) => typeof e === 'object' && e !== null && 'name' in e && e.name === 'AbortError'

export function useAutoplay(
  rootEl: Readonly<Ref<HTMLElement | null>>,
  script: AutoplayScript | null | undefined,
  { onCaption, onStep, restart, resumeAfter = 12000 }: UseAutoplayOptions = {},
) {
  let ctl: AbortController | null = null
  let resumeTimer: ReturnType<typeof setTimeout> | undefined
  const state = reactive({ running: false, paused: false, step: -1, total: script?.steps?.length || 0 })

  const $ = (sel: string) => rootEl.value?.querySelector<HTMLElement>(sel)

  async function doStep(s: AutoplayStep, signal: AbortSignal) {
    let el: HTMLElement | true | null | undefined
    if (s.click) {
      el = $(s.click)
      if (el) el.click()
    } else if (s.hover) {
      el = $(s.hover)
      if (el) {
        fire(el, 'pointerover')
        fire(el, 'pointerenter', { bubbles: false })
        fire(el, 'mouseover')
        fire(el, 'mouseenter', { bubbles: false })
      }
    } else if (s.input) {
      el = $(s.input[0])
      if (el) setValue(el, s.input[1])
    } else if (s.type) {
      el = $(s.type[0])
      const [, text, cps = 14] = s.type
      if (el) {
        setValue(el, '')
        for (let i = 1; i <= text.length; i++) {
          setValue(el, text.slice(0, i))
          await sleep(1000 / cps, signal)
        }
      }
    } else if (s.run) {
      s.run(rootEl.value!)
      el = true
    } // (o roteiro só roda com a demo montada)
    if (!el && !s.run)
      console.warn('[autoplay] seletor não encontrado:', s.click || s.hover || s.input?.[0] || s.type?.[0])
  }

  async function loop(sc: AutoplayScript, signal: AbortSignal) {
    const { steps, startDelay = 1200, loopDelay = 2600, loop: again = true } = sc
    await sleep(startDelay, signal)
    for (;;) {
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i]!
        state.step = i
        onStep?.(i)
        if (step.caption != null) onCaption?.(step.caption)
        await doStep(step, signal)
        await sleep(step.wait ?? 1400, signal)
      }
      if (!again) break
      await sleep(loopDelay, signal)
      onCaption?.('')
      state.step = -1
      await restart?.()
      await sleep(900, signal)
    }
  }

  function start() {
    if (!script?.steps?.length || ctl) return
    ctl = new AbortController()
    state.running = true
    state.paused = false
    loop(script, ctl.signal)
      .catch((e: unknown) => {
        if (!isAbort(e)) console.error('[autoplay]', e)
      })
      .finally(() => {
        state.running = false
      })
  }
  function stop() {
    ctl?.abort()
    ctl = null
    clearTimeout(resumeTimer)
    state.running = false
    state.step = -1
    onCaption?.('')
  }
  // interação humana: pausa e retoma depois de um tempo sem mexer (recomeçando o roteiro)
  function interrupt() {
    if (!ctl && !state.paused) return
    ctl?.abort()
    ctl = null
    state.paused = true
    onCaption?.('')
    clearTimeout(resumeTimer)
    resumeTimer = setTimeout(async () => {
      state.paused = false
      await restart?.()
      start()
    }, resumeAfter)
  }
  onBeforeUnmount(stop)
  return { state, start, stop, interrupt }
}
