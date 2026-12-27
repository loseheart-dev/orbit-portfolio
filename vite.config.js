import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'wall', test: /public\/wall\/.*\.webp/, priority: 30 },
            { name: 'three-core', test: /three\/build\/three\.core\.js$/, priority: 20 },
            { name: 'three-webgl', test: /three\/build\/three\.module\.js$/, priority: 10 },
          ],
        },
      },
    },
  },
})
