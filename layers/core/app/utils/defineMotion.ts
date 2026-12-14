import type { ModelMotion } from '../../types/deck'

/**
 * Movimento de um modelo 3D: `export default defineMotion({ parts, enter, exit, move, idle })` em
 * app/motion/<modelo>.ts. Identidade em runtime; o parâmetro tipado dá ao literal o contexto de `ModelMotion`
 * (erros no lugar certo, autocompletar de partes/curvas) sem os casts que um `satisfies` exigiria em arrays
 * heterogêneos como `idle.beats`.
 */
export function defineMotion(motion: ModelMotion): ModelMotion {
  return motion
}
