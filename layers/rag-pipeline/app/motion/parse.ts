// Movimento do modelo "parse" (pose-to-pose em frames @60fps; ver motion/index.ts e o SPEC).
import { defineMotion } from '#layers/core/app/utils/defineMotion'

/* ------------------------------------------------------------------ parse — "o organizador meticuloso"
   Preciso, papel rígido: pouco squash, chegadas secas com overshoot curto. O documento pousa, a seta "aponta"
   e os blocos tipados são distribuídos do documento para as prateleiras em cascata, como cartas. Na saída,
   os blocos voltam para dentro do documento (ordem inversa) e ele some. No move, os blocos atrasam (drag). */
export default defineMotion({
  parts: {
    doc: 'doc001',
    chev: { match: 'chev', pivot: [-1, 0, 0] },
    blocks: { match: ['b_heading', 'b_para', 'b_table', 'b_list'], each: true, anchor: 'doc001' },
  },
  // idle "organizador perfeccionista": respira pouco (papel rígido). Às vezes um bloco escorrega torto, ele
  // "percebe" (pausa), dá um empurrãozinho e o bloco volta com um settle curto; noutras confere os blocos
  // um a um (toque leve, como quem conta cartas) e a seta aponta. Valores = desvio do repouso.
  idle: {
    every: [5, 9],
    loop: {
      body: {
        sq: [
          [0, -0.01],
          [105, 0.01, 'sine'],
          [210, -0.01, 'sine'],
        ],
      },
    },
    beats: [
      {
        mirror: false,
        parts: {
          blocks: {
            pick: 2,
            tracks: {
              rz: [
                [0, 0],
                [10, 6, 'out'],
                [34, 6, 'hold'],
                [44, -1.5, 'out'],
                [54, 0, 'inOut'],
              ],
              x: [
                [0, 0],
                [10, 0.02, 'out'],
                [34, 0.02, 'hold'],
                [44, -0.004, 'out'],
                [54, 0, 'inOut'],
              ],
            },
          },
          chev: {
            delay: 18,
            tracks: {
              rz: [
                [0, 0],
                [10, -6, 'inOut'],
                [16, -6, 'hold'],
                [26, 0, 'inOut'],
              ],
            },
          }, // "olha" para o bloco
        },
        body: {
          sq: [
            [0, 0],
            [34, 0],
            [38, -0.02, 'inOut'],
            [44, 0.01, 'out'],
            [52, 0, 'inOut'],
          ],
        },
      },
      {
        parts: {
          blocks: {
            stagger: 5,
            tracks: {
              y: [
                [0, 0],
                [5, 0.025, 'out'],
                [11, 0, 'grav'],
              ],
              s: [
                [0, 1],
                [5, 1.04, 'out'],
                [11, 1, 'in2'],
              ],
            },
          },
          chev: {
            delay: 24,
            tracks: {
              x: [
                [0, 0],
                [5, 0.03, 'out'],
                [12, 0, 'inOut'],
              ],
            },
          },
        },
      },
    ],
  },
  enter: {
    body: {
      s: [
        [0, 0],
        [12, 1.04, 'out'],
        [19, 1, 'inOut'],
      ],
      sq: [
        [0, 0.08],
        [12, -0.05, 'out'],
        [19, 0, 'inOut'],
      ],
      y: [
        [0, -0.05],
        [12, 0, 'out'],
      ],
    },
    parts: {
      doc: {
        tracks: {
          rz: [
            [0, -7],
            [12, 2, 'out'],
            [20, 0, 'inOut'],
          ],
        },
      },
      chev: {
        delay: 10,
        tracks: {
          s: [
            [0, 0],
            [5, 1, 'out'],
          ],
          sx: [
            [0, 0.3],
            [6, 1.35, 'out'],
            [12, 1, 'inOut'],
          ],
          x: [
            [0, -0.05],
            [6, 0.03, 'out'],
            [12, 0, 'inOut'],
          ],
        },
      },
      blocks: {
        delay: 11,
        stagger: 3,
        tracks: {
          c: [
            [0, 1],
            [11, -0.07, 'out'],
            [17, 0, 'inOut'],
          ],
          s: [
            [0, 0.3],
            [9, 1.06, 'out'],
            [15, 1, 'inOut'],
          ],
          rz: [
            [0, 12],
            [11, -4, 'out'],
            [19, 0, 'inOut'],
          ],
        },
      },
    },
  },
  exit: {
    // começa em f0 (antecipação de 3f sem hold) e some em 14f; os blocos recolhem por cima
    body: {
      s: [
        [0, 1],
        [3, 1.03, 'out'],
        [14, 0, 'exit'],
      ],
      sq: [
        [0, 0],
        [3, -0.06, 'inOut'],
        [14, 0.1, 'exit'],
      ],
    },
    parts: {
      blocks: {
        stagger: 1,
        reverse: true,
        tracks: {
          c: [
            [0, 0],
            [7, 1, 'exit'],
          ],
          s: [
            [0, 1],
            [7, 0.2, 'exit'],
          ],
        },
      },
      chev: {
        tracks: {
          sx: [
            [0, 1],
            [5, 0, 'exit'],
          ],
        },
      },
    },
  },
  move: {
    arc: 0.08,
    body: {
      p: [
        [0, 0],
        [6, -0.02, 'inOut'],
        [28, 1.008, 'std'],
        [36, 1, 'inOut'],
      ],
      sq: [
        [0, 0],
        [6, -0.05, 'inOut'],
        [14, 0.04, 'inOut'],
        [28, -0.03, 'inOut'],
        [36, 0, 'inOut'],
      ],
      rz: [
        [0, 0],
        [6, -1.5, 'inOut'],
        [14, 3, 'inOut'],
        [28, -2.5, 'inOut'],
        [38, 0, 'inOut'],
      ],
    },
    parts: {
      blocks: {
        delay: 3,
        stagger: 2,
        tracks: {
          x: [
            [0, 0],
            [10, -0.04, 'inOut'],
            [24, 0.025, 'inOut'],
            [34, 0, 'inOut'],
          ],
        },
      },
    },
  },
})
