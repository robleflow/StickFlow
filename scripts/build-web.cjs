const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist', 'web');
fs.mkdirSync(out, { recursive: true });
fs.cpSync(path.join(root, 'editor'), out, { recursive: true });
fs.cpSync(path.join(root, 'brand'), path.join(out, 'brand'), { recursive: true });
for (const [source, destination] of [
  ['node_modules/@ffmpeg/ffmpeg/dist/esm', 'vendor/ffmpeg'],
  ['node_modules/@ffmpeg/core/dist/esm', 'vendor/core']
]) {
  if (!fs.existsSync(path.join(root, source))) throw Error('Ejecuta npm ci antes de construir la web.');
  fs.cpSync(path.join(root, source), path.join(out, destination), { recursive: true });
}
const marker = fs.readFileSync(path.join(root, 'sound-sticker.js'), 'utf8').replace(/^javascript:/, '');
fs.writeFileSync(path.join(out, 'marcador.txt'), 'javascript:' + encodeURIComponent(marker));
fs.writeFileSync(path.join(root, 'sound-sticker-marcador.txt'), 'javascript:' + encodeURIComponent(marker));
fs.writeFileSync(path.join(out, '.nojekyll'), '');
fs.copyFileSync(path.join(root, 'THIRD-PARTY-NOTICES.txt'), path.join(out, 'THIRD-PARTY-NOTICES.txt'));
for (const name of ['ffmpeg', 'core']) {
  const license = path.join(root, 'node_modules', '@ffmpeg', name, 'LICENSE');
  if (fs.existsSync(license)) fs.copyFileSync(license, path.join(out, `vendor/${name}/LICENSE`));
}
console.log('StickFlow web: ' + out);
