const fs=require('node:fs')
const vm=require('node:vm')
const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const root=path.resolve(__dirname,'../dist')
const read=file=>fs.readFileSync(path.join(root,file))
function sandbox({bad=false}={}) {
  const origin='https://reader.invalid'
  const scope=origin+'/'
  const handlers={}
  const store=new Map()
  let online=true
  const fetch=async req=>{
    if(!online) throw Error('offline')
    const filename=new URL(typeof req==='string'?req:req.url).pathname.slice(1)||'index.html'
    const html=filename==='index.html'
    return new Response(html&&bad?'<form>sign in</form>':read(filename),{headers:{'Content-Type':html?'text/html':'application/octet-stream'}})
  }
  const caches={open:async()=>({put:async (url,r)=>store.set(url,r),match:async url=>store.get(url)?.clone()}),keys:async()=>['old-other','moyu-old'],delete:async k=>assert.equal(k,'moyu-old')}
  const self={registration:{scope},addEventListener:(k,fn)=>handlers[k]=fn,skipWaiting:async()=>{},clients:{claim:async()=>{}}}
  vm.runInNewContext(read('sw.js').toString(),{URL,fetch,caches,self,location:{origin}})
  function send(type,request) {
    let result=null
    handlers[type]({request,respondWith:r=>result=r,waitUntil:r=>result=r})
    return result
  }
  return {scope,store,send,offline:()=>online=false}
}
test('Manifest, icons, offline shell, fonts, JS and asset availability',async()=>{
  const app=JSON.parse(read('manifest.webmanifest'))
  assert.equal(app.display,'standalone')
  for(const icon of app.icons) {
    const buf=read(icon.src)
    assert.equal(buf.readUInt32BE(16)+'x'+buf.readUInt32BE(20),icon.sizes)
  }
  const {scope,store,send,offline}=sandbox()
  await send('install')
  await send('activate')
  offline()
  for (const part of ['','index.html','reader.js','style.css','assets/lake.webp','app.js','samples.js','assets/mark.svg','vendor/reader.min.js','vendor/math.css']) {
    const r=await send('fetch',{method:'GET',mode:!part||part==='index.html'?'navigate':'same-origin',url:scope+part})
    assert.ok(r)
    assert.deepEqual(Buffer.from(await r.arrayBuffer()),read(part||'index.html'))
  }
  const files=[...read('vendor/math.css').toString().matchAll(/url\((.+?)\)/g)].map(m=>m[1])
  assert.ok(files.length>10)
  for (const file of files) assert.ok(store.has(scope+'vendor/'+file))
  assert.equal(send('fetch',{method:'GET',url:scope+'private-file.md'}),null)
  assert.equal(send('fetch',{method:'GET',url:scope+'?auth=private',mode:'navigate'}),null)
  assert.equal(send('fetch',{method:'GET',url:'https://other.invalid/data.jpg'}),null)
  assert.equal(send('fetch',{method:'POST',url:scope}),null)
})
test('Never install a login page in place of the reader',async()=>{
  const {send}=sandbox({bad:true})
  await assert.rejects(send('install'),/Unexpected app page/)
})
test('Updated importer and styles bypass v1 cache and are available offline after upgrading',async()=>{
  const {scope,send,offline}=sandbox()
  await send('install')
  await send('activate')
  const html=read('index.html').toString()
  offline()
  const assets=[...html.matchAll(/(?:href|src)="([^"]+?\?v=[.\d]+)"/g)].map(m=>m[1])
  assert.deepEqual(assets.map(a=>a.split('?')[0]).sort(),['app.js','import.js','reader.js','style.css'])
  for(const path of assets) {
    const r=await send('fetch',{method:'GET',mode:'same-origin',url:scope+path})
    assert.deepEqual(Buffer.from(await r.arrayBuffer()),read(path.split('?')[0]))
  }
  assert.equal(send('fetch',{method:'GET',url:scope+'app.js?v=private'}),null)
})
