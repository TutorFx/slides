// Movimento do modelo "rerank" (pose-to-pose em frames @60fps; ver motion/index.ts e o SPEC).
import { defineMotion } from '#layers/core/app/utils/defineMotion'
import type { MotionKey } from '#layers/core/types/deck'
import { sample, settle } from '#layers/core/app/lib/motion'

/* ------------------------------------------------------------------ rerank — "o juiz"
   Cerimonioso: constrói suspense e entrega o clímax. Os degraus do pódio sobem do chão em ordem 3 → 2 → 1
   (o 1º, mais alto, por último), a medalha surge no alto girando, segura um instante (suspense), cai e
   "carimba" o 1º lugar; o degrau 1 cede sob o impacto (ação e reação) e os dois assentam por mola.
   Sai com a medalha saltando para fora e os degraus afundando 1 → 2 → 3. No move, a medalha balança no
   suporte (drag/follow-through). Idle: respira devagar; de vez em quando a medalha dá meia volta (segura a
   pose de costas, suspense), completa o giro e "pisca" um brilho; ou os degraus ajeitam a postura 3 → 2 → 1. */

// keys até o contato e, a partir dele, mola (o track vira função; o clip precisa de `dur` explícito)
const keysThenSpring = (keys: MotionKey[], f0: number, from: number, spring?: Parameters<typeof settle>[3]) => {
  const sp = settle(f0, from, 0, spring)
  return (f: number) => (f < f0 ? sample(keys, f) : sp(f))
}

const STEP1 = 10 // atraso do degrau 1 (3 → 2 → 1 em f0/5/10)
const MEDAL = 20 // a medalha surge em f20 …
const HIT = 18 // … e toca o degrau em f38 (MEDAL + HIT): o clímax
const STEP1_H = 0.4 // altura do degrau 1 em fração do tamanho do modelo (1,15 / 2,88): a medalha acompanha o topo

// subida de um degrau: nasce da base esticado, assenta com um squash curto
const rise: { s: MotionKey[]; sq: MotionKey[] } = {
  s: [
    [0, 0],
    [2, 0.2, 'inOut'],
    [8, 1, 'out'],
  ], // arranque suave: sem estalo 0→0,29 no 1º frame
  sq: [
    [0, 0.25],
    [7, 0.2, 'out'],
    [12, -0.08, 'inOut'],
    [18, 0, 'inOut'],
  ],
}
// degrau 1: mesma subida + reação ao impacto da medalha (cede −0,05 e assenta por mola)
const s1Hit = MEDAL + HIT - STEP1 + 2 // pico do ceder 2f depois do contato
const step1Sq = keysThenSpring([...rise.sq, [s1Hit - 2, 0], [s1Hit, -0.05, 'out']], s1Hit, -0.05, { zeta: 0.35, hz: 3 })

// medalha: estica na queda, carimba com squash −0,2 e assenta por mola
const medalSq = keysThenSpring(
  [
    [0, 0],
    [8, 0],
    [HIT - 1, 0.08, 'grav'],
    [HIT, -0.2, 'out'],
  ],
  HIT,
  -0.2,
  { zeta: 0.35, hz: 3 },
)
// queda (suspense = hold explícito de 2f no alto; a queda em si é gravidade t², sem 'pairar') + acompanha o topo do degrau 1 quando ele cede
const medalFall: MotionKey[] = [
  [0, 0.27],
  [6, 0.34, 'out'],
  [8, 0.34, 'hold'],
  [HIT, 0, 'grav'],
]
const medalY = (f: number) => sample(medalFall, f) + STEP1_H * step1Sq(f + MEDAL - STEP1)

// idle — "ajuste de postura": cada degrau se estica (empertiga), cede e assenta; o 1º por último, com a medalha junto
const POSE_DT = 10
const posture = (k: number): { sq: MotionKey[]; rz: MotionKey[] } => ({
  sq: [
    [0, 0],
    [4, -0.03 * k, 'inOut'],
    [10, 0.08 * k, 'out'],
    [16, -0.04 * k, 'inOut'],
    [24, 0, 'inOut'],
  ],
  rz: [
    [0, 0],
    [10, -3 * k, 'out'],
    [16, 1.5 * k, 'inOut'],
    [24, 0, 'inOut'],
  ],
})
const posture1Sq = posture(1.15).sq
// idle — meia volta da medalha: o pouso do pulinho faz o degrau 1 ceder um pouco (a medalha acompanha o topo)
const glintStep1Sq: MotionKey[] = [
  [0, 0],
  [26, 0],
  [28, -0.025, 'out'],
  [36, 0, 'inOut'],
]

