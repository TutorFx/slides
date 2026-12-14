// Movimento do modelo "ingest" (pose-to-pose em frames @60fps; ver motion/index.ts e o SPEC).
import { defineMotion } from '#layers/core/app/utils/defineMotion'
import type { MotionKey } from '#layers/core/types/deck'
import { sample, settle } from '#layers/core/app/lib/motion'

/* ------------------------------------------------------------------ ingest — "o glutão"
   Borracha, guloso, o mais elástico do conjunto. O funil cai de cima, estica na queda e esborracha no contato
   (squash forte com pivô no bico, mola de borracha); a comida (itens) chove no funil em cascata com um quique; ele
   dá uma "engolida" e os chunks saem espremidos pelo bico, um a um, de baixo para cima. Na saída, os itens
   despencam para dentro, o funil engole tudo e estica para cima sumindo. No move, itens e chunks atrasam (drag). */

type Spring = Parameters<typeof settle>[3]

// track composto: chaves até f0, depois mola (de onde as chaves pararam até `to`) + pulsos extras opcionais
const keysThenSpring = (keys: MotionKey[], f0: number, to: number, spring?: Spring, extra?: MotionKey[]) => {
  const s = settle(f0, sample(keys, f0), to, spring)
  return (f: number) => (f <= f0 ? sample(keys, f) : s(f)) + (extra ? sample(extra, f) : 0)
}

