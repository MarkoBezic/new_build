// A portable, file://-safe build. Do not load .env or include network SDKs.
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const bundle = await build({
  entryPoints: ['src/boot.js'],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  minify: true,
  write: false,
  metafile: true,
  define: { 'import.meta.env.MODE': '"offline"', 'import.meta.env': '{}' },
  plugins: [{
    name: 'local-play',
    setup(builder) {
      builder.onLoad({ filter: /[/\\]src[/\\]cloud\.js$/ }, () => ({
        contents: 'export async function initCloud() { return {enabled:false}; }',
      }));
    },
  }],
});
if (Object.keys(bundle.metafile.inputs).some(path=>/node_modules\/(?:ably|@?firebase)\//.test(path)))
  throw Error('Online dependencies found in local game');

const [template, style] = await Promise.all([
  readFile('index.html', 'utf8'), readFile('src/interface.css', 'utf8'),
]);
const js = bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = template
  .replace('<link rel="stylesheet" href="/src/interface.css">', () => '<style>'+style+'</style>')
  .replace('<script type="module" src="/src/boot.js"></script>', () => '<script>'+js+'</script>');
if (!html.includes(js) || !html.includes(style)) throw Error('Check entrypoints in index.html');
await mkdir('dist',{recursive:true});
await writeFile('dist/Wardens-Island.html',html);
console.log('Built dist/Wardens-Island.html (' + (Buffer.byteLength(html)/1024).toFixed(0) + ' KiB)');
