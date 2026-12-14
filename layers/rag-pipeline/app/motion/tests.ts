// Movimento do modelo "tests" (pose-to-pose em frames @60fps; ver motion/index.ts e o SPEC).
import { defineMotion } from '#layers/core/app/utils/defineMotion'
import type { MotionClip, MotionPartTracks } from '#layers/core/types/deck'

/* ------------------------------------------------------------------ tests — "o inspetor confiável"
   Metódico, papel rígido sobre prancheta: quase nada de squash no corpo, tudo em batidas regulares de 6f.
   A prancheta desliza para cima e assenta; o clipe (que chega aberto) fecha com um "clique"; cada linha do
   checklist é conferida (tick estala, depois as barras se escrevem) a cada 6f; o clímax é o carimbo do badge,
   que cai de cima/da frente e amassa no papel — a prancheta inteira acusa o golpe (ação e reação).
   Sai "descarimbando" o badge e deixando a prancheta cair. No move, o clipe balança (follow-through) e o
   badge atrasa e re-carimba de leve no pouso. */
const ROW = 6 // batida do checklist (frames)
const tick = (delay: number): MotionPartTracks => ({
  delay,
  tracks: {
    s: [
      [0, 0],
      [5, 1.25, 'out'],
      [10, 0.94, 'inOut'],
      [14, 1, 'inOut'],
    ],
    rz: [
      [0, -12],
      [6, 4, 'out'],
      [12, 0, 'inOut'],
    ],
  },
})

/* idle — "re-conferência": o inspetor desmarca uma linha, a barra dela esvazia e recarrega (re-roda o teste),
   o tick volta com um carimbinho (a prancheta acusa de leve) e o badge dá uma piscada de aprovação.
   Valores = desvios do repouso (ver MotionIdle em core/types/deck.d.ts). */
const recheck = (i: number): MotionClip => ({
  dur: 70,
  body: {
    rx: [
      [0, 0],
      [12, 3, 'inOut'],
      [30, 3, 'hold'],
      [40, 0, 'inOut'],
    ], // inclina para "ler" a linha
    sq: [
      [0, 0],
      [34, 0, 'hold'],
      [36, -0.015, 'out'],
      [42, 0.005, 'inOut'],
      [50, 0, 'inOut'],
    ],
  },
  parts: {
    ['tick' + i]: {
      tracks: {
        // nunca some (zerar lê como "teste falhou"): recua 0,6 enquanto a barra re-roda e volta carimbando 1,2 → 1
        s: [
          [0, 1],
          [4, 1.06, 'inOut'],
          [10, 0.6, 'inOut'],
          [29, 0.6, 'linear'],
          [33, 1.2, 'out'],
          [38, 0.96, 'inOut'],
          [44, 1, 'inOut'],
        ],
        rz: [
          [0, 0],
          [10, -8, 'inOut'],
          [29, -8, 'linear'],
          [33, 4, 'out'],
          [40, 0, 'inOut'],
        ],
        z: [
          [0, 0],
          [10, 0.03, 'inOut'],
          [29, 0.03, 'linear'],
          [32, 0, 'grav'],
        ],
      },
    },
    // a barra da linha esvazia (f12–19) e recarrega (f24–32); stagger conta na ordem de todas as barras
    bars: {
      pick: [2 * i, 2 * i + 1],
      stagger: ROW / 2,
      delay: 12 - ROW * i,
      tracks: {
        sx: [
          [0, 1],
          [7, 0.04, 'in2'],
          [12, 0.04, 'hold'],
          [20, 1, 'out'],
        ],
      },
    },
    badge: wink(50),
  },
})
function wink(d: number): MotionPartTracks {
  return {
    delay: d,
    tracks: {
      sq: [
        [0, 0],
        [3, -0.28, 'inOut'],
        [7, 0.04, 'inOut'],
        [12, 0, 'inOut'],
      ],
      rz: [
        [0, 0],
        [4, -8, 'inOut'],
        [16, 0, 'inOut'],
      ],
      s: [
        [0, 1],
        [4, 1.06, 'inOut'],
        [12, 1, 'inOut'],
      ],
    },
  }
}

