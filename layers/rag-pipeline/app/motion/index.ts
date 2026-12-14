// Linguagem de movimento dos modelos 3D desta apresentação (ver SPEC.md de motion).
// Poses-chave em FRAMES @60fps. Unidades: fração do tamanho do modelo; graus nas rotações; y para cima.
// Curvas: std, emph, out, in, accel, inOut, sine, back, hold, grav (queda t²), in2, exit (saídas) (lib/motion.ts). settle() = mola amortecida.
// Cada modelo tem seu arquivo em motion/<modelo>.ts (export default defineMotion({ parts, enter, exit, move, idle })).
// Modelo sem arquivo usa os PRESETS do core (pop neutro).
// Tipagem: cada arquivo exporta `defineMotion({...})` (layers/core/app/utils/defineMotion.ts), que tipa o literal.
import type { DeckMotion } from '#layers/core/types/deck'
import cover from './cover'
import parse from './parse'
import search from './search'
import ingest from './ingest'
import index from './index-model' // (index.ts é este registro)
import rerank from './rerank'
import tests from './tests'

export default {
  $stagger: 10, // frames entre modelos numa cascata de entradas (summary, divisores)
  $enterAfterExit: 0.7, // a entrada espera esta fração da saída mais longa
  $moveAfterExit: 10, // frames que um move espera quando uma saída cruza o caminho dele (caixas em px do palco)
  cover,
  parse,
  ingest,
  index,
  search,
  rerank,
  tests,
} satisfies DeckMotion
