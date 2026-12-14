// Movimento do modelo "cover" (pose-to-pose em frames @60fps; ver motion/index.ts e o SPEC).
import { defineMotion } from '#layers/core/app/utils/defineMotion'

/* ------------------------------------------------------------------ cover — "o anfitrião"
   Quente e acolhedor. O documento é "jogado" para cima e pousa no palco (arco, squash no contato); o balão
   nasce do documento a partir da ponta (pivô no rabicho), os acentos voam do centro como confete e as linhas
   do documento se escrevem. Sai agachando e pulando para fora, recolhendo os acentos antes. */
export default defineMotion({
  parts: {
    doc: 'doc',
    bubble: { match: 'bubble', pivot: [-0.75, -1, 0] },
    accs: { match: ['acc_red', 'acc_yellow', 'acc_green'], each: true, anchor: 'doc' },
    lines: { match: /^docline\d$/, each: true, pivot: [-1, 0, 0] },
  },
  // idle "anfitrião": respira; os acentos flutuam fora de fase como uma plateia à espera. Às vezes o balão
  // "digita" (três pulsos), fala (pulinho com squash) e os acentos reagem (um quica, outro gira);
  // noutras, uma linha do documento se apaga e se reescreve. Valores = desvio do repouso.
  idle: {
    every: [5, 9],
    loop: {
      dur: 240,
      body: {
        sq: [
          [0, -0.012],
          [120, 0.012, 'sine'],
          [240, -0.012, 'sine'],
        ],
      },
      parts: {
        accs: {
          stagger: 40,
          tracks: {
            y: [
              [0, 0],
              [60, 0.02, 'sine'],
              [120, 0, 'sine'],
            ],
          },
        },
      },
    },
    beats: [
      {
        parts: {
          bubble: {
            tracks: {
              s: [
                [0, 1],
                [4, 1.08, 'out'],
                [8, 1, 'inOut'],
                [12, 1.08, 'out'],
                [16, 1, 'inOut'],
                [20, 1.08, 'out'],
                [24, 1, 'inOut'],
              ],
              y: [
                [0, 0],
                [30, 0],
                [36, 0.06, 'out'],
                [44, 0, 'grav'],
                [52, 0, 'inOut'],
              ],
              sq: [
                [0, 0],
                [30, 0],
                [34, 0.05, 'out'],
                [43, 0.02, 'grav'],
                [45, -0.06, 'out'],
                [52, 0, 'inOut'],
              ],
            },
          },
          accs: {
            delay: 46,
            stagger: 4,
            tracks: {
              y: [
                [0, 0],
                [6, 0.05, 'out'],
                [12, 0, 'grav'],
              ],
            },
          },
        },
      },
      {
        parts: {
          accs: {
            pick: 1,
            tracks: {
              rz: [
                [0, 0],
                [8, -12, 'inOut'],
                [30, 360, 'out'],
                [38, 360, 'hold'],
                [39, 0, 'hold'],
              ],
            },
          },
        },
      }, // um acento gira de alegria (360° ≡ 0°: o degrau final evita desenrolar)
      {
        mirror: false,
        parts: {
          lines: {
            pick: 2,
            tracks: {
              sx: [
                [0, 1],
                [8, 0.02, 'inOut'],
                [14, 0.02, 'hold'],
                [26, 1, 'out'],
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
        [8, 0.9, 'out'],
        [16, 1, 'inOut'],
      ],
      y: [
        [0, -0.14],
        [8, 0.07, 'out'],
        [16, 0.1, 'out'],
        [27, 0, 'grav'],
        [36, 0.012, 'out'],
        [44, 0, 'inOut'],
      ],
      sq: [
        [0, 0.1],
        [8, 0.16, 'out'],
        [16, 0, 'inOut'],
        [26, 0.08, 'grav'],
        [30, -0.13, 'out'],
        [38, 0.04, 'inOut'],
        [48, 0, 'inOut'],
      ],
      rz: [
        [0, -9],
        [16, 3, 'inOut'],
        [30, -1.5, 'inOut'],
        [44, 0, 'inOut'],
      ],
    },
    parts: {
      bubble: {
        delay: 19,
        tracks: {
          s: [
            [0, 0],
            [9, 1.16, 'out'],
            [15, 0.95, 'inOut'],
            [22, 1, 'inOut'],
          ],
          rz: [
            [0, -28],
            [9, 7, 'out'],
            [17, -2, 'inOut'],
            [26, 0, 'inOut'],
          ],
        },
      },
      accs: {
        delay: 30,
        stagger: 4,
        tracks: {
          c: [
            [0, 1],
            [12, -0.06, 'out'],
            [18, 0, 'inOut'],
          ],
          s: [
            [0, 0],
            [8, 1.25, 'out'],
            [14, 0.92, 'inOut'],
            [20, 1, 'inOut'],
          ],
          y: [
            [0, 0],
            [6, 0.07, 'out'],
            [12, 0, 'grav'],
          ],
          z: [
            [0, -0.12],
            [10, 0, 'out'],
          ],
        },
      },
      // as linhas se escrevem durante o arremesso (overlapping): sem 'página em branco' parada no ápice
      lines: {
        delay: 3,
        stagger: 3,
        tracks: {
          sx: [
            [0, 0.02],
            [10, 1, 'out'],
          ],
          s: [
            [0, 0],
            [2, 1, 'linear'],
          ],
        },
      },
    },
  },
  exit: {
    // agacha (f0–4), pula para cima (out, f4–10) e some no ar (exit, f8–16): 16f no total
    body: {
      sq: [
        [0, 0],
        [4, -0.13, 'inOut'],
        [9, 0.18, 'out'],
        [16, 0.08, 'inOut'],
      ],
      y: [
        [0, 0],
        [4, -0.03, 'inOut'],
        [10, 0.35, 'out'],
        [16, 0.42, 'linear'],
      ],
      s: [
        [0, 1],
        [4, 1.02, 'inOut'],
        [8, 1.02, 'hold'],
        [16, 0, 'exit'],
      ],
    },
    parts: {
      accs: {
        stagger: 1,
        tracks: {
          c: [
            [0, 0],
            [7, 1, 'exit'],
          ],
          s: [
            [0, 1],
            [7, 0, 'exit'],
          ],
        },
      },
      bubble: {
        delay: 1,
        tracks: {
          s: [
            [0, 1],
            [8, 0, 'exit'],
          ],
          rz: [
            [0, 0],
            [8, -20, 'exit'],
          ],
        },
      },
    },
  },
})
