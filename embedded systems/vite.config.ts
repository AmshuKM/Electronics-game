import { defineConfig } from 'vite';

// The house's drawing, sound and storage code is shared, so the server may read the folder above.
export default defineConfig({ base: './', server: { port: Number(process.env.PORT) || 5174, fs: { allow: ['..'] } } });
