const CACHE="moyu-b3abc9cee6ac"
const RESOURCES=["app.js", "assets/icon-180.png", "assets/icon-192.png", "assets/icon-512.png", "assets/lake.webp", "assets/mark.svg", "import.js", "index.html", "manifest.webmanifest", "reader.js", "samples.js", "style.css", "vendor/fonts/KaTeX_AMS-Regular.woff2", "vendor/fonts/KaTeX_Caligraphic-Bold.woff2", "vendor/fonts/KaTeX_Caligraphic-Regular.woff2", "vendor/fonts/KaTeX_Fraktur-Bold.woff2", "vendor/fonts/KaTeX_Fraktur-Regular.woff2", "vendor/fonts/KaTeX_Main-Bold.woff2", "vendor/fonts/KaTeX_Main-BoldItalic.woff2", "vendor/fonts/KaTeX_Main-Italic.woff2", "vendor/fonts/KaTeX_Main-Regular.woff2", "vendor/fonts/KaTeX_Math-BoldItalic.woff2", "vendor/fonts/KaTeX_Math-Italic.woff2", "vendor/fonts/KaTeX_SansSerif-Bold.woff2", "vendor/fonts/KaTeX_SansSerif-Italic.woff2", "vendor/fonts/KaTeX_SansSerif-Regular.woff2", "vendor/fonts/KaTeX_Script-Regular.woff2", "vendor/fonts/KaTeX_Size1-Regular.woff2", "vendor/fonts/KaTeX_Size2-Regular.woff2", "vendor/fonts/KaTeX_Size3-Regular.woff2", "vendor/fonts/KaTeX_Size4-Regular.woff2", "vendor/fonts/KaTeX_Typewriter-Regular.woff2", "vendor/math.css", "vendor/reader.min.js"]
const ALIASES={"style.css?v=1.1.1": "style.css", "reader.js?v=1.1.1": "reader.js", "import.js?v=1.1.1": "import.js", "app.js?v=1.1.1": "app.js"}
// Do not cache arbitrary requests, private documents, external images or login pages.
const scope=self.registration.scope
const allowed=new Set(RESOURCES.map(path=>new URL(path==='index.html'?'./':path,scope).href))
// The previous worker cached unversioned scripts indefinitely. Only map
// versioned URLs explicitly declared by the currently installed HTML.
const aliases=new Map(Object.entries(ALIASES).map(([alias,name])=>[new URL(alias,scope).href,new URL(name,scope).href]))
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(CACHE)
  const queue=Array.from(allowed)
  const worker=async()=>{
    while(queue.length){
      const url=queue.shift()
      const response=await fetch(url,{cache:'reload',credentials:'same-origin'})
      if(!response.ok || response.redirected || response.type==='opaque') throw Error('Unavailable resource')
      const html=response.headers.get('Content-Type')?.includes('text/html')
      if(url===scope) {
        if(!html || !(await response.clone().text()).includes('id="reading"')) throw Error('Unexpected app page')
      } else if(html) throw Error('Unexpected HTML')
      await cache.put(url,response)
    }
  }
  await Promise.all(Array.from({length:5},worker))
  await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const name of await caches.keys()) if(name.startsWith('moyu-') && name!==CACHE) await caches.delete(name)
  await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
  const r=e.request
  if(r.method!=='GET') return
  const url=new URL(r.url)
  if(url.origin!==location.origin) return
  if(r.mode==='navigate' && url.href===new URL('index.html',scope).href) {
    url.href=scope
  }
  if(aliases.has(url.href)) url.href=aliases.get(url.href)
  if(!allowed.has(url.href)) return
  e.respondWith((async()=>{
    const match=await (await caches.open(CACHE)).match(url.href)
    if(!match) return fetch(r)
    if(r.mode!=='navigate') return match
    try {
      const response=await fetch(r)
      return response.status>=500 && !response.redirected ? match : response
    } catch {return match}
  })())
})
