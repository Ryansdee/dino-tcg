export default defineNuxtConfig({
  ssr: false,
  compatibilityDate: '2025-07-01',
  modules: ['@pinia/nuxt'],
  css: ['~/assets/css/main.css'],
  devtools: { enabled: false },
  components: [{ path: '~/components', pathPrefix: false }],
  app: {
    head: {
      htmlAttrs: { lang: 'fr' },
      title: 'GENESIS – Survival Board',
      meta: [
        { name: 'description', content: 'Jeu de plateau stratégique et collection de cartes préhistoriques : survie, territoire et affrontements de dinosaures.' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'theme-color', content: '#0B100E' },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700;800&family=DM+Sans:wght@400;500;600;700&display=swap' },
      ],
    },
  },
  typescript: { strict: true },
  nitro: { preset: 'static' },
})
