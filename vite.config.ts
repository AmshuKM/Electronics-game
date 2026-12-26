import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    license: { fileName: 'licences.txt' }, // the licences of what the game is built with have to go wherever the built game goes
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'game', tags: ['$initial'] }] } } }, // all that every page needs stays in one file, which packs smaller than two
  },
});
