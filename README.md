# Apresentações (Nuxt 4 + TresJS)

Coleção de apresentações interativas num palco fixo de 1920×1080 que escala para a janela. O motor
(navegação, slides genéricos, demos, cena 3D) mora na layer `core`. Cada apresentação é uma
[Nuxt layer](https://nuxt.com/docs/guide/going-further/layers) em `layers/<slug>/`, e o app raiz é só
o diretório que lista todas.

Versões: Nuxt 4.7 (`ssr: false`) · Vue 3.5 · TresJS core 5.12 (`@tresjs/nuxt` 5.10) · three 0.187.

Para criar uma apresentação nova, veja **[docs/CRIAR-APRESENTACAO.md](docs/CRIAR-APRESENTACAO.md)**.

## Rodar e gerar

```bash
npm install
npm run dev          # http://127.0.0.1:3210  (a porta 3000 é de outro app)
npm run generate     # site estático em .output/public (sirva com qualquer servidor HTTP)
npm run preview      # serve o build
```

As fontes (Google Sans e Material Symbols) vêm do Google Fonts, então é preciso estar online. three e
TresJS vão no bundle.

## URLs

| URL                              | o quê                                                                                                                                                                                                      |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                              | diretório de apresentações (lê `useAppConfig().decks`)                                                                                                                                                     |
| `/<slug>` · `/<slug>#n`          | apresentação, aberta no slide `n` (começa em 1)                                                                                                                                                            |
| `/dev/demo?deck=<slug>&d=<demo>` | harness de uma demo isolada. Opções: `act=click:<css>;wait:<ms>;input:<css>=<valor>;hover:<css>`, `motion=1` (força as animações, que ficam desligadas no headless), `outline=1` (contorna a área da demo) |
| `?det=1`                         | modo de captura: fase fixa da flutuação de cada modelo 3D                                                                                                                                                  |
| `?freeze=1`                      | também congela o tempo da cena 3D (`window.__t3d` = instante) e aplica os alvos na hora; `window.__s3d.set(nome, { pulse, hover, rotU, tiltU })` força o estado de um modelo                               |

Ganchos de depuração no navegador: `window.__deck` (`slug`, `go(i)`, `index`, `ids`, `scene`) e
`window.__s3dReady` (modelos carregados).

## Controles

- `→`, `PageDown`, espaço: próximo · `←`, `PageUp`: anterior · `Home` / `End`: primeiro / último
- `F`: tela cheia
- Idioma (PT · EN): no seletor do diretório; vale para todas as apresentações (cookie `deck_locale`).
- Arrastar um modelo 3D gira o modelo; clicar nele faz um pulso.
- No touch, deslize para os lados para trocar de slide.
- Na agenda e no resumo, clicar num item leva ao slide dele.

## Estrutura

```
nuxt.config.ts                  app raiz (só o diretório). Toda pasta em layers/* vira layer automaticamente
app/pages/index.vue             diretório de apresentações (com o seletor de idioma)
i18n/locales/                   textos do diretório (pt-BR, en)
layers/
  core/                         motor, sem texto nem assets de nenhuma apresentação
    nuxt.config.ts              @tresjs/nuxt, @nuxtjs/i18n, módulo decks, CSS global, fontes. É a única layer com auto-import de componentes
    i18n/                       i18n.config.ts (vue-i18n) e locales/{pt-BR,en}.json (textos do motor)
    modules/decks.ts            descobre as layers que têm app/deck.{js,ts} e gera o registro #decks
    app/
      components/DeckPlayer.vue palco 1920×1080, slides, ponteiro (giro/swipe), layout 3D por slide
      components/slides/        SlideTitle, SlideAgenda, SlideDivider, SlideConcept, SlideDemo, SlideSummary, SlideEnd
      components/scene/         SceneCanvas (canvas, câmera, luzes, sombras) e SceneModels (GLB, animação, picking)
      composables/useDeck.ts    slide atual ↔ #n e atalhos de teclado
      composables/useDeckText.ts tx(): traduz textos do deck que são chaves de i18n (literais passam direto)
      components/LocaleSwitch.vue seletor PT · EN (usado no diretório); plugins/locale.client.ts salva a escolha
      utils/defineDeck.ts       contrato de uma apresentação
      pages/dev/demo.vue        harness de demos
      lib/                      stage3d.ts (constantes da câmera), ui.ts (countUp), RoomEnvironment170.ts
      assets/css/               base.css (tokens, componentes) e deck.css (layout dos slides)
  rag-pipeline/                 apresentação "Pipeline RAG" (19 slides, 6 demos, 7 modelos 3D)
    nuxt.config.ts              components: [], arquivos de i18n da layer
    i18n/locales/{pt-BR,en}/    deck.json (slides, metadados, legendas) + um JSON por demo, sob a chave rag.*
    app/deck.ts                 slides, demos, cena 3D (textos = chaves rag.*)
    app/app.config.ts           metadados para o diretório
    app/pages/rag-pipeline.vue  rota /rag-pipeline → <DeckPlayer :deck="deck" />
    app/components/demos/       DemoParse, DemoIngest, DemoIndexing, DemoSearch, DemoRerank, DemoTests
    app/lib/logic/              lógica pura das demos, sem DOM (dá para testar com node)
    public/decks/rag-pipeline/  models/*.glb, cover.webp → servidos em /decks/rag-pipeline/
scripts/                        ferramentas (ver abaixo)
```

## Scripts

Os scripts headless usam `playwright-core` com o Chrome do sistema (`/usr/bin/google-chrome-stable`) e
precisam do `npm run dev` rodando (base padrão `http://127.0.0.1:3210`).

| comando                                                                                                                                             | o quê                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node scripts/new-deck.ts <slug> "<Título>" [--with-3d] [--no-agenda] [--dry-run]`                                                                  | cria uma layer mínima em `layers/<slug>/`. Slugs reservados: `dev`, `index`, `_nuxt`, `decks`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `node scripts/covers.ts [slugs...] [--base url]`                                                                                                    | captura o slide 1 (`?freeze=1`) e grava `layers/<slug>/public/decks/<slug>/cover.webp` (pt-BR) e, se a layer tiver `i18n/locales/`, `cover.en.webp` (1280×720, precisa do ImageMagick `magick`). Sem slugs, gera a capa de todas                                                                                                                                                                                                                                                                                                                                                         |
| `node scripts/qa-deck.ts <slug> [--base url] [--out pasta]`                                                                                         | QA funcional: teclado, hash, cliques, arrastar modelo, demos, erros de console; "sem saltos" (5 trocas de slide a cada 120 ms → `__deck.scene.busy()` falso em até 5 s, sem erros) e `prefers-reduced-motion` (carrega e navega sem erros)                                                                                                                                                                                                                                                                                                                                               |
| `node scripts/visual-diff.ts <modo> [--deck slug] [--out pasta]`                                                                                    | comparação pixel a pixel referência × nova. Modos: `slides`, `fx3d`, `transitions`, `demos`, `demofx`, `clips` (e `all`). URLs via env `REF_DECK`, `REF_HARNESS`, `NEW_DECK`, `NEW_HARNESS`. `clips`: poses-chave dos clips 3D em cada transição (frames 0, 8, 16, 24, 36, 60; `?freeze=1` + `window.__clipF` + relógio falso, NEW × NEW = 0,00%). A baseline de :8766 é anterior aos clips: para `clips`/`transitions`, gere uma referência nova (`npm run generate`, copie `.output/public`, sirva numa porta e aponte `REF_DECK`/`REF_HARNESS`; passo a passo no cabeçalho do script) |
| `node scripts/filmstrip.ts <slug> <de> <para> [--ms 1100] [--step 32] [--crop x,y,w,h] [--reduce] [--freeze] [--cols 8] [--base url] [--out pasta]` | folha de contato (PNG, um rótulo de frame por quadro) de uma transição, com relógio falso avançado em passos de 16 ms. `--seq "1>5,5>4" --at 120` encadeia navegações (interrupções: ir e voltar rápido). `--freeze` deixa o 3D bit a bit reprodutível (flutuação parada). Precisa do ImageMagick `magick`                                                                                                                                                                                                                                                                               |
| `node scripts/perf.ts [slug] [--base url] [--dpr 1,2] [--runs 2] [--only cena]`                                                                     | fluidez com a GPU real (ANGLE/OpenGL) e relógio real: fps, p50/p95/p99 do intervalo entre frames, frames engasgados, JS do rAF por frame, draw calls. Rode contra um build de produção servido (`npm run generate`), não o dev server                                                                                                                                                                                                                                                                                                                                                    |

## Qualidade de código

O código é TypeScript (`strict`): o app é checado pelo Nuxt (`vue-tsc`) e os scripts de `scripts/` por
`scripts/tsconfig.json`. Os scripts rodam direto com `node scripts/x.ts` (type stripping nativo do Node ≥ 23.6,
sem build). Lint com [oxlint](https://oxc.rs) (`.oxlintrc.json`) e formatação com oxfmt (`.oxfmtrc.json`).

```bash
npm run typecheck      # nuxi typecheck + tsc -p scripts/tsconfig.json
npm run lint           # oxlint
npm run format         # oxfmt (grava)
npm run format:check   # oxfmt --check (só confere)
npm run i18n           # node scripts/i18n-check.ts: mesmas chaves em pt-BR/en e mensagens que compilam
npm run qa             # node scripts/qa-deck.ts rag-pipeline (precisa do npm run dev)
```

## Notas técnicas

- `layers/core/app/lib/RoomEnvironment170.ts` é o `RoomEnvironment` do three r170, copiado para o
  repositório. O da 0.187 deixa os modelos mais claros.
- Sombras: o three 0.18x removeu o `PCFSoftShadowMap`, então a cena usa `PCFShadowMap` com `shadow.radius = 2`.
- Os assets de cada apresentação ficam em `layers/<slug>/public/decks/<slug>/` e são servidos em `/decks/<slug>/...`. Uma pasta `public/<slug>/` colidiria com a rota `/<slug>`: o dev server passava a responder `/<slug>` com 301 em vez da página. (No build estático, `/<slug>` → `/<slug>/` com 301 é normal e inofensivo: é a pasta do HTML pré-renderizado, e o `#n` é preservado.)
- Uma layer não depende de nada fora de `layers/core`. Daqui para a frente, dá para mover uma apresentação
  para um repositório próprio e consumir com `extends: ['github:<org>/<repo>']`.
