import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectStore } from '../content/store.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const store = projectStore(
  resolve(process.env.AGENT_CROSSING_PROJECT || resolve(root, 'content/data/project.json')),
  root,
);
const port = Number(process.env.PORT ?? 4173);
const mime = {
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.html': 'text/html',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
};
const shared =
  /^\/(app|client|backstage|content\/models|residents|sim|node_modules\/three\/(build|examples\/jsm)|node_modules\/@fontsource(?:-variable)?\/[a-z-]+\/files)\//;
const server = http.createServer(async (req, res) => {
  function json(status, value) {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(value));
  }
  try {
    const base = 'http://127.0.0.1:' + server.address().port;
    const allowed = new Set([new URL(base).host, 'localhost:' + server.address().port]);
    if (!allowed.has(req.headers.host))
      return json(403, { message: 'Use the loopback address shown by the host.' });
    const path = decodeURIComponent(new URL(req.url, base).pathname);
    if (path === '/api/project') {
      if (req.method === 'GET') return json(200, await store.load());
      if (req.method !== 'PUT') return json(405, { message: 'Expected GET or PUT.' });
      if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host)
        return json(403, { message: 'Save from the local workspace.' });
      if (!req.headers['content-type']?.startsWith('application/json'))
        return json(415, { message: 'Expected JSON.' });
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 2_000_000) return json(413, { message: 'Project exceeds 2 MB.' });
        chunks.push(chunk);
      }
      let request;
      try {
        request = JSON.parse(Buffer.concat(chunks));
      } catch {
        return json(400, { message: 'Invalid JSON.' });
      }
      return json(200, await store.save(request.project, request.revision));
    }
    if (req.method !== 'GET') return json(405, { message: 'Expected GET.' });
    let file;
    if (['/', '/play', '/backstage'].includes(path)) file = resolve(root, 'app/index.html');
    else if (['/content/index.js', '/content/plaza-paths.js', '/content/terrain.js'].includes(path) || shared.test(path))
      file = resolve(root, '.' + path);
    if (!file?.startsWith(resolve(root) + sep) || path.includes('..'))
      return json(404, { message: 'Unknown resource.' });
    const data = await readFile(file);
    res.writeHead(200, {
      'Content-Type': mime[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  } catch (error) {
    json(error.status || (error.code === 'ENOENT' ? 404 : 500), {
      message: error.message,
      diagnostics: error.diagnostics,
    });
  }
});
server.on('error', (error) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? 'Port ' + port + ' is in use. Open the existing host or set PORT to choose another.'
      : error.message,
  );
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
  const index = process.argv.indexOf('--open');
  const url = 'http://127.0.0.1:' + server.address().port;
  console.log('Agent Crossing   ' + url + '/play   ' + url + '/backstage');
  if (index > -1) {
    const target = url + (process.argv[index + 1] || '/play');
    const [program, args] =
      process.platform === 'darwin'
        ? ['open', [target]]
        : process.platform === 'win32'
          ? ['rundll32', ['url.dll,FileProtocolHandler', target]]
          : ['xdg-open', [target]];
    spawn(program, args, { stdio: 'ignore' }).on('error', () => console.log('Open ' + target));
  }
});
