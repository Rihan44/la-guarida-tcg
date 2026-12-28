import { existsSync } from 'node:fs';
export default defineNuxtConfig({
  compatibilityDate: '2025-12-01',
  devtools: { enabled: false },
  ssr: false,
  css: [
    '~/assets/globals.css',
    '~/assets/admin.css',
    '~/assets/poster.css',
    '~/assets/demo.css',
    '~/assets/commerce.css',
  ],
  typescript: { strict: true, tsConfig: { compilerOptions: { noUncheckedIndexedAccess: false } } },
  runtimeConfig: {
    public: { mode: 'demo', supabaseUrl: '', supabaseKey: '', hasAudio: existsSync('public/valle.mp3') },
  },
  app: {
    head: {
      htmlAttrs: { lang: 'es' },
      title: 'La Guarida TCG · Guadalajara',
      meta: [
        { name: 'theme-color', content: '#20130c' },
        { name: 'robots', content: 'noindex,nofollow' },
      ],
      link: [{ rel: 'icon', href: '/favicon.svg' }],
    },
  },
  routeRules: {
    '/**': {
      headers: {
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'X-Frame-Options': 'DENY',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      },
    },
  },
});
