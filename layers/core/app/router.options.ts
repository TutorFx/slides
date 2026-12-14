import type { RouterConfig } from '@nuxt/schema'

// O hash (#n) é o número do slide, não uma âncora: o roteador não deve rolar até ele.
export default <RouterConfig>{ scrollBehavior: () => ({ top: 0 }) }