export default defineMotion({
  parts: {
    step3: { match: ['step3', 'num3'], pivot: [0, -1, 0] },
    step2: { match: ['step2', 'num2'], pivot: [0, -1, 0] },
    step1: { match: ['step1', 'num1'], pivot: [0, -1, 0] },
    medal: { match: ['medal', 'medal_ring', 'medal_stand'], pivot: [0, -1, 0] },
  },
  enter: {
    dur: 66,
    body: {
      s: [
        [0, 0],
        [10, 0.96, 'out'],
        [20, 1, 'inOut'],
      ],
      ry: [
        [0, -10],
        [44, 0, 'inOut'],
      ],
    },
    parts: {
      step3: { tracks: rise },
      step2: { delay: 5, tracks: rise },
      step1: { delay: STEP1, tracks: { s: rise.s, sq: step1Sq } },
      medal: {
        delay: MEDAL,
        tracks: {
          s: [
            [0, 0],
            [6, 1, 'out'],
          ],
          y: medalY,
          ry: [
            [0, -720],
            [10, -160, 'out'],
            [HIT, 0, 'out'],
          ],
          sq: medalSq,
        },
      },
    },
  },
  exit: {
    // tudo começa já: a medalha salta (antecipação de 3f) e os degraus afundam 1 → 2 → 3; corpo some em 12f
    body: {
      s: [
        [2, 1],
        [12, 0, 'exit'],
      ],
    },
    parts: {
      medal: {
        tracks: {
          sq: [
            [0, 0],
            [3, -0.12, 'inOut'],
            [9, 0.16, 'exit'],
          ],
          y: [
            [1, 0],
            [9, 0.3, 'exit'],
          ],
          s: [
            [2, 1],
            [9, 0, 'exit'],
          ],
          ry: [
            [1, 0],
            [9, 180, 'exit'],
          ],
        },
      },
      step1: {
        delay: 2,
        tracks: {
          sq: [
            [0, 0],
            [2, 0.04, 'inOut'],
            [7, -0.2, 'exit'],
          ],
          s: [
            [0, 1],
            [7, 0, 'exit'],
          ],
        },
      },
      step2: {
        delay: 3,
        tracks: {
          sq: [
            [0, 0],
            [2, 0.04, 'inOut'],
            [7, -0.2, 'exit'],
          ],
          s: [
            [0, 1],
            [7, 0, 'exit'],
          ],
        },
      },
      step3: {
        delay: 4,
        tracks: {
          sq: [
            [0, 0],
            [2, 0.04, 'inOut'],
            [7, -0.2, 'exit'],
          ],
          s: [
            [0, 1],
            [7, 0, 'exit'],
          ],
        },
      },
    },
  },
  move: {
    arc: 0.1,
    body: {
      p: [
        [0, 0],
        [6, -0.025, 'inOut'],
        [30, 1.01, 'std'],
        [38, 1, 'inOut'],
      ],
      sq: [
        [0, 0],
        [6, -0.08, 'inOut'],
        [14, 0.06, 'inOut'],
        [30, -0.05, 'inOut'],
        [38, 0, 'inOut'],
      ],
      rz: [
        [0, 0],
        [6, -2, 'inOut'],
        [14, 5, 'inOut'],
        [28, -4, 'inOut'],
        [38, 1.5, 'inOut'],
        [46, 0, 'inOut'],
      ],
    },
    // a medalha atrasa em relação ao corpo (pivô no suporte): balança para trás na arrancada, para a frente na freada
    parts: {
      medal: {
        delay: 3,
        tracks: {
          rz: [
            [0, 0],
            [6, -2, 'inOut'],
            [16, 8, 'inOut'],
            [30, -6, 'inOut'],
            [40, 2.5, 'inOut'],
            [50, 0, 'inOut'],
          ],
        },
      },
    },
  },
  idle: {
    every: [5, 10],
    // respiração (~3,6 s): o pódio "incha" de leve e a medalha oscila um tico no suporte
    loop: {
      dur: 216,
      body: {
        sq: [
          [0, 0],
          [108, 0.015, 'sine'],
          [216, 0, 'sine'],
        ],
      },
      parts: {
        medal: {
          tracks: {
            rz: [
              [0, 0],
              [54, 1.5, 'sine'],
              [162, -1.5, 'sine'],
              [216, 0, 'sine'],
            ],
          },
        },
      },
    },
    beats: [
      // 1) meia volta + brilho: agacha, pulinho girando 180°, SEGURA de costas (suspense), completa e "pisca"
      {
        dur: 62,
        parts: {
          medal: {
            tracks: {
              sq: [
                [0, 0],
                [8, -0.06, 'inOut'],
                [14, 0.06, 'out'],
                [24, 0.02, 'inOut'],
                [27, -0.06, 'out'],
                [36, 0, 'inOut'],
              ],
              y: [
                [0, 0],
                [8, 0],
                [16, 0.05, 'out'],
                [26, 0, 'grav'],
                [28, -STEP1_H * 0.025, 'out'],
                [36, 0, 'inOut'],
              ],
              ry: [
                [0, 0],
                [10, 0],
                [22, 180, 'out'],
                [34, 180],
                [46, 360, 'out'],
                [47, 0, 'hold'],
              ], // 360 ≡ 0: zera já, para uma interrupção não "desenrolar" o giro
              s: [
                [0, 1],
                [44, 1],
                [49, 1.12, 'out'],
                [58, 1, 'inOut'],
              ],
            },
          },
          step1: { tracks: { sq: glintStep1Sq } },
        },
      },
      // 2) ajuste de postura 3 → 2 → 1 (o 1º mais "orgulhoso"; a medalha acompanha o topo dele)
      {
        dur: 2 * POSE_DT + 26,
        mirror: false,
        parts: {
          step3: { tracks: posture(1) },
          step2: { delay: POSE_DT, tracks: posture(1) },
          step1: { delay: 2 * POSE_DT, tracks: { sq: posture1Sq } },
          medal: {
            delay: 2 * POSE_DT,
            tracks: {
              y: (f) => STEP1_H * sample(posture1Sq, f),
              rz: [
                [0, 0],
                [12, -4, 'out'],
                [18, 2, 'inOut'],
                [26, 0, 'inOut'],
              ],
            },
          },
        },
      },
    ],
  },
})