export default defineMotion({
  parts: {
    clip: { match: ['clip', 'clip_top'], pivot: [0, -1, 0] },
    tick0: ['tick_bg0', 'tick0'],
    tick1: ['tick_bg1', 'tick1'],
    tick2: ['tick_bg2', 'tick2'],
    bars: { match: ['bar0', 'bar0b', 'bar1', 'bar1b', 'bar2', 'bar2b'], each: true, pivot: [-1, 0, 0] },
    badge: ['badge', 'badge_tick'],
  },
  enter: {
    dur: 62,
    body: {
      s: [
        [0, 0],
        [8, 0.95, 'out'],
        [14, 1, 'inOut'],
      ],
      // desliza para cima em arco (x e y em curvas diferentes), overshoot curto e seco
      y: [
        [0, -0.15],
        [14, 0.012, 'out'],
        [21, 0, 'inOut'],
      ],
      x: [
        [0, 0.05],
        [18, 0, 'inOut'],
      ],
      // papel rígido: inclina para trás, passa um pouco e assenta
      rx: [
        [0, 12],
        [14, -3, 'out'],
        [22, 0, 'inOut'],
      ],
      // reação ao carimbo (o badge pousa em f42): a prancheta acusa 1–2f DEPOIS do contato
      sq: [
        [0, 0.05],
        [14, -0.03, 'out'],
        [21, 0, 'inOut'],
        [43, 0, 'hold'],
        [45, -0.04, 'out'],
        [52, 0.012, 'inOut'],
        [60, 0, 'inOut'],
      ],
      rz: [
        [0, -4],
        [14, 1.5, 'out'],
        [22, 0, 'inOut'],
        [43, 0, 'hold'],
        [46, -1.2, 'out'],
        [54, 0, 'inOut'],
      ],
    },
    parts: {
      // o clipe chega aberto, abre mais um tico (antecipação) e fecha com um "clique" legível em f8, com rebote
      clip: {
        tracks: {
          rx: [
            [0, 28],
            [4, 34, 'out'],
            [8, 0, 'grav'],
            [12, -5, 'out'],
            [17, 0, 'inOut'],
          ],
          sq: [
            [0, 0.06],
            [7, 0.06, 'linear'],
            [8, -0.25, 'grav'],
            [12, 0.1, 'out'],
            [17, 0, 'inOut'],
          ],
        },
      },
      // checklist: uma linha a cada 6f — o tick estala, as barras da linha se escrevem logo depois
      tick0: tick(8),
      tick1: tick(8 + ROW),
      tick2: tick(8 + 2 * ROW),
      bars: {
        delay: 10,
        stagger: ROW / 2,
        tracks: {
          sx: [
            [0, 0.02],
            [6, 1, 'out'],
          ],
          s: [
            [0, 0],
            [1, 1, 'linear'],
          ],
        },
      },
      // clímax: o badge nasce lá no alto (visível, s 0→1 em 3f), cai por gravidade (8f), carimba (sq −0,25)
      // e só depois do contato gira −15 → +5 → 0
      badge: {
        delay: 34,
        tracks: {
          s: [
            [0, 0],
            [3, 1, 'out'],
          ],
          y: [
            [0, 0.45],
            [8, 0, 'grav'],
            [12, 0.015, 'out'],
            [16, 0, 'grav'],
          ],
          z: [
            [0, 0.08],
            [8, 0, 'grav'],
          ],
          sq: [
            [0, 0],
            [7, 0.12, 'grav'],
            [8, -0.25, 'out'],
            [13, 0.05, 'inOut'],
            [20, 0, 'inOut'],
          ],
          rz: [
            [0, -15],
            [8, -15, 'linear'],
            [12, 5, 'out'],
            [19, 0, 'inOut'],
          ],
        },
      },
    },
  },
  exit: {
    body: {
      s: [
        [0, 1],
        [3, 1.02, 'inOut'],
        [14, 0, 'exit'],
      ],
      y: [
        [0, 0],
        [3, 0.015, 'inOut'],
        [14, -0.1, 'exit'],
      ],
      sq: [
        [0, 0],
        [3, -0.04, 'inOut'],
        [14, 0.1, 'exit'],
      ],
    },
    parts: {
      // "descarimba": o badge desgruda e sobe sumindo antes da prancheta
      badge: {
        tracks: {
          y: [
            [0, 0],
            [7, 0.15, 'exit'],
          ],
          s: [
            [0, 1],
            [2, 1.08, 'inOut'],
            [7, 0, 'exit'],
          ],
          rz: [
            [0, 0],
            [7, 12, 'exit'],
          ],
        },
      },
      clip: {
        tracks: {
          rx: [
            [0, 0],
            [5, 18, 'inOut'],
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
        [6, -0.06, 'inOut'],
        [14, 0.04, 'inOut'],
        [30, -0.04, 'inOut'],
        [38, 0, 'inOut'],
      ],
      // papel rígido: inclina menos que o preset
      rz: [
        [0, 0],
        [6, -1.5, 'inOut'],
        [14, 4, 'inOut'],
        [28, -3, 'inOut'],
        [38, 1, 'inOut'],
        [46, 0, 'inOut'],
      ],
    },
    parts: {
      // o clipe é articulado: abre um pouco na arrancada e balança até fechar (follow-through)
      clip: {
        delay: 4,
        tracks: {
          rx: [
            [0, 0],
            [8, 12, 'inOut'],
            [18, -5, 'inOut'],
            [28, 2, 'inOut'],
            [36, 0, 'inOut'],
          ],
        },
      },
      // o badge atrasa na viagem e re-carimba de leve no pouso
      badge: {
        delay: 2,
        tracks: {
          x: [
            [0, 0],
            [10, -0.03, 'inOut'],
            [24, 0.02, 'inOut'],
            [32, 0, 'inOut'],
          ],
          sq: [
            [0, 0],
            [26, 0, 'hold'],
            [29, -0.12, 'out'],
            [35, 0.03, 'inOut'],
            [42, 0, 'inOut'],
          ],
        },
      },
    },
  },
  idle: {
    every: [5, 10],
    // respiração (chão comum): ±0,015 em 3,5 s
    loop: {
      dur: 210,
      body: {
        sq: [
          [0, 0],
          [52, 0.015, 'sine'],
          [157, -0.015, 'sine'],
          [210, 0, 'sine'],
        ],
      },
    },
    beats: [
      recheck(0),
      recheck(1),
      recheck(2),
      // só a piscada de aprovação, com um "tique" do clipe
      {
        dur: 30,
        parts: {
          badge: wink(4),
          clip: {
            tracks: {
              rx: [
                [0, 0],
                [3, 10, 'inOut'],
                [6, -3, 'in2'],
                [11, 0, 'inOut'],
              ],
            },
          },
        },
      },
    ],
  },
})