export default defineMotion({
  parts: {
    // corpo de borracha (funil + bico): pivô na boca do bico, que é onde ele "pisa"
    funnel: { match: ['funnel', 'spout'], pivot: [0, -1, 0] },
    // da mais baixa para a mais alta: a comida chove em ordem de pouso
    items: { match: ['item2', 'item0', 'item1', 'item4', 'item3'], each: true },
    // de baixo para cima: o primeiro chunk espremido é o que vai mais longe; colapso (c) = dentro do bico
    chunks: { match: ['chunk2', 'chunk1', 'chunk0'], each: true, anchor: 'spout' },
  },
  enter: {
    dur: 56,
    body: {
      s: [
        [0, 0],
        [7, 1, 'out'],
      ],
      // aparece no alto, "pendura" (sobe um tico, segura 2f) e cai com gravidade (t²); contato em f20
      y: [
        [0, 0.22],
        [6, 0.25, 'out'],
        [8, 0.25, 'hold'],
        [20, 0, 'grav'],
      ],
      rz: [
        [0, -5],
        [20, 2, 'inOut'],
        [30, -1, 'inOut'],
        [40, 0, 'inOut'],
      ],
    },
    parts: {
      funnel: {
        tracks: {
          // estica na queda (+0,15), esborracha no contato (−0,2 em f23) e assenta como borracha (mola);
          // dois pulsos de "espremer" quando os chunks passam pelo bico
          sq: keysThenSpring(
            [
              [0, 0.08],
              [7, 0.04, 'out'],
              [9, 0.04, 'hold'],
              [19, 0.15, 'grav'],
              [23, -0.2, 'out'],
            ],
            23,
            0,
            { zeta: 0.35, hz: 2.6 },
            [
              [0, 0],
              [29, 0, 'hold'],
              [32, 0.05, 'out'],
              [37, -0.02, 'inOut'],
              [41, 0.04, 'out'],
              [46, -0.01, 'inOut'],
              [53, 0, 'inOut'],
            ],
          ),
          rz: settle(22, 5, 0, { zeta: 0.35, hz: 2.6 }),
        },
      },
      items: {
        // queda curta (+0,2: no canto não cola na borda de cima) e cascata enxuta (assenta em ~f37)
        delay: 12,
        stagger: 2,
        tracks: {
          s: [
            [0, 0],
            [3, 1, 'out'],
          ],
          y: [
            [0, 0.2],
            [8, 0, 'grav'],
            [12, 0.03, 'out'],
            [16, 0, 'grav'],
          ],
          rz: [
            [0, 60],
            [8, -8, 'out'],
            [16, 0, 'inOut'],
          ],
          sq: [
            [0, 0.1],
            [7, 0.12, 'grav'],
            [10, -0.12, 'out'],
            [16, 0, 'inOut'],
          ],
        },
      },
      chunks: {
        delay: 28,
        stagger: 4,
        tracks: {
          c: [
            [0, 1],
            [9, 0, 'out'],
          ],
          s: [
            [0, 0],
            [4, 1, 'out'],
          ],
          sq: [
            [0, 0.3],
            [9, -0.15, 'out'],
            [16, 0, 'inOut'],
          ],
        },
      },
    },
  },
  exit: {
    // ≤14f: o funil some antes de o parse (que se desloca do div1) passar por cima dele
    body: {
      sq: [
        [0, 0],
        [4, -0.1, 'inOut'],
        [13, 0.2, 'exit'],
      ],
      s: [
        [0, 1],
        [4, 1.02, 'inOut'],
        [14, 0, 'exit'],
      ],
      y: [
        [2, 0],
        [14, 0.18, 'exit'],
      ],
    },
    parts: {
      items: {
        stagger: 1,
        tracks: {
          y: [
            [0, 0],
            [6, -0.15, 'grav'],
          ],
          s: [
            [0, 1],
            [6, 0, 'exit'],
          ],
        },
      },
      chunks: {
        stagger: 1,
        reverse: true,
        tracks: {
          c: [
            [0, 0],
            [6, 1, 'exit'],
          ],
          s: [
            [0, 1],
            [6, 0, 'exit'],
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
        [6, -0.1, 'inOut'],
        [14, 0.08, 'inOut'],
        [30, -0.06, 'inOut'],
        [38, 0.02, 'inOut'],
        [46, 0, 'inOut'],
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
    parts: {
      items: {
        delay: 3,
        stagger: 1,
        tracks: {
          y: [
            [0, 0],
            [10, -0.03, 'inOut'],
            [24, 0.02, 'inOut'],
            [34, 0, 'inOut'],
          ],
        },
      },
      chunks: {
        delay: 3,
        stagger: 2,
        reverse: true,
        tracks: {
          x: [
            [0, 0],
            [12, -0.03, 'inOut'],
            [26, 0.02, 'inOut'],
            [36, 0, 'inOut'],
          ],
        },
      },
    },
  },
  // IDLE ("moving hold"; desvios do repouso, s = multiplicador): o glutão rumina — duas mastigadas de borracha
  // e uma respiração lenta —, e a comida boia de leve. Beats (5–10 s): (A) um item escorrega pela borda e cai
  // dentro do funil, que engole, e outro chega do alto com um quique; (B) o funil "engole" (antecipa, estica) e solta um chunk pelo
  // bico com um pop (a pilha é empurrada e espremida). No canto/summary o motor reduz quase só à respiração.
  idle: {
    every: [4, 7],
    loop: {
      dur: 220,
      parts: {
        funnel: {
          tracks: {
            sq: [
              [0, 0],
              [12, 0.035, 'inOut'],
              [22, -0.02, 'inOut'],
              [34, 0.032, 'inOut'],
              [46, -0.012, 'inOut'],
              [60, 0, 'inOut'],
              [140, 0.014, 'sine'],
              [220, 0, 'sine'],
            ],
          },
        },
        items: { stagger: 37, tracks: { y: (f) => 0.006 * Math.sin((2 * Math.PI * f) / 220) } },
      },
    },
    beats: [
      {
        // A: item escorrega pela borda e cai no funil (que engole); outro chega do alto
        mirror: false,
        dur: 66,
        body: {
          rz: [
            [0, 0],
            [24, -1.5, 'inOut'],
            [40, 0, 'inOut'],
            [52, 0, 'hold'],
            [56, 1, 'out'],
            [64, 0, 'inOut'],
          ],
        },
        parts: {
          items: {
            pick: 1, // item0 (azul, na borda esquerda)
            tracks: {
              rz: [
                [0, 0],
                [6, -12, 'inOut'],
                [12, 10, 'inOut'],
                [20, -28, 'inOut'],
                [40, -70, 'in2'],
                [41, 40, 'hold'],
                [52, -6, 'out'],
                [62, 0, 'inOut'],
              ],
              x: [
                [0, 0],
                [20, -0.012, 'inOut'],
                [40, -0.07, 'grav'],
                [41, 0, 'hold'],
              ],
              y: [
                [0, 0],
                [20, 0.006, 'inOut'],
                [40, -0.36, 'grav'],
                [41, 0.09, 'hold'],
                [52, 0, 'grav'],
                [57, 0.02, 'out'],
                [62, 0, 'grav'],
              ],
              s: [
                [0, 1],
                [30, 1, 'hold'],
                [40, 0.2, 'in2'],
                [41, 0, 'hold'],
                [45, 1, 'out'],
              ],
              sq: [
                [50, 0],
                [52, 0.12, 'grav'],
                [55, -0.12, 'out'],
                [62, 0, 'inOut'],
              ],
            },
          },
          funnel: {
            tracks: {
              sq: [
                [0, 0],
                [34, 0, 'hold'],
                [41, 0.06, 'out'],
                [49, -0.03, 'inOut'],
                [56, 0.012, 'inOut'],
                [64, 0, 'inOut'],
              ],
            },
          }, // engole o item
        },
      },
      {
        // B: engole (stretch) e solta um chunk pelo bico com pop
        dur: 46,
        parts: {
          funnel: {
            tracks: {
              sq: [
                [0, 0],
                [8, -0.05, 'inOut'],
                [16, 0.12, 'out'],
                [24, -0.04, 'inOut'],
                [32, 0.01, 'inOut'],
                [38, 0, 'inOut'],
              ],
            },
          },
          items: {
            stagger: 1,
            tracks: {
              y: [
                [0, 0],
                [10, -0.04, 'inOut'],
                [22, 0, 'out'],
              ],
            },
          },
          chunks: {
            delay: 14,
            stagger: 2,
            reverse: true, // de cima (junto do bico) para baixo: o empurrão desce a pilha
            tracks: {
              y: [
                [0, 0],
                [4, -0.03, 'out'],
                [12, 0, 'inOut'],
              ],
              sq: [
                [0, 0],
                [3, 0.25, 'out'],
                [8, -0.15, 'inOut'],
                [14, 0.05, 'inOut'],
                [20, 0, 'inOut'],
              ],
              s: [
                [0, 1],
                [4, 1.12, 'out'],
                [12, 1, 'inOut'],
              ],
            },
          },
        },
      },
    ],
  },
})
