# Como criar uma apresentação

Cada apresentação é uma Nuxt layer em `layers/<slug>/`. O `slug` é o nome da pasta, a rota (`/<slug>`)
e o prefixo dos assets e do CSS. O motor (`layers/core`) cuida do palco, da navegação, dos tipos de
slide, das demos e da cena 3D. A layer da apresentação só fornece conteúdo.

Para um exemplo completo, veja `layers/rag-pipeline/`.

## 1. Gerar a layer

```bash
node scripts/new-deck.ts minha-apresentacao "Minha apresentação" --dry-run   # mostra o que seria criado
node scripts/new-deck.ts minha-apresentacao "Minha apresentação" [--with-3d] [--no-agenda]
```

- O slug tem que ser kebab-case (`a-z`, `0-9`, `-`). `dev`, `index`, `_nuxt` e `decks` são reservados (e não dá para usar `core`, que já é uma layer).
- `--with-3d` cria `public/decks/<slug>/models/` e deixa um bloco `scene` comentado em `deck.ts`.
- `--no-agenda` gera o modelo sem o slide de agenda.

Arquivos gerados:

```
layers/minha-apresentacao/
  nuxt.config.ts                     export default defineNuxtConfig({ components: [] })
  app/deck.ts                        slides (e cena 3D, opcional)
  app/app.config.ts                  metadados para o diretório
  app/pages/minha-apresentacao.vue   <DeckPlayer :deck="deck" />  (import deck from '../deck')
  public/decks/minha-apresentacao/   assets, servidos em /decks/minha-apresentacao/...
```

Com `npm run dev` rodando, o Nuxt detecta a layer nova e reinicia. Depois disso, a apresentação abre em
http://127.0.0.1:3210/minha-apresentacao.

O módulo `layers/core/modules/decks.ts` registra como apresentação toda layer que tem `app/deck.{js,ts}`.
No dev e no build, ele também confere a estrutura e mostra **avisos** (o build não falha) quando:

- o slug é inválido, reservado (`dev`, `index`, `_nuxt`, `decks`) ou duplicado;
- falta a página `app/pages/<slug>.vue` (ou `app/pages/<slug>/index.vue`);
- falta o `app/app.config.ts` com a chave `decks['<slug>']`;
- `public/` contém algo além de `decks/<slug>/`.

Se não houver nenhum aviso, aparece `✔ N apresentações: ...`.

## 2. Editar `app/deck.ts`

```ts
import { defineDeck } from '#layers/core/app/utils/defineDeck'

export default defineDeck({
  slug: 'minha-apresentacao', // igual ao nome da pasta
  title: 'Minha apresentação', // título da aba
  footer: 'Minha apresentação', // rodapé (padrão: title)
  chromeless: ['title', 'end'], // ids de slides sem rodapé e sem numeração
  slides: [/* ... */],
  demos: {/* opcional, ver §4 */},
  scene: {/* opcional, ver §5 */},
})
```

Os tipos completos estão em `layers/core/types/deck.d.ts`. Cada slide precisa de um `id` único: ele
aparece em `data-id`, serve de chave do layout 3D e é o destino dos links `go`/`target`.

## 3. Tipos de slide

Os campos marcados como HTML são renderizados com `v-html` e aceitam `<br>`, `<code>` e similares.
Um "dot" é um par `[accent, rótulo]`, e `accent` vale `'blue' | 'red' | 'yellow' | 'green'`.

