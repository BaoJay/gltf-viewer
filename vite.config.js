import { viteSingleFile } from 'vite-plugin-singlefile';
export default { root: 'src', plugins: [viteSingleFile()], build: { outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 9000 } };
