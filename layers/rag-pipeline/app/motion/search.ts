// Movimento do modelo "search" (pose-to-pose em frames @60fps; ver motion/index.ts e o SPEC).
import { defineMotion } from '#layers/core/app/utils/defineMotion'
import { settle } from '#layers/core/app/lib/motion'

/* ------------------------------------------------------------------ search — "o detetive curioso"
   Alerta e rápido. A lupa entra num arco (vindo de cima/à frente), girada como se balançasse pelo cabo; o cabo
   atrasa (overlapping), os resultados (pontos) "aparecem" na lente um a um, o brilho cintila e a lupa dá
   uma olhada para os lados (ação secundária). Sai com um olhar rápido e um "zip" para trás. */
export default defineMotion({
  parts: {
    handle: { match: ['handle', 'collar'], pivot: [-1, 1, 0] },
    dots: { match: ['dot0', 'dot1', 'dot2'], each: true },
    shine: 'shine',
  },
  enter: {
    body: {
      s: [
        [0, 0],
        [10, 0.9, 'out'],
        [18, 1.04, 'inOut'],
        [26, 1, 'inOut'],
      ],
      x: [
        [0, 0.4],
        [20, -0.03, 'out'],
        [30, 0, 'inOut'],
      ],
      y: [
        [0, 0.25],
        [20, 0, 'inOut'],
      ],
      rz: [
        [0, -32],
        [18, 9, 'out'],
        [27, -3, 'inOut'],
        [36, 0, 'inOut'],
      ],
      sq: [
        [0, 0.1],
        [18, -0.07, 'inOut'],
        [26, 0.02, 'inOut'],
        [32, 0, 'inOut'],
      ],
      ry: [
        [30, 0],
        [40, -13, 'inOut'],
        [50, 7, 'inOut'],
        [60, 0, 'inOut'],
      ],
    },
    parts: {
      handle: { delay: 4, tracks: { rz: settle(0, 22, 0, { zeta: 0.32, hz: 2.2 }) } },
      dots: {
        delay: 18,
        stagger: 5,
        tracks: {
          s: [
            [0, 0],
            [7, 1.3, 'out'],
            [12, 0.9, 'inOut'],
            [16, 1, 'inOut'],
          ],
        },
      },
      // reflexo fica preso à lente (não gira em torno de si): só um brilho curto, esticando ao longo do arco
      shine: {
        delay: 36,
        tracks: {
          s: [
            [0, 1],
            [5, 1.1, 'out'],
            [12, 1, 'inOut'],
          ],
          sx: [
            [0, 1],
            [5, 1.12, 'out'],
            [12, 1, 'inOut'],
          ],
        },
      },
    },
    dur: 64,
  },
  exit: {
    // olhar rápido (3f) e "zip" para fora e PARA CIMA (y +0,25 compensa o encolher na base; rz contido, porque
    // ao voltar o motor espelha x/rz/ry e o zip não pode mergulhar no conteúdo do slide)
    body: {
      ry: [
        [0, 0],
        [3, 12, 'inOut'],
      ],
      s: [
        [0, 1],
        [3, 1.04, 'inOut'],
        [14, 0, 'exit'],
      ],
      x: [
        [2, 0],
        [14, -0.2, 'exit'],
      ],
      y: [
        [0, 0],
        [14, 0.32, 'exit'],
      ],
      rz: [
        [0, 0],
        [3, -4, 'inOut'],
        [14, 10, 'exit'],
      ],
      sq: [
        [0, 0],
        [3, -0.08, 'inOut'],
        [11, 0.14, 'exit'],
      ],
    },
    parts: {
      dots: {
        stagger: 1,
        reverse: true,
        tracks: {
          s: [
            [0, 1],
            [5, 0, 'exit'],
          ],
        },
      },
    },
  },
  // idle ("moving hold"): respira sempre; de vez em quando uma pequena cena de detetive. Valores = desvio do
  // repouso (somados à pose parada); a amplitude cai para ~0.4 no canto/summary. Espelhado ao acaso (olha
  // primeiro para um lado ou para o outro).
  idle: {
    loop: {
      body: {
        sq: [
          [0, -0.015],
          [105, 0.015, 'sine'],
          [210, -0.015, 'sine'],
        ],
      },
    }, // respiração, 3,5 s
    every: [5, 10],
    beats: [
      // a cena: olha para os lados → inclina desconfiado → aproxima de um ponto → o ponto brilha → pulinho satisfeito
      {
        body: {
          ry: [
            [0, 0],
            [18, -20, 'inOut'],
            [40, -20, 'linear'],
            [58, 16, 'inOut'],
            [80, 16, 'linear'],
            [98, 0, 'inOut'],
          ],
          rz: [
            [0, 0],
            [18, 2, 'inOut'],
            [58, -2, 'inOut'],
            [98, -7, 'inOut'],
            [124, -7, 'linear'],
            [146, 0, 'inOut'],
          ],
          s: [
            [124, 1],
            [146, 1.07, 'inOut'],
            [190, 1.07, 'linear'],
            [204, 1, 'inOut'],
          ],
          rx: [
            [124, 0],
            [146, 9, 'inOut'],
            [190, 9, 'linear'],
            [204, 0, 'inOut'],
          ],
          y: [
            [204, 0],
            [212, -0.012, 'inOut'],
            [222, 0.06, 'out'],
            [234, 0, 'grav'],
            [252, 0, 'inOut'],
          ],
          sq: [
            [204, 0],
            [212, -0.07, 'inOut'],
            [220, 0.06, 'out'],
            [232, 0, 'inOut'],
            [236, -0.06, 'out'],
            [252, 0, 'inOut'],
          ],
        },
        parts: {
          // o cabo atrasa nos giros (overlapping)
          handle: {
            delay: 5,
            tracks: {
              rz: [
                [0, 0],
                [18, 6, 'inOut'],
                [40, 6, 'linear'],
                [58, -5, 'inOut'],
                [80, -5, 'linear'],
                [98, 0, 'inOut'],
                [222, 0],
                [230, 8, 'out'],
                [252, 0, 'inOut'],
              ],
            },
          },
          // o ponto do meio "acende" quando ele chega perto
          dots: {
            pick: 1,
            delay: 150,
            tracks: {
              s: [
                [0, 1],
                [8, 1.5, 'out'],
                [22, 1.2, 'inOut'],
                [44, 1, 'inOut'],
              ],
            },
          },
          shine: {
            delay: 156,
            tracks: {
              s: [
                [0, 1],
                [6, 1.08, 'out'],
                [18, 1, 'inOut'],
              ],
              sx: [
                [0, 1],
                [6, 1.1, 'out'],
                [18, 1, 'inOut'],
              ],
            },
          }, // brilho preso à lente, sem giro
        },
      },
      // olhadinha curta para um lado
      {
        body: {
          ry: [
            [0, 0],
            [14, -14, 'inOut'],
            [44, -14, 'linear'],
            [60, 0, 'inOut'],
          ],
          rz: [
            [0, 0],
            [14, -2, 'inOut'],
            [60, 0, 'inOut'],
          ],
        },
        parts: {
          handle: {
            delay: 4,
            tracks: {
              rz: [
                [0, 0],
                [14, 5, 'inOut'],
                [44, 5, 'linear'],
                [60, 0, 'inOut'],
              ],
            },
          },
        },
      },
    ],
  },
})