| `type`    | campos                                                                                                 | observações                                                                                                                                |
| --------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `title`   | `kicker?`, `title` (HTML), `lede?`, `tags?: Dot[]`                                                     | capa com a barra de cores                                                                                                                  |
| `agenda`  | `kicker?`, `title` (HTML), `cols: [{ go, n, title (HTML), items: Dot[] }]`                             | clicar numa coluna vai para o slide `go`                                                                                                   |
| `divider` | `num`, `title` (HTML), `sub?`, `steps?: Dot[]`                                                         | divisória de seção, com um número grande                                                                                                   |
| `concept` | `accent`, `eyebrow`, `title` (HTML), `lede?`, `points: [titulo, texto (HTML)][]`                       | texto à esquerda; a direita fica livre para um modelo 3D                                                                                   |
| `demo`    | `demo` (chave em `deck.demos`)                                                                         | eyebrow, título e accent vêm de `demos[demo].meta`                                                                                         |
| `summary` | `kicker?`, `title` (HTML), `lede?`, `flow: [{ model, label, cap, accent, target }]`, `flowX: number[]` | fluxo clicável. `flowX[i]` é o x em px do nó `i`, `target` é o id do slide de destino, e passar o mouse num nó destaca o modelo 3D `model` |
| `end`     | `title` (HTML), `lede?`                                                                                | encerramento                                                                                                                               |
| `custom`  | `component` + quaisquer campos                                                                         | o componente recebe as props `{ slide, active }` e pode emitir `go(id)`                                                                    |

Todo slide também aceita `accent?`, que vira a classe `accent-<cor>` no `<section>`.

Para `concept` e `demo`, vale a pena escrever atalhos como os de `rag-pipeline/app/deck.ts`:

```js
const concept = (id, accent, eyebrow, title, lede, points) => ({
  id,
  type: 'concept',
  accent,
  eyebrow,
  title,
  lede,
  points,
})
const demo = (id, demoId) => ({ id, type: 'demo', demo: demoId })

const SLIDES = [
  {
    id: 'title',
    type: 'title',
    kicker: 'RAG · Retrieval-Augmented Generation',
    title: 'Do documento<br>à resposta certa',
    lede: 'Como funciona — e como testar — um pipeline de RAG.',
    tags: [
      ['blue', 'Parse'],
      ['red', 'Ingestão'],
    ],
  },
  concept(
    'parse',
    'blue',
    '01 · Parse',
    'Extrair estrutura,<br>não só texto',
    'O parser transforma arquivos heterogêneos em blocos tipados.',
    [['Formatos variados', 'PDF, DOCX, HTML, planilhas e imagens com OCR.']],
  ),
  demo('parse-demo', 'parse'),
  { id: 'end', type: 'end', title: 'Obrigado', lede: 'Perguntas?' },
]
```

Num slide `custom`, importe o componente de forma explícita, porque a layer não tem auto-import:

```js
import { markRaw } from 'vue'
import SlideTimeline from './components/slides/SlideTimeline.vue'
// ...
{ id: 'timeline', type: 'custom', component: markRaw(SlideTimeline), anos: [2019, 2024] }
```

Os elementos com a classe `anim` entram com um fade quando o slide fica ativo. `d1`…`d6` escalonam os
atrasos.

## 4. Demos interativas

Registre cada demo em `deck.demos`. O componente é carregado sob demanda:

```js
demos: {
  ingest: {
    meta: { accent: 'red', eyebrow: 'Demo · Ingestão', title: 'Chunking: onde cortar o texto' },
    component: () => import('./components/demos/DemoIngest.vue'),
  },
},
```

### Contrato do componente

- **Prop `ctx`**: `{ accent, pulse, scale, reducedMotion }`
  - `accent`: a cor da demo (`meta.accent`).
  - `pulse()`: dá um pulso no primeiro modelo 3D do layout do slide. Chame quando o usuário fizer uma ação.
  - `scale()`: escala atual do palco. É uma função; use para converter coordenadas do ponteiro.
  - `reducedMotion`: `true` quando o sistema pede menos movimento (ou no harness headless). Nesse caso,
    vá direto ao estado final.
- **`defineExpose({ enter, leave })`**: o componente é montado uma vez e fica escondido. `enter()` roda
  quando o slide fica ativo (é aí que se tocam as animações de entrada) e `leave()` quando ele sai
  (cancele timers e animações aqui).
- **Raiz**: `<div class="demo demo-<id> accent-<accent>">`. A área disponível é de 1680×730 px do palco,
  e a demo de referência usa `style="width:100%;height:100%"`.
- **CSS não-scoped**, com todos os seletores prefixados por `.demo-<id>`.
- **Lógica pura** (dados e cálculos, sem DOM) em `app/lib/logic/<id>.ts`, para dar para testar com `node` (que roda .ts direto).
- Para os imports, use caminhos relativos ou `#layers/core/...` (veja §8).

