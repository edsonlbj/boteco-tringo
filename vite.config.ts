/// <reference types="vitest/config" />
// ↑ "Triple-slash directive": avisa o TypeScript que este arquivo também
//   aceita a seção `test` (do Vitest). Sem isso, o editor reclamaria dela.

/**
 * vite.config.ts — Configuração do Vite
 * ======================================
 * O Vite é a ferramenta que:
 *   1. Em desenvolvimento (`npm run dev`): sobe um servidor local que serve o
 *      código e recarrega a página assim que você salva um arquivo
 *      (HMR = Hot Module Replacement).
 *   2. Em produção (`npm run build`): "empacota" (bundle) todo o código
 *      TypeScript/React em poucos arquivos .js/.css otimizados na pasta `dist/`.
 *
 * Analogia com o seu mundo: é parecido com o makefile/script de compilação
 * do simulador. Ele define quais "plugins" (etapas) processam os fontes.
 *
 * Docs: https://vite.dev/config/
 */
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    // Ensina o Vite a entender JSX/TSX (a sintaxe "HTML dentro do JS" do React).
    react(),

    // Tailwind CSS: gera só as classes utilitárias que você usou no código
    // (ex.: "p-4", "text-lg"). Docs: https://tailwindcss.com/docs
    tailwindcss(),

    // PWA = Progressive Web App. Este plugin gera:
    //   - o "manifest" (nome, ícones, cores → permite "instalar" o app)
    //   - o "service worker" (script que roda em segundo plano e guarda os
    //     arquivos em cache, para o app abrir mesmo sem internet).
    // Docs: https://vite-pwa-org.netlify.app/guide/
    // Conceito: https://developer.mozilla.org/pt-BR/docs/Web/Progressive_web_apps
    VitePWA({
      // Quando publicarmos uma versão nova, o app se atualiza sozinho.
      registerType: 'autoUpdate',
      // Arquivos extras de /public que também devem ir para o cache offline.
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'icon.svg'],
      manifest: {
        name: 'Boteco Tringo',
        short_name: 'Tringo',
        description: 'Diga o que tem na geladeira e descubra o que cozinhar.',
        lang: 'pt-BR',
        theme_color: '#c2410c', // cor da barra do navegador/celular
        background_color: '#fff7ed', // cor da tela de abertura (splash)
        display: 'standalone', // abre em janela própria, sem barra de endereço
        // Ícones gerados por `npm run generate-pwa-assets` a partir de public/icon.svg
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            // "maskable": o Android pode recortar o ícone em círculo/quadrado.
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],

  // Configuração do Vitest (o framework de testes).
  // Analogia: é o seu "testbench". Os arquivos *.test.ts(x) são os testes,
  // e o Vitest é o simulador que os executa e reporta pass/fail.
  // Docs: https://vitest.dev/config/
  test: {
    // "jsdom" simula um navegador (DOM) dentro do Node, para podermos
    // renderizar componentes React nos testes sem abrir um browser de verdade.
    environment: 'jsdom',
    // Arquivo executado antes de cada arquivo de teste (setup comum).
    setupFiles: ['./src/test/setup.ts'],
    // Os testes NUNCA falam com o Supabase de verdade. Se existir um
    // `.env.local` com as chaves do projeto (para o `npm run dev`), o Vitest
    // também o leria. Zeramos as variáveis aqui: nos testes, o login aparece
    // como "não configurado", e quem testa o login usa dublês (vi.mock).
    // Analogia: desligar o acesso ao hardware real na regressão.
    // Docs: https://vitest.dev/config/#env
    env: {
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_PUBLISHABLE_KEY: '',
    },
  },
})
