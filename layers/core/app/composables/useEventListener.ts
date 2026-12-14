/** addEventListener ligado ao ciclo de vida do componente. */
export function useEventListener<K extends keyof WindowEventMap>(
  target: Window,
  type: K,
  fn: (e: WindowEventMap[K]) => void,
  opts?: boolean | AddEventListenerOptions,
): void
export function useEventListener<K extends keyof DocumentEventMap>(
  target: Document,
  type: K,
  fn: (e: DocumentEventMap[K]) => void,
  opts?: boolean | AddEventListenerOptions,
): void
export function useEventListener<K extends keyof HTMLElementEventMap>(
  target: HTMLElement,
  type: K,
  fn: (e: HTMLElementEventMap[K]) => void,
  opts?: boolean | AddEventListenerOptions,
): void
export function useEventListener(
  target: EventTarget,
  type: string,
  fn: EventListener,
  opts?: boolean | AddEventListenerOptions,
): void
export function useEventListener(
  target: EventTarget,
  type: string,
  fn: EventListener,
  opts?: boolean | AddEventListenerOptions,
): void {
  onMounted(() => target.addEventListener(type, fn, opts))
  onBeforeUnmount(() => target.removeEventListener(type, fn, opts))
}
