// Servidor de QA local: usa fixtures sinteticos, nunca archivos del usuario.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawnSync } = require('node:child_process');
const qaPort = Number(process.env.STICKFLOW_QA_PORT || 43922);
const root = path.resolve(__dirname, '..'), web = path.join(root, 'dist/web'), fixtures = fs.mkdtempSync(path.join(os.tmpdir(), 'stickflow-browser-qa-'));
for (const [name, args] of [
  ['sample.mp4', ['-f', 'lavfi', '-i', 'testsrc2=size=128x64:rate=10', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-vf', 'drawbox=x=0:y=0:w=64:h=60:color=red:t=fill,drawbox=x=64:y=0:w=64:h=60:color=blue:t=fill', '-t', '2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac']],
  ['still.png', ['-f', 'lavfi', '-i', 'color=c=red:s=128x64', '-vf', 'drawbox=x=64:y=0:w=64:h=64:color=blue:t=fill', '-frames:v', '1']],
  ['other.wav', ['-f', 'lavfi', '-i', 'sine=frequency=880:sample_rate=44100', '-t', '2']]
]) { const run = spawnSync('ffmpeg', ['-v', 'error', ...args, path.join(fixtures, name)]); if (run.status !== 0) throw Error(run.stderr.toString()); }
fs.copyFileSync(path.join(root, 'tests/fixtures/color-portrait.mp4'), path.join(fixtures, 'color-portrait.mp4'));
let result = { status: 'waiting' };
const server = http.createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://127.0.0.1:43922').pathname;
  if (pathname === '/result' && req.method === 'POST') { let text = ''; for await (const b of req) text += b; result = JSON.parse(text); console.log(JSON.stringify(result)); res.end('ok'); return; }
  if (pathname === '/result') { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(result)); return; }
  if (pathname === '/test') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end('<!doctype html><html lang="es"><title>Prueba real de StickFlow web</title><body style="background:#101215;color:#9df2c4;font:18px system-ui;padding:40px"><h1>StickFlow · Prueba de conversión web</h1><pre id="output" style="white-space:pre-wrap">Iniciando…</pre><script src="./runtime-config.js"></script><script type="module" src="./browser-runner.js"></script></body></html>'); return; }
  let file;
  if (pathname === '/browser-runner.js') file = path.join(root, 'tests/browser-runner.js');
  else if (pathname.startsWith('/fixture/')) file = path.join(fixtures, path.basename(pathname));
  else file = path.join(web, pathname === '/' ? 'index.html' : pathname);
  if (!file.startsWith(web + path.sep) && !file.startsWith(fixtures + path.sep) && file !== path.join(root, 'tests/browser-runner.js')) { res.writeHead(403); res.end(); return; }
  try { const stat = fs.statSync(file); const ext = path.extname(file); res.writeHead(200, { 'Content-Length': stat.size, 'Content-Type': ({ '.js': 'text/javascript', '.wasm': 'application/wasm', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.png': 'image/png', '.wav': 'audio/wav' })[ext] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res); }
  catch { res.writeHead(404); res.end(); }
});
server.listen(qaPort, '127.0.0.1', () => console.log(`QA: http://127.0.0.1:${qaPort}/test`));
