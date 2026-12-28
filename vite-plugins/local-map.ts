import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

import type { Plugin } from 'vite';

// Só no desenvolvimento: serve a pasta .local-map (mapa PMTiles, fontes e ícones) em /local-map,
// com pedidos por faixa de bytes (Range), que é como o PMTiles lê o arquivo sem baixá-lo inteiro.

const TYPES: Record<string, string> = {
  '.pbf': 'application/x-protobuf',
  '.json': 'application/json',
  '.png': 'image/png',
  '.pmtiles': 'application/octet-stream',
};

export function localMap(dir: string): Plugin {
  return {
    name: 'local-map',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/local-map', async (req, res, next) => {
        try {
          const url = decodeURIComponent((req.url ?? '/').split('?')[0]);

          if (url === '/manifest.json') {
            const tiles = await readdir(path.join(dir, 'tiles')).then(
              (files) => files.filter((name) => name.endsWith('.pmtiles')).sort(),
              () => [],
            );
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ tiles }));
            return;
          }

          const file = path.resolve(dir, `.${url}`);
          if (!file.startsWith(dir + path.sep)) {
            res.statusCode = 403;
            res.end();
            return;
          }
          const info = await stat(file).catch(() => null);
          if (!info?.isFile()) {
            res.statusCode = 404;
            res.end();
            return;
          }

          res.setHeader('Content-Type', TYPES[path.extname(file)] ?? 'application/octet-stream');
          res.setHeader('Accept-Ranges', 'bytes');
          const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
          if (!range) {
            res.setHeader('Content-Length', info.size);
            createReadStream(file).pipe(res);
            return;
          }
          const start = Number(range[1]);
          const end = range[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1;
          if (start > end) {
            res.statusCode = 416;
            res.setHeader('Content-Range', `bytes */${info.size}`);
            res.end();
            return;
          }
          res.statusCode = 206;
          res.setHeader('Content-Range', `bytes ${start}-${end}/${info.size}`);
          res.setHeader('Content-Length', end - start + 1);
          createReadStream(file, { start, end }).pipe(res);
        } catch (cause) {
          next(cause);
        }
      });
    },
  };
}