```vue
<template>
  <div class="demo demo-ingest accent-red" style="width:100%;height:100%">
    <button class="btn" @click="run">Rodar</button>
    <span ref="numEl" class="num">0</span>
  </div>
</template>

<script setup lang="ts">
import type { DemoCtx, DemoExposed } from '#layers/core/types/deck'
import { countUp } from '#layers/core/app/lib/ui'
import { analyze } from '../../lib/logic/ingest'

const props = defineProps<{ ctx: DemoCtx }>()
const ctx = props.ctx
const numEl = ref<HTMLElement | null>(null)

function run() {
  if (numEl.value) countUp(numEl.value, analyze().total)
  ctx.pulse()
}
function enter() {
  if (ctx.reducedMotion) {
    /* estado final direto */ return
  } /* animação de entrada */
}
function leave() {
  /* cancela timers */
}

defineExpose({ enter, leave })
</script>

<style>
.demo-ingest {
  display: flex;
  flex-direction: column;
  gap: 22px;
}
.demo-ingest .num {
  font: 400 50px/1 var(--font);
  color: var(--ink);
}
</style>
```

O design system de `layers/core/app/assets/css/base.css` já oferece tokens (`--ink`, `--muted`,
`--line`, `--accent*`, `--r-*`, `--ease`, cores `--blue-50`…`--green-700`) e componentes (`.btn`,
`.btn.tonal`, `.chip`, `.seg`, `.field`, `input.range`, `.t-h1`, `.t-label`, `.ms` para Material Symbols).

### Testar a demo isolada

```
http://127.0.0.1:3210/dev/demo?deck=minha-apresentacao&d=ingest
  &act=click:.seg button[data-m=section];wait:300;input:.rng-ov=10;hover:.item
  &motion=1      # força as animações (no headless, ctx.reducedMotion é true por padrão)
  &outline=1     # contorna a área de 1680×730
```

Quando o harness termina, ele marca `body[data-ready=1]`. Os erros aparecem na tela e ficam em
`body[data-errors]`. Se algum elemento passar da área da demo, o harness marca `body[data-overflow=N]`.

## 5. Cena 3D (opcional)

Sem `scene`, o canvas TresJS nem é montado. Para usar a cena, coloque os modelos `.glb` em
`public/decks/<slug>/models/` e configure:

```js
scene: {
  base: '/decks/minha-apresentacao/models/',    // URL da pasta (o baseURL do app é somado sozinho)
  models: ['cover', 'parse'],                   // cover.glb, parse.glb
  orientation: { cover: [0.10, -0.20], parse: [0.12, -0.26] }, // [inclinação x, giro y] de repouso, em rad. Padrão [0.15, -0.3]
  noShadow: /^(item|acc_|dot)/,                 // malhas (ou pais) que não projetam sombra: peças flutuantes
  layout: {
    'title':      { cover: [1400, 540, 760] },
    'parse':      { parse: [1380, 540, 700] },
    'parse-demo': { parse: [1736, 152, 176] },  // canto superior direito, nos slides de demo
    'agenda':     {},                           // sem modelos
  },
},
```

- `layout[slideId][modelo] = [x, y, tamanho]` em **px do palco 1920×1080**. `x, y` é o centro, e `tamanho`
  é a maior dimensão do modelo na tela.
- Na troca de slide, os modelos se deslocam até o novo alvo (clip `move`). Um modelo que não está no layout do
  slide sai (clip `exit`) e um que chega entra (clip `enter`); ver "Animação dos modelos" abaixo.
- Interação já pronta: arrastar gira (com inércia), clicar dá um pulso, e o `hover` vem do slide `summary`.
- Os modelos são normalizados pela caixa delimitadora e ganham uma sombra de contato elíptica.
  Iluminação: `RoomEnvironment170.ts` (o do three r170, mantido porque o da 0.187 clareia os modelos), duas
  luzes direcionais e uma hemisférica, com `PCFShadowMap` e `shadow.radius = 2` (o three 0.18x não tem
  mais o `PCFSoftShadowMap`).
