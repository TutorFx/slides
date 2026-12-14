// Layer core: motor do deck (palco, navegação, slides genéricos, cena TresJS, design system).
// Não contém texto nem assets de nenhuma apresentação.
import { fileURLToPath } from 'node:url'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const fonts = [
  'https://fonts.googleapis.com/css2?family=Google+Sans:wght@400..700&family=Google+Sans+Code:wght@400..600&display=swap',
  'https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@24,400,0..1,0&display=block',
]

export default defineNuxtConfig({
  ssr: false,
  modules: ['@tresjs/nuxt', here('./modules/decks')],
  tres: { devtools: false },
  // só o core faz auto-import de componentes (as layers de apresentação importam os seus explicitamente)
  components: [{ path: here('./app/components'), pathPrefix: false }],
  css: [here('./app/assets/css/base.css'), here('./app/assets/css/deck.css')],
  app: {
    head: {
      htmlAttrs: { lang: 'pt-BR' },
      meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }],
      link: [
        {
          rel: 'icon',
          type: 'image/svg+xml',
          href: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect x='2' y='13' width='6' height='6' rx='3' fill='%234285F4'/%3E%3Crect x='10' y='13' width='6' height='6' rx='3' fill='%23EA4335'/%3E%3Crect x='18' y='13' width='6' height='6' rx='3' fill='%23FBBC04'/%3E%3Crect x='26' y='13' width='4' height='6' rx='2' fill='%2334A853'/%3E%3C/svg%3E",
        }, // inline: sem arquivo em public/
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        ...fonts.map((href): { rel: 'stylesheet'; href: string } => ({ rel: 'stylesheet', href })),
      ],
    },
  },
})
