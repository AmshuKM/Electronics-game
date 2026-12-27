import { defineConfig } from 'vite';

// The house's drawing, sound and storage code is shared, so the server may read the folder above.
// The licences of what the game is built with have to go wherever the built game goes.
export default defineConfig({ base: './', build: { license: { fileName: 'licences.txt' } }, server: { port: Number(process.env.PORT) || 5175, fs: { allow: ['..'] } } });