- Modelos do rag-pipeline: só os `.glb` exportados existem (não há mais `.blend` de origem). Para editar um
  modelo, importe o `.glb` no Blender (File → Import → glTF), mantenha os nomes dos nós (as peças animadas
  dependem deles) e exporte de volta. Arquivos-fonte, se houver, ficam fora de `public/`. Antes de exportar,
  olhe cada modelo de perto, de vários ângulos.

### Animação dos modelos

Entradas, saídas e deslocamentos entre slides são **clips procedurais** (`layers/core/app/lib/motion.ts`,
avaliados em `SceneModels.vue`). Sem `scene.motion`, todos os modelos usam os presets do core (um "pop"
neutro). Para dar personalidade, crie um arquivo por modelo em `app/motion/<modelo>.ts` (`export default defineMotion({...})`) e registre em
`scene.motion` (exemplo completo: `layers/rag-pipeline/app/motion/`; tipos em `layers/core/types/deck.d.ts`):

```ts
// app/motion/parse.ts — poses-chave em FRAMES @60fps
import { defineMotion } from '#layers/core/app/utils/defineMotion'

export default defineMotion({
  parts: {                                   // sub-peças animáveis (nós do GLB)
    chev: { match: 'chev', pivot: [-1, 0, 0] },            // pivô na borda esquerda da caixa (-1..1)
    blocks: { match: ['b_heading', 'b_para'], each: true, anchor: 'doc' }, // um pivô por nó; colapsa no 'doc'
    shine: 'shine',                          // string | string[] | RegExp | { match, each?, pivot?, anchor? }
  },
  enter: {
    body: { s: [[0, 0], [12, 1.04, 'out'], [19, 1, 'inOut']] },   // [frame, valor, curva do trecho que chega]
    parts: { blocks: { delay: 13, stagger: 4, tracks: { c: [[0, 1], [11, 0, 'out']] } } },
  },
  exit: { body: { s: [[0, 1], [14, 0, 'exit']] }, parts: { blocks: { stagger: 2, reverse: true, tracks: { s: [[0, 1], [8, 0]] } } } },
  move: { arc: 0.08, body: { p: [[0, 0], [28, 1, 'std']], rz: [[0, 0], [14, 3], [30, 0]] } },
})
// app/deck.ts
scene: { ..., motion: { $stagger: 10, $enterAfterExit: 0.7, $moveAfterExit: 10, parse } }
```

- **Canais do corpo** (fração do tamanho do modelo, graus, y para cima): `s`, `x`, `y`, `sq` (squash com volume
  preservado, pivô na base), `rz` (inclina na base), `rx`, `ry`, `o` (opacidade), `p` (progresso do move, 0→1).
- **Canais por peça**: `x`, `y`, `z`, `rx`, `ry`, `rz`, `s`, `sx`, `sq`, `c` (colapso: 1 = no ponto-âncora).
- **Track**: keyframes em ordem crescente de frame, ou uma função do frame (`settle(f0, de, para, { zeta, hz })`
  de `lib/motion.ts`; nesse caso informe `dur` no clip). Curvas: `linear`, `hold`, `std`, `emph`, `out`, `in`,
  `accel`, `inOut` (padrão), `sine`, `back`, `grav` (queda livre t²), `in2` (quadrática in) e `exit` (saídas:
  arranca cedo e acelera). Em quedas use `grav`, em saídas `exit`: `in` (easeInCirc) e `accel` "pairam" e depois
  disparam. No `p` do move prefira `std` (`emph` anda ~40% do trajeto no 1º frame).
- **Clip**: `dur?`, `delay?`, `blend?` (frames de mistura ao interromper, padrão 12), `mirror?` (false = não
  espelha ao voltar), `arc?` (só move), `body`, `parts: { peça: { delay?, stagger?, reverse?, tracks } }`.
- **Layout**: o 4º elemento `{ delay }` atrasa (em frames) o clip daquele modelo naquele slide, ex.
  `tests: [1400, 540, 620, { delay: 30 }]`.
