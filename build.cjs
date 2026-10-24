const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
async function build() {
  const frame = await esbuild.build({ entryPoints: ['src/frame-entry.js'], bundle: true, write: false, format: 'iife', minify: false, legalComments: 'inline' });
  const katexRoot = path.dirname(require.resolve('katex/package.json'));
  let css = fs.readFileSync(path.join(katexRoot, 'dist/katex.min.css'), 'utf8');
  css = css.replace(/url\((fonts\/[^)]+)\)/g, (_, file) => `url(data:font/${path.extname(file).slice(1)};base64,${fs.readFileSync(path.join(katexRoot, 'dist', file)).toString('base64')})`);
  css = fs.readFileSync('vendor/dil.css', 'utf8') + css + '\nhtml,body{margin:0;padding:0;background:transparent;color:#202124;font:16px/1.55 -apple-system,BlinkMacSystemFont,sans-serif}body{padding:4px;box-sizing:border-box}#root{width:100%;box-sizing:border-box}#error{background:#fff2ee;color:#a22;padding:10px;border-radius:8px;white-space:pre-wrap}.dil-box,.dil-grid{min-width:0}.dil-chart-svg,[data-d-component=svg]{max-width:100%}[data-d-component=math]{overflow-x:auto}button,input,select{font:inherit}'
    +'\n.local-widget{border:1px solid #dce1e8;border-radius:16px;padding:18px;display:flex;flex-direction:column;gap:12px;box-sizing:border-box}.local-widget p{margin:0;color:#5e6673}.local-plot{width:100%;height:auto;display:block;touch-action:none;user-select:none}.local-widget input[type=range]{width:100%;accent-color:#367fc6}.local-value{font-size:16px;font-variant-numeric:tabular-nums;background:#f3f5f8;padding:10px;border-radius:8px;display:block}.local-widget small{color:#767e89;font-size:12px}.local-toolbar,.local-legend{display:flex;gap:12px;flex-wrap:wrap}.local-toolbar button{background:#f2f4f7;border:1px solid #dce1e8;border-radius:7px;padding:5px 12px;cursor:pointer}.local-legend label{display:flex;gap:5px;align-items:center}.local-widget strong{font-size:18px}';
  fs.writeFileSync('frame-bundle.json', JSON.stringify({ js: frame.outputFiles[0].text, css, worker: fs.readFileSync('vendor/worker.js', 'utf8') }));
  await esbuild.build({entryPoints:['src/main.js'],outfile:'main.js',bundle:true,platform:'node',format:'cjs',external:['obsidian'],minify:false,legalComments:'inline'});
  fs.mkdirSync('dist', {recursive:true});
  for (const name of ['main.js','manifest.json','styles.css','LICENSE','THIRD_PARTY_NOTICES.md']) fs.copyFileSync(name, 'dist/' + name);
  fs.copyFileSync(path.join(katexRoot, 'LICENSE'), 'dist/KATEX-LICENSE');
  console.log('Built desktop plugin in dist/');
}
build().catch(e => { console.error(e); process.exitCode=1; });
