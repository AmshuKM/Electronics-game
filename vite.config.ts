import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: { rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'game', tags: ['$initial'] }] } } } }, // all that every page needs stays in one file, which packs smaller than two
});