- **Peças `each`**: `parts.<peça>.pick: 1` (ou `[0, 2]`) faz a track afetar só esses nós; o `stagger` continua
  contando na ordem de todos.
- **Idle ("moving hold")**, opcional: o que o modelo faz parado. Valores são **desvios do repouso** (somados à
  pose parada; em `s`/`sx`, 1.1 = +10%), e cada track começa e termina no repouso.
  ```js
  idle: {
    loop: { body: { sq: [[0, -0.015], [105, 0.015, 'sine'], [210, -0.015, 'sine']] } }, // respiração (período = última chave ou dur)
    every: [5, 10],              // segundos entre beats, sorteados com semente fixa por modelo (repete com ?det=1)
    beats: [                     // mini-clips no formato de enter (body, parts, stagger, pick, mirror, dur); um por vez
      { body: { ry: [[0, 0], [18, -20], [40, -20, 'linear'], [58, 0]] }, parts: { dots: { pick: 1, delay: 30, tracks: { s: [[0, 1], [8, 1.5, 'out'], [30, 1]] } } } },
    ],
    scaleSmall: 0.4,             // amplitude no tamanho pequeno (≤196 px: canto/summary) → 1 em 560 px; beats usam o fator²
    bob: 1,                      // peso da flutuação do core (0 = só este idle)
  }
  ```
  Prioridade: interação > troca de slide > idle. O idle só roda sem clip; quando um clip começa, hover ou arrasto,
  o beat em curso decai em 12 frames (sem salto) e o próximo é reagendado. Desligado em movimento reduzido; sem
  efeito no `?freeze=1`. `busy()` ignora o idle. Sem `idle`, o modelo tem só a flutuação/balanço de sempre.
  Exemplo completo: `layers/rag-pipeline/app/motion/search.ts`.
- **Interrupções** (navegação rápida): nenhum canal salta. Um clip com espera (`delay`, cascata) só assume quando
  a espera acaba; enquanto isso o clip anterior desacelera e para na pose exibida (4 frames). Depois a pose
  exibida decai até a do novo clip em `blend` frames. Entrada que ainda não começou (esperando a cascata) é
  descartada sem saída. Uma saída que interrompe uma entrada parte do tamanho exibido de cada peça (a cascata não
  termina); peças que mal tinham entrado (< 90%) somem nos primeiros 6 frames, sem esperar o delay delas na saída. Um move só espera `$moveAfterExit` quando a caixa do caminho dele cruza a de um modelo saindo; voltando
  para a origem do move em curso, não espera nem antecipa; e com pouco deslocamento líquido (< 240 px) a
  inclinação/squash/antecipação do move encolhem na mesma proporção. Entrada ↔ saída começam no ponto do clip novo cuja escala visível casa com a atual (uma entrada
  interrompida logo no começo sai rápido, e vice-versa). Um move que chega durante uma entrada deixa as peças
  terminarem a cascata da entrada enquanto o corpo faz o move; as tracks de peças do move somam por cima. O move
  parte da escala exibida (uma entrada interrompida a 40% vai de 40% até o alvo, sem inflar antes).
- **Sombra de contato**: acompanha só o corpo (`s`, `sq`, `x`, `y` subindo = "descola"). Squash/pulo feito numa
  peça (ex. funil com pivô no bico) não mexe na sombra; para a sombra responder, anime o canal no corpo.
- **Movimento reduzido** (`prefers-reduced-motion`): clips viram fade curto (`PRESETS.reduced`), sem
  flutuação nem balanço; o pulso de clique continua. As duas variantes de shader (opaca/transparente) são
  compiladas no carregamento, para o primeiro fade não engasgar. `?motion` ignora a preferência.
- **Captura**: `?freeze=1` leva os clips direto à pose final; com ele, `window.__clipF = n` congela todo clip
  ativo no frame `n` (contado desde o `layout()`), para fotografar qualquer pose. `window.__deck.scene.busy()`
  fica true enquanto algum clip (corpo ou peças) ainda roda.
- Em dev, o `defineDeck` avisa no console sobre motion de modelo fora de `scene.models`, peça não declarada,
  curva desconhecida e keyframes fora de ordem.

