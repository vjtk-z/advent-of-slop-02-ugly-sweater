import { readFileSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative links, so the build works under https://<you>.github.io/<repository>/ whatever the repository is called.
  base: './',
  plugins: [
    {
      // The share picture is kept as base64 text (preview.png.b64) because GitHub's web upload would not take the
      // binary file. It is decoded into dist/preview.png at build time.
      name: 'preview-png',
      apply: 'build',
      writeBundle(options) {
        const out = new URL('./preview.png.b64', import.meta.url);
        const png = Buffer.from(readFileSync(out, 'utf8').trim(), 'base64');
        writeFileSync(`${options.dir ?? 'dist'}/preview.png`, png);
      },
    },
  ],
});
