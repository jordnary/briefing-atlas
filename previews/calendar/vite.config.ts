// Run with npx vite --config previews/calendar/vite.config.ts
import { defineConfig } from 'vite';
import site from '../../vite.config';

export default defineConfig({
  ...site,
  server: { ...site.server, port: 5196, strictPort: true, open: false },
  plugins: [
    {
      name: 'preview-calendar',
      enforce: 'pre',
      transform(source, id) {
        // Keep the entire archive out of the dev server's module transformer.
        if (id.replaceAll('\\', '/').endsWith('/lib/content.ts')) {
          return source.replace(
            "import data from '@/generated/briefings.json';",
            "import {readFileSync} from 'node:fs'; const data = JSON.parse(readFileSync('generated/briefings.json','utf8'));",
          );
        }
        if (!id.replaceAll('\\', '/').endsWith('/components/atlas.tsx')) return;
        return source.replace(
          'function Calendar(',
          "import Calendar from '@/previews/calendar/calendar';\nfunction OriginalCalendar(",
        );
      },
    },
    ...(site.plugins ?? []),
  ],
});