## 6. Metadados e capa

`app/app.config.ts` alimenta o diretório em `/`. O `decks` de todas as layers é mesclado num só:

```ts
export default defineAppConfig({
  decks: {
    'minha-apresentacao': {
      title: 'Minha apresentação',
      description: 'Uma ou duas frases.',
      date: '2026-12-13', // AAAA-MM-DD; o diretório ordena da mais recente para a mais antiga
      tags: ['IA'], // entram na busca do diretório
      cover: '/decks/minha-apresentacao/cover.webp',
      slides: 12, // atualize à mão quando mudar o número de slides
    },
  },
})
```

Para gerar a capa, com o dev rodando:

```bash
node scripts/covers.ts minha-apresentacao     # → layers/minha-apresentacao/public/decks/minha-apresentacao/cover.webp
```

O script captura o slide 1 com `?freeze=1`, sem o rodapé e sem o loader, e converte para WebP 1280×720.
Precisa do ImageMagick (`magick`).

## 6b. Idiomas (i18n)

O app usa [@nuxtjs/i18n](https://i18n.nuxtjs.org) (registrado no core) com **pt-BR (padrão)** e **en**, sem prefixo
de rota. O idioma é trocado pelo seletor `PT · EN` do diretório (`<LocaleSwitch>` do core); a escolha fica salva no
cookie `deck_locale` e vale para o diretório e para todas as apresentações (`plugins/locale.client.ts`, que também
mantém o `<html lang>`).

**Textos do deck.** Todo campo de texto de `deck.ts` (slides, `demos[id].meta`, legendas do autoplay,
`title`/`footer`) e de `app.config.ts` (`title`, `description`, `tags`) aceita **uma chave de i18n ou um texto
literal**: o core passa tudo por `tx()` (`composables/useDeckText.ts`), que traduz quando a chave existe e devolve
o literal caso contrário. Uma apresentação nova (gerada com literais) funciona em português sem nada de i18n;
para traduzi-la:

1. Crie `layers/<slug>/i18n/locales/pt-BR.json` e `en.json` (ou pastas `pt-BR/` e `en/` com vários arquivos)
   e declare-os no `nuxt.config.ts` da layer — os arquivos das layers são somados aos do core:
   ```ts
   export default defineNuxtConfig({
     components: [],
     i18n: {
       locales: [
         { code: 'pt-BR', file: 'pt-BR.json' },
         { code: 'en', file: 'en.json' },
       ],
     },
   })
   ```
2. Use um prefixo próprio (ex. `minha.*`) para não colidir com outras layers, e troque os literais do `deck.ts`
   pelas chaves (``const k = (key: string) => `minha.${key}` ``, como em `layers/rag-pipeline/app/deck.ts`).
3. Nas demos, use `const { t, locale } = useI18n()`. Mantenha a lógica pura (`lib/logic/`) sem i18n: ela devolve
   chaves (+ parâmetros) e o componente traduz. Números de interface seguem o idioma (`toLocaleString(locale)`).
4. Rode `npm run i18n` (paridade de chaves entre idiomas e sintaxe das mensagens).

Sintaxe do vue-i18n: HTML (`<br>`, `<code>`) é permitido; `@`, `{`, `}`, `|` e `$` literais precisam de escape
(`Recall{'@'}5`), senão o arquivo inteiro do idioma deixa de carregar. No Pipeline RAG, só a interface é traduzida:
os **dados das demos** (documentos, consultas, chunks, golden set) ficam em português nos dois idiomas, porque o
tokenizer, as stopwords e o stemmer são de português.

## 7. QA e verificação visual

```bash
node scripts/qa-deck.ts minha-apresentacao --out /tmp/qa      # PASS/FAIL por checagem; sai com 1 se algo falhar
```

O script descobre tudo em runtime (`window.__deck`, `.slide[data-id]`, classes `s-<tipo>`) e confere a
navegação, o hash `#n`, os links da agenda e do resumo, o arraste e o pulso dos modelos, as demos e os
erros de console. Com `--out`, também salva screenshots.

Comparação pixel a pixel entre uma referência e a versão nova, por exemplo antes e depois de uma refatoração:

```bash
# referência: build antigo servido em :8766; nova: dev em :3210
REF_DECK='http://127.0.0.1:8766/minha-apresentacao?{q}#{n}' \
NEW_DECK='http://127.0.0.1:3210/minha-apresentacao?{q}#{n}' \
node scripts/visual-diff.ts slides --deck minha-apresentacao --out /tmp/vd
```

Os modos são `slides`, `fx3d`, `transitions`, `demos`, `demofx` e `all`. Nas URLs, `{q}` é a query, `{n}` o
slide, `{id}` a demo e `{act}` as ações. Os modos de demo usam `REF_HARNESS`/`NEW_HARNESS`. A saída
fica em `<out>/<modo>/` (`*.ref.png`, `*.new.png`, `*.diff.png`), acompanhada de uma tabela com a % de pixels
diferentes.

Para screenshots determinísticos feitos à mão:

- `?det=1`: a fase da flutuação de cada modelo fica fixa;
- `?freeze=1`: o tempo também para. Use `window.__t3d = 1.5` para escolher o instante e
  `window.__s3d.set('parse', { pulse: 0.5, hover: 1, rotU: 0.8, tiltU: 0.2 })` para forçar um estado.
  Espere `window.__s3dReady` antes de capturar.

### Qualidade de código

As apresentações e os scripts são TypeScript (`strict`). Os scripts rodam direto com `node scripts/x.ts`
(type stripping do Node, sem build); lint com oxlint e formatação com oxfmt.

```bash
npm run typecheck      # nuxi typecheck (app e layers) + tsc -p scripts/tsconfig.json
npm run lint           # oxlint
npm run format:check   # oxfmt --check (npm run format grava)
npm run qa             # node scripts/qa-deck.ts rag-pipeline
```

## 8. Convenções e armadilhas

- **Componentes**: só o core faz auto-import. A layer da apresentação tem `components: []` e importa
  cada componente de forma explícita. Isso evita que duas apresentações com um `Demo.vue` colidam.
- **Aliases**: dentro de uma layer, `~` e `@` apontam para o app **raiz**, e não para a layer. Use
  caminho relativo (`'../deck'`) ou `#layers/<nome>/...` (`'#layers/core/app/lib/ui'`), sem extensão.
- **Assets**: sempre em `public/decks/<slug>/`, servidos em `/decks/<slug>/...`. O `public/` de todas as layers é
  mesclado na raiz do site. Se a pasta fosse `public/<slug>/`, ela colidiria com a rota `/<slug>` (o dev server
  passa a responder `/<slug>` com 301 em vez da página).
- **CSS**: o módulo `[decks]` avisa no build sobre seletores de `<style>` não-scoped que não começam com `.deck-<slug>` nem `.demo-` — CSS global continua carregado após a navegação SPA e vaza para os outros decks (comprovado em teste). Os estilos próprios da apresentação vão sob `.deck-<slug>` (o `DeckPlayer` põe essa classe no
  `#stage`), e os de uma demo sob `.demo-<id>`. Nada de seletores globais soltos.
- **Tema**: dá para sobrescrever tokens só nesta apresentação:
  ```css
  .deck-minha-apresentacao {
    --blue: #3b5bdb;
    --blue-600: #364fc7;
    --font: 'Inter', sans-serif;
  }
  ```
- **Ids de demo** precisam ser únicos entre todas as apresentações, porque o CSS `.demo-<id>` é global.
  Prefixe com o tema se houver risco de colisão.
- **Palco fixo**: posicione tudo em px de 1920×1080. A escala para a janela é automática.
- **Seletores do autoplay**: não dependa do texto visível (muda com o idioma); use classes ou `data-*`.
- **Página da rota**: o nome do arquivo tem que ser `app/pages/<slug>.vue`. As rotas `/dev/*` e `/` são do
  core e do app raiz.
- **Extrair para outro repositório**: uma layer só depende de `layers/core`, então pode virar um repo
  próprio e ser consumida com `extends: ['github:<org>/<repo>']`.
