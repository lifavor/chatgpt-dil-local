const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
async function build() {
  const frame = await esbuild.build({ entryPoints: ['src/frame-entry.js'], bundle: true, write: false, format: 'iife', minify: false, legalComments: 'inline' });
  const katexRoot = path.dirname(require.resolve('katex/package.json'));
  let css = fs.readFileSync(path.join(katexRoot, 'dist/katex.min.css'), 'utf8');
  css = css.replace(/url\((fonts\/[^)]+)\)/g, (_, file) => `url(data:font/${path.extname(file).slice(1)};base64,${fs.readFileSync(path.join(katexRoot, 'dist', file)).toString('base64')})`);
  css = fs.readFileSync('vendor/dil.css', 'utf8') + css + '\nhtml,body{margin:0;padding:0;background:transparent;color:#202124;font:16px/1.55 -apple-system,BlinkMacSystemFont,sans-serif}body{padding:4px;box-sizing:border-box}#root{width:100%;box-sizing:border-box}#error{background:#fff2ee;color:#a22;padding:10px;border-radius:8px;white-space:pre-wrap}.dil-box,.dil-grid{min-width:0}.dil-chart-svg,[data-d-component=svg]{max-width:100%}[data-d-component=math]{overflow-x:auto}button,input,select{font:inherit}';
  fs.writeFileSync('frame-bundle.json', JSON.stringify({ js: frame.outputFiles[0].text, css, worker: fs.readFileSync('vendor/worker.js', 'utf8') }));
  await esbuild.build({entryPoints:['src/main.js'],outfile:'main.js',bundle:true,platform:'node',format:'cjs',external:['obsidian'],minify:false,legalComments:'inline'});
  fs.mkdirSync('dist', {recursive:true});
  for (const name of ['main.js','manifest.json','styles.css','LICENSE','THIRD_PARTY_NOTICES.md']) fs.copyFileSync(name, 'dist/' + name);
  fs.copyFileSync(path.join(katexRoot, 'LICENSE'), 'dist/KATEX-LICENSE');
  console.log('Built desktop plugin in dist/');
}
build().catch(e => { console.error(e); process.exitCode=1; });
