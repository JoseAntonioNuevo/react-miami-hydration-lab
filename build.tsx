import { copyFile, readFile, mkdir, writeFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { renderToString } from 'react-dom/server'
import { experiment } from './experiment'

const html = await readFile('index.html','utf8')
const css = await readFile('style.css','utf8')
const artwork = await readFile('race.svg','utf8')
const font = async (file: string) => 'data:font/woff2;base64,' + (await readFile('node_modules/'+file)).toString('base64')
const licenses = await Promise.all(['react','react-dom','scheduler','@fontsource-variable/inter','@fontsource/ibm-plex-mono'].map(async name =>
  name+'\n'+await readFile('node_modules/'+name+'/LICENSE','utf8')))
const bundle = await build({
  entryPoints:['client.ts'], bundle:true, write:false, minify:true, target:'es2022',
  define:{'process.env.NODE_ENV':'"production"'}, legalComments:'inline'
})
const page = html
  .replace('<!--STYLE-->', () => '<style>'+css+'</style>')
  .replace('__INTER__', await font('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'))
  .replace('__MONO__', await font('@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff2'))
  .replace('<!--ART-->', () => artwork)
  .replace('<!--APP-->', () => renderToString(experiment(false, () => {}).tree(true)))
  .replace('<!--BUNDLE-->', () => '<script>'+bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>')
  .replace('<!--NOTICES-->', () => '<!--\n'+licenses.join('\n\n').replaceAll('--','- -')+'\n-->')
await mkdir('dist',{recursive:true})
await writeFile('dist/index.html',page)
await copyFile('_headers','dist/_headers')
console.log('Built dist/index.html ('+Math.round(Buffer.byteLength(page)/1024)+' KiB)')
