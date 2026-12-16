import { viteSingleFile } from 'vite-plugin-singlefile';
export default { root: 'mockup', plugins: [viteSingleFile()], build: { outDir: '../dist-mockup', emptyOutDir: true, chunkSizeWarningLimit: 5000 } };
