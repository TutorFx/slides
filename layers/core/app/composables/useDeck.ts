// Navegação de um deck: slide atual (sincronizado com #n na URL) e atalhos de teclado.
import type { Deck } from '../../types/deck'

export interface UseDeckOptions {
  onChange?: (id: string, i: number) => void
}

// (alvo de teclado é sempre um Element ou o document/window, que não têm closest)
const isTyping = (t: EventTarget | null): t is Element & HTMLOrSVGElement =>
  t instanceof Element && !!t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')

export function useDeck(deck: Pick<Deck, 'slides'>, { onChange }: UseDeckOptions = {}) {
  const ids = deck.slides.map((s) => s.id)
  const cur = ref(-1)

  function go(i: number, { force = false }: { force?: boolean } = {}): void {
    if (!Number.isFinite(i)) return
    i = Math.max(0, Math.min(ids.length - 1, i))
    if (i === cur.value && !force) return
    cur.value = i
    if (location.hash !== '#' + (i + 1)) history.replaceState(history.state, '', '#' + (i + 1))
    onChange?.(ids[i]!, i) // (i já foi limitado a 0..length-1)
  }
  const goId = (id: string) => go(ids.indexOf(id))
  const next = () => go(cur.value + 1),
    prev = () => go(cur.value - 1)
  const start = () => {
    const n = parseInt(location.hash.slice(1), 10)
    go(Number.isFinite(n) ? n - 1 : 0, { force: true })
  }

  useEventListener(window, 'hashchange', () => {
    const n = parseInt(location.hash.slice(1), 10)
    if (n - 1 !== cur.value) go(n - 1)
  })
  useEventListener(window, 'keydown', (e) => {
    if (isTyping(e.target)) {
      if (e.key === 'Escape') e.target.blur()
      return
    }
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.repeat && !['ArrowRight', 'ArrowLeft'].includes(e.key)) return
    switch (e.key) {
      case 'ArrowRight':
      case 'PageDown':
      case ' ':
        e.preventDefault()
        next()
        break
      case 'ArrowLeft':
      case 'PageUp':
        e.preventDefault()
        prev()
        break
      case 'Home':
        go(0)
        break
      case 'End':
        go(ids.length - 1)
        break
      case 'f':
      case 'F':
        if (document.fullscreenElement) document.exitFullscreen()
        else document.documentElement.requestFullscreen?.()
        break
    }
  })
  return { ids, cur, go, goId, next, prev, start }
}
