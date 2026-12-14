'use strict';
(() => {
  // Keep the File alive while WebKit asks a Files provider to materialize it.
  // Limit each asynchronous step so a stalled provider cannot lock the picker.
  const documentLimit=5*1024*1024
  const filename=file=>String(file.name||'').normalize('NFC').replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g,'').trim()
  function isText(file) {
    const name=filename(file)
    const type=(file.type||'').toLowerCase().split(';')[0].trim()
    if(/^(?:image|video|audio)\//.test(type)) return false
    if(/\.(md|markdown|mdown|mkd|mkdn|mdx|txt|text)$/i.test(name)) return true
    // Some cloud providers hand Safari a name without the Markdown suffix.
    return !/\.[^./]+$/.test(name) && ['','text/plain','text/markdown','text/x-markdown','application/markdown','application/x-markdown','application/octet-stream'].includes(type)
  }
  const failure=(code,message)=>Object.assign(new Error(message),{code})
  function timed(run,ms,signal,cancel) {
    return new Promise((resolve,reject)=>{
      let done=false
      const finish=(fn,value,stop=false)=>{
        if(done) return
        done=true
        clearTimeout(timer)
        signal?.removeEventListener('abort',abort)
        if(stop) {try{cancel?.()}catch{}}
        fn(value)
      }
      const abort=()=>finish(reject,failure('cancel','已取消'),true)
      const timer=setTimeout(()=>finish(reject,failure('timeout','读取超时'),true),ms)
      if(signal?.aborted) return abort()
      signal?.addEventListener('abort',abort,{once:true})
      try {
        Promise.resolve(run()).then(v=>finish(resolve,v),e=>finish(reject,e))
      } catch(e) {finish(reject,e)}
    })
  }
  function traditionalRead(file,signal) {
    let reader
    return timed(()=>new Promise((resolve,reject)=>{
      reader=new FileReader()
      reader.onload=()=>resolve(reader.result)
      reader.onerror=()=>reject(reader.error||failure('unreadable','无法读取文件'))
      reader.onabort=()=>reject(failure('aborted','文件读取已中断'))
      reader.readAsArrayBuffer(file)
    }),8000,signal,()=>reader?.abort())
  }
  async function readDocument(file,signal,onRetry) {
    if(file.size>documentLimit) throw failure('size','文稿超过 5 MB，请拆分后打开。')
    const paths=[]
    if(typeof FileReader!=='undefined') paths.push(()=>traditionalRead(file,signal))
    if(typeof file.arrayBuffer==='function') paths.push(()=>timed(()=>file.arrayBuffer(),8000,signal))
    if(!paths.length && typeof file.text==='function') {
      paths.push(async()=>new TextEncoder().encode(await timed(()=>file.text(),8000,signal)).buffer)
    }
    let bytes, lastError
    for(const read of paths) {
      if(signal.aborted) throw failure('cancel','已取消')
      if(lastError) onRetry()
      try {
        const result=await read()
        if(result?.byteLength==null || (file.size>0 && result.byteLength!==file.size)) {
          throw failure('incomplete','文件尚未完整下载')
        }
        bytes=result
        break
      } catch(e) {lastError=e}
    }
    if(signal.aborted) throw failure('cancel','已取消')
    if(!bytes) throw failure('read',lastError?.code==='timeout'?'等待文件内容超时。':'未能读取完整的文稿。')
    if(bytes.byteLength>documentLimit) throw failure('size','文稿超过 5 MB，请拆分后打开。')
    const signature=new Uint8Array(bytes,0,Math.min(bytes.byteLength,6))
    if(['%PDF-','PK\x03\x04','GIF8','\x89PNG','\xff\xd8\xff'].some(s=>String.fromCharCode(...signature).startsWith(s))) {
      throw failure('binary','文件内容不是纯文本，请选择 Markdown 或 TXT 文稿。')
    }
    try {return window.Moyu.decodeFile(bytes)}
    catch {throw failure('binary','无法解码这份文件，请确认它是 Markdown 或 TXT 纯文本。')}
  }
  async function identity(name,text,signal) {
    const input=new TextEncoder().encode(name+'\0'+text)
    if(globalThis.crypto?.subtle) {
      try {
        const hash=await timed(()=>crypto.subtle.digest('SHA-256',input),2000,signal)
        return 'file-'+Array.from(new Uint8Array(hash)).map(n=>n.toString(16).padStart(2,'0')).join('')
      } catch(e) {if(signal.aborted) throw e}
    }
    // Retain compatibility with the original offline document identifiers.
    let value=0x811c9dc5
    for(const byte of input) value=Math.imul(value ^ byte,16777619)
    return 'file-'+input.length+'-'+(value>>>0)
  }
  function attachPicker(input,callbacks) {
    let claimed=null
    function receive(event) {
      const files=Array.from(input.files||[])
      if(!files.length) {
        if(event?.type==='change' && !claimed) callbacks.empty(input)
        return false
      }
      // A single selection normally sends both input and change. A second
      // user gesture always resets the guard, even when re-opening the same file.
      if(claimed && claimed.length===files.length && files.every((file,i)=>file===claimed[i])) return true
      claimed=files
      callbacks.receive(files,input)
      return true
    }
    input.addEventListener('click',()=>{
      input.value=''
      claimed=null
      callbacks.start(input,receive)
    })
    input.addEventListener('input',receive)
    input.addEventListener('change',receive)
    input.addEventListener('cancel',()=>{if(!claimed) callbacks.cancel(input)})
  }
  window.MoyuIO={timed,filename,isText,readDocument,identity,attachPicker}
})()
