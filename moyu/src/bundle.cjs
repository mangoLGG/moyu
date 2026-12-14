const { buildSync }=require('esbuild'), fs=require('fs'), path=require('path');
const out=process.cwd()+'/dist/vendor'
let built=buildSync({entryPoints:['src/dependencies.js'],bundle:true,nodePaths:[__dirname+'/node_modules'],metafile:true,minify:true,outfile:out+'/reader.min.js',target:'safari15',format:'iife',platform:'browser',legalComments:'eof'})
const pkg=new Set(Object.keys(built.metafile.inputs).map(s=>s.match(/.*node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1]).filter(Boolean))
console.log(pkg)
let l=[]
for (const p of pkg) {
  let dir=__dirname+'/node_modules/'+p
  const name=fs.readdirSync(dir).find(f=>/^licen[cs]e/i.test(f))
  const v=JSON.parse(fs.readFileSync(dir+'/package.json','utf8'))
  l.push(p+' '+v.version+' — '+v.license+'\n\n'+(name?fs.readFileSync(dir+'/'+name,'utf8'):''))
  if(!name)console.log('missing license',p)
}
fs.writeFileSync(out+'/licenses.txt',l.join('\n\n------------------------------------------------------------\n\n'))
const katex=__dirname+'/node_modules/katex/dist/'
const css=fs.readFileSync(katex+'katex.min.css','utf8').replace(/url\((fonts\/.*?\.woff2)\) format\("woff2"\)[^;}]+/g,'url($1) format("woff2")')
fs.writeFileSync(out+'/math.css',css)
fs.mkdirSync(out+'/fonts',{recursive:true})
for (let f of fs.readdirSync(katex+'fonts').filter(f=>f.endsWith('.woff2'))) fs.copyFileSync(katex+'fonts/'+f,out+'/fonts/'+f)
