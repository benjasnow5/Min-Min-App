import { defineConfig } from 'vite';

// https://vite.dev/config/
// Vite 8 usa Rolldown + Oxc nativamente (sin instalar esbuild adicional).
export default defineConfig(({ command }) => ({
  devtools: {
    apply: 'serve',
  },
  build: {
    minify: true,
    cssMinify: true,
    ...(command === 'build'
      ? {
          rolldownOptions: {
            output: {
              minify: {
                compress: {
                  dropConsole: true,
                  dropDebugger: true,
                },
              },
            },
          },
        }
      : {}),
  },
}));
