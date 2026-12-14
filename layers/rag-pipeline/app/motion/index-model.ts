// Movimento do modelo "index" (pose-to-pose em frames @60fps; ver motion/index.ts e o SPEC).
// (arquivo index-model.ts porque motion/index.ts é o registro)
import { defineMotion } from '#layers/core/app/utils/defineMotion'
import type { MotionPartDef, MotionPartTracks } from '#layers/core/types/deck'

/* ------------------------------------------------------------------ index — "o arquivista pesado"
   Sólido, lento para começar, assenta quase sem oscilar. O banco se empilha: três discos caem por gravidade
   (parábola `fall`), batem com squash pesado e o disco de baixo "sente" o impacto do de cima (overlapping). As cintas
   abraçam o cilindro, os colchetes se abrem e as barras do vetor "carregam" de baixo para cima; por fim os
   tokens caem um a um sobre o topo e assentam balançando de leve. Sai desmontando de cima para baixo.
   Os tokens são grupos irmãos (tokN + tokN_t): uma peça por token (each agruparia nó a nó). */
// queda por gravidade (parábola: começa parado e chega no máximo da velocidade em T frames)
const fall = (h: number, T: number) => (f: number) => (f <= 0 ? h : f >= T ? 0 : h * (1 - (f / T) ** 2))
const TOKS = [0, 1, 2, 3]
const tokParts = Object.fromEntries(
  TOKS.map((i): [string, MotionPartDef] => [`tok${i}`, { match: [`tok${i}`, `tok${i}_t`], pivot: [0, -1, 0] }]),
)

// token: cai, bate (squash), balança no pivô da base e assenta; sinal do balanço alterna por token
const tokEnter = (i: number): MotionPartTracks => ({
  delay: 29 + 3 * i,
  tracks: {
    s: [
      [0, 0],
      [3, 1, 'out'],
    ],
    y: fall(0.13, 9),
    sq: [
      [0, 0.06],
      [9, 0.05, 'grav'],
      [11, -0.07, 'out'],
      [17, 0, 'inOut'],
    ],
    rz: [
      [0, i % 2 ? -6 : 6],
      [9, i % 2 ? -4 : 4, 'grav'],
      [14, i % 2 ? 1 : -1, 'inOut'],
      [18, 0, 'inOut'],
    ],
  },
})
// saída: o token salta para cima e some (acelerando); de cima para baixo, então primeiro
const tokExit = (i: number): MotionPartTracks => ({
  delay: i % 2,
  tracks: {
    y: [
      [0, 0],
      [6, 0.12, 'exit'],
    ],
    s: [
      [0, 1],
      [6, 0, 'exit'],
    ],
  },
})
// move: os tokens (leves, soltos no topo) ficam para trás e depois passam do ponto (drag + follow-through)
const tokMove = (i: number): MotionPartTracks => ({
  delay: 4 + 2 * i,
  tracks: {
    x: [
      [0, 0],
      [12, -0.03, 'inOut'],
      [28, 0.018, 'inOut'],
      [40, 0, 'inOut'],
    ],
    rz: [
      [0, 0],
      [12, 5, 'inOut'],
      [28, -3, 'inOut'],
      [40, 0, 'inOut'],
    ],
  },
})
const per = (fn: (i: number) => MotionPartTracks) => Object.fromEntries(TOKS.map((i) => [`tok${i}`, fn(i)]))

export default defineMotion({
  parts: {
    discs: { match: ['disc0', 'disc1', 'disc2'], each: true, pivot: [0, -1, 0] },
    bands: { match: ['band0', 'band1'], each: true },
    brkL: { match: 'brkL', pivot: [0, 0, 0] },
    brkR: { match: 'brkR', pivot: [0, 0, 0] },
    vecs: { match: ['vec0', 'vec1', 'vec2', 'vec3', 'vec4', 'vec5'], each: true, pivot: [0, -1, 0] },
    ...tokParts,
  },
  // idle "arquivista pesado": quase imóvel. Respira devagar; as barras do vetor pulsam como um equalizador
  // sonolento; de vez em quando confere uma "gaveta" (um disco gira e volta pesado) ou um token escapa do lugar
  // e volta com um "tum" que o disco de cima sente. Valores = desvio do repouso (s/sx em base 1; sq/y/rz em base 0).
  idle: {
    every: [6, 10],
    loop: {
      dur: 270, // 4,5 s
      body: {
        sq: [
          [0, -0.012],
          [135, 0.012, 'sine'],
          [270, -0.012, 'sine'],
        ],
      },
      parts: {
        vecs: {
          stagger: 9,
          tracks: {
            s: [
              [0, 1],
              [60, 1.06, 'sine'],
              [120, 1, 'sine'],
            ],
          },
        },
      },
    },
    beats: [
      // gaveta conferida: disco gira devagar, segura, volta e assenta com peso
      {
        parts: {
          discs: {
            pick: 1,
            tracks: {
              ry: [
                [0, 0],
                [24, 28, 'inOut'],
                [40, 28, 'hold'],
                [62, 0, 'inOut'],
              ],
              sq: [
                [0, 0],
                [60, 0],
                [64, -0.03, 'out'],
                [74, 0, 'inOut'],
              ],
            },
          },
        },
      },
      {
        parts: {
          discs: {
            pick: 2,
            tracks: {
              ry: [
                [0, 0],
                [24, -24, 'inOut'],
                [40, -24, 'hold'],
                [62, 0, 'inOut'],
              ],
              sq: [
                [0, 0],
                [60, 0],
                [64, -0.03, 'out'],
                [74, 0, 'inOut'],
              ],
            },
          },
        },
      },
      // token escapa e volta com "tum": sobe inclinando, cai por gravidade, squash; o disco de cima reage
      {
        mirror: false,
        parts: {
          tok2: {
            tracks: {
              y: [
                [0, 0],
                [14, 0.07, 'out'],
                [18, 0.07, 'hold'],
                [27, 0, 'grav'],
              ],
              rz: [
                [0, 0],
                [14, -9, 'out'],
                [27, 0, 'in2'],
              ],
              sq: [
                [0, 0],
                [26, 0],
                [29, -0.09, 'out'],
                [38, 0.01, 'inOut'],
                [44, 0, 'inOut'],
              ],
            },
          },
          discs: {
            pick: 2,
            delay: 27,
            tracks: {
              sq: [
                [0, 0],
                [3, -0.025, 'out'],
                [12, 0, 'inOut'],
              ],
            },
          },
        },
      },
    ],
  },
  enter: {
    dur: 56, // tracks-função (fall) não contam na duração automática
    body: {
      // o banco materializa enquanto o 1º disco começa a cair; o acento é o pouso do 3º disco (f22):
      // o conjunto inteiro afunda um pouco e volta sem oscilar
      s: [
        [0, 0],
        [6, 1, 'out'],
      ],
      sq: [
        [0, 0],
        [22, 0, 'hold'],
        [26, -0.045, 'out'],
        [36, 0.006, 'inOut'],
        [44, 0, 'inOut'],
      ],
    },
    parts: {
      // cada disco: estica na queda (gravidade, `fall`), thud no contato (f10), assenta quase sem rebote;
      // em f16 (local) o disco de cima pousa nele → squash de reação
      discs: {
        stagger: 6,
        tracks: {
          s: [
            [0, 0],
            [4, 1, 'out'],
          ],
          y: fall(0.3, 10),
          sq: [
            [0, 0.05],
            [10, 0.07, 'grav'],
            [13, -0.12, 'out'],
            [16, -0.03, 'inOut'],
            [18, -0.045, 'out'],
            [25, 0.006, 'inOut'],
            [32, 0, 'inOut'],
          ],
        },
      },
      // cintas: "abraçam" o cilindro (crescem em x a partir do centro) com overshoot curto
      bands: {
        delay: 23,
        stagger: 3,
        tracks: {
          s: [
            [0, 0],
            [1, 1, 'linear'],
          ],
          sx: [
            [0, 0.02],
            [8, 1.05, 'out'],
            [14, 1, 'inOut'],
          ],
        },
      },
      // colchetes do vetor: nascem e se afastam para fora, abrindo espaço para as barras
      brkL: {
        delay: 24,
        tracks: {
          s: [
            [0, 0],
            [6, 1, 'out'],
          ],
          x: [
            [0, 0.05],
            [9, -0.006, 'out'],
            [15, 0, 'inOut'],
          ],
        },
      },
      brkR: {
        delay: 24,
        tracks: {
          s: [
            [0, 0],
            [6, 1, 'out'],
          ],
          x: [
            [0, -0.05],
            [9, 0.006, 'out'],
            [15, 0, 'inOut'],
          ],
        },
      },
      // barras do vetor "carregam" de baixo para cima (pivô na base)
      vecs: {
        delay: 27,
        stagger: 3,
        tracks: {
          s: [
            [0, 0],
            [5, 1.15, 'out'],
            [10, 1, 'inOut'],
          ],
        },
      },
      ...per(tokEnter),
    },
  },
  exit: {
    body: {
      // agacha curto (pesado, 3f sem hold), afunda e some acelerando: 12f
      sq: [
        [0, 0],
        [3, -0.06, 'inOut'],
        [12, 0.1, 'exit'],
      ],
      s: [
        [0, 1],
        [3, 1.02, 'out'],
        [12, 0, 'exit'],
      ],
      y: [
        [0, 0],
        [3, -0.015, 'inOut'],
        [12, 0.06, 'exit'],
      ],
    },
    parts: {
      ...per(tokExit),
      vecs: {
        stagger: 1,
        reverse: true,
        tracks: {
          s: [
            [0, 1],
            [5, 0, 'exit'],
          ],
        },
      },
      brkL: {
        delay: 1,
        tracks: {
          s: [
            [0, 1],
            [5, 0, 'exit'],
          ],
        },
      },
      brkR: {
        delay: 1,
        tracks: {
          s: [
            [0, 1],
            [5, 0, 'exit'],
          ],
        },
      },
      bands: {
        delay: 2,
        stagger: 1,
        reverse: true,
        tracks: {
          s: [
            [0, 1],
            [5, 0, 'exit'],
          ],
        },
      },
      discs: {
        delay: 1,
        stagger: 2,
        reverse: true,
        tracks: {
          y: [
            [0, 0],
            [7, 0.1, 'exit'],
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
    // preset com amplitudes ×0,6 e arranque mais lento (pesado)
    arc: 0.07,
    body: {
      p: [
        [0, 0],
        [8, -0.015, 'inOut'],
        [32, 1.006, 'std'],
        [42, 1, 'inOut'],
      ],
      sq: [
        [0, 0],
        [8, -0.05, 'inOut'],
        [16, 0.035, 'inOut'],
        [32, -0.03, 'inOut'],
        [42, 0, 'inOut'],
      ],
      rz: [
        [0, 0],
        [8, -1.2, 'inOut'],
        [16, 3, 'inOut'],
        [30, -2.4, 'inOut'],
        [40, 0.6, 'inOut'],
        [48, 0, 'inOut'],
      ],
    },
    parts: per(tokMove),
  },
})
