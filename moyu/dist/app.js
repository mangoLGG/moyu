'use strict';
(() => {
  const $ = id => document.getElementById(id)
  const all = (selector, host=document) => [...host.querySelectorAll(selector)]
  const {render,icon,el,btn,slug,baseName,decodeURL}=window.Moyu
  const root=document.documentElement, sidebar=$('sidebar'), article=$('article'), reading=$('reading')
  const narrow=matchMedia('(max-width: 900px)'), systemDark=matchMedia('(prefers-color-scheme: dark)')
  const settingsKey='moyu-v1-', defaults={theme:'light',size:18,font:'sans',leading:1.9,width:760}
  const read=(key,fallback)=>{
    try {return JSON.parse(localStorage.getItem(settingsKey+key))??fallback}
    catch {return fallback}
  }
  const write=(key,value)=>{
    try {
      if(value==null) localStorage.removeItem(settingsKey+key)
      else localStorage.setItem(settingsKey+key,JSON.stringify(value))
      return true
    } catch {return false}
  }
  const debounce=(fn,ms)=>{
    let timer
    const run=(...args)=>{clearTimeout(timer);timer=setTimeout(()=>fn(...args),ms)}
    run.cancel=()=>clearTimeout(timer)
    return run
  }
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
  const prefs={...defaults,...read('style',{})}
  const dlg=$('dialog'), body=$('dialogBody')
  const offline={message:'正在检查离线资源'}
  let toastTimer, popAnchor=null, fileTarget=null, expanded=!read('collapsed',false)
  let remember=read('remember',true), db=null
  let docs=[], current=null, headings=[], active=-1, raw=false, images=new Map()
  let focused=false, openSerial=0, locked=false, lastPosition=null, lastTop=0
  let searchMarks=[], matchIndex=-1, queryTimer
  const samples=window.MoyuSamples
  let hiddenSamples=read('hidden',[])
  const builtins=()=>samples.filter(d=>!hiddenSamples.includes(d.id))
  const isNight=()=>root.dataset.theme==='dark'
  function notify(message,ms=2600) {
    clearTimeout(toastTimer)
    $('toast').textContent=message
    $('toast').hidden=false
    toastTimer=setTimeout(()=>$('toast').hidden=true,ms)
  }
  function label(button,text) {
    button.title=text
    button.setAttribute('aria-label',text)
  }
  all('[data-icon]').forEach(node=>node.innerHTML=icon(node.dataset.icon))
  all('button[aria-label]').forEach(node=>node.title=node.getAttribute('aria-label'))
  function openDB() {
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open('moyu-reader',1)
      req.onupgradeneeded=()=>req.result.createObjectStore('docs',{keyPath:'id'})
      req.onsuccess=()=>resolve(req.result)
      req.onerror=req.onblocked=()=>reject(req.error)
    })
  }
  function storage(op,arg) {
    let tx
    return timed(()=>new Promise((resolve,reject)=>{
      tx=db.transaction('docs',op==='getAll'?'readonly':'readwrite')
      const req=tx.objectStore('docs')[op](arg)
      tx.oncomplete=()=>resolve(req.result)
      tx.onabort=tx.onerror=()=>reject(tx.error)
    }),5000,null,()=>tx?.abort())
  }
  async function persist(doc) {
    if (!remember || !doc.user) return
    if (!db && loadingLibrary) await loadingLibrary
    if (!remember || !docs.includes(doc)) return
    if (!db) {notify('无法使用本机存储，这次仅临时阅读',4000);return}
    try {
      const {id,name,text,date,attachments}=doc
      await storage('put',{id,name,text,date,attachments,user:true})
    } catch {
      if(remember && docs.includes(doc)) notify('未能保存本机副本，可以继续阅读。请保留原文件。',4500)
    }
  }
  function saveList() {
    if (!remember) return
    write('order',docs.map(d=>d.id))
    write('current',current?.id)
    write('hidden',hiddenSamples)
  }
  function saveState(doc) {
    if(!doc || !remember) return
    write('state-'+doc.id,{position:doc.position,marks:doc.marks})
  }
  function restoreState(doc) {
    const state=remember?read('state-'+doc.id,{}):{}
    doc.position=state.position||null
    doc.marks=state.marks||[]
    return doc
  }
  function clearPosition(doc) {
    doc.position=null; doc.marks=[]
    write('state-'+doc.id,null)
  }
  function updateTheme() {
    const t=prefs.theme==='auto'?(systemDark.matches?'dark':'light'):prefs.theme
    root.dataset.theme=t
    document.querySelector('meta[name="theme-color"]').content={light:'#ffffff',dark:'#181b20',paper:'#fcf6e8'}[t]
    $('theme').innerHTML=icon(isNight()?'sun':'moon')
    label($('theme'),isNight()?'切换到明亮模式':'切换到深色模式')
  }
  function applyPrefs() {
    updateTheme()
    root.style.setProperty('--family','var(--'+prefs.font+')')
    root.style.setProperty('--leading',prefs.leading)
    root.style.setProperty('--size',prefs.size+'px')
    root.style.setProperty('--measure',prefs.width+'px')
    $('size').value=prefs.size
    $('size').style.setProperty('--fill',(prefs.size-14)/18*100+'%')
    $('smaller').disabled=prefs.size<=14
    $('larger').disabled=prefs.size>=32
    $('sizeValue').textContent=prefs.size
    all('[data-setting] button').forEach(b=>b.setAttribute('aria-pressed',String(prefs[b.parentElement.dataset.setting])===b.dataset.value))
  }
  function changePrefs(changes) {
    const pos=getPosition()
    Object.assign(prefs,changes)
    write('style',prefs)
    applyPrefs()
    restorePosition(pos)
  }
  systemDark.addEventListener('change',updateTheme)
  $('theme').onclick=()=>changePrefs({theme:isNight()?'light':'dark'})
  $('resetStyle').onclick=()=>changePrefs(defaults)
  $('size').oninput=e=>changePrefs({size:+e.target.value})
  $('smaller').onclick=()=>changePrefs({size:Math.max(14,prefs.size-1)})
  $('larger').onclick=()=>changePrefs({size:Math.min(32,prefs.size+1)})
  all('[data-setting] button').forEach(b=>b.onclick=()=>{
    const key=b.parentElement.dataset.setting
    changePrefs({[key]:isNaN(+b.dataset.value)?b.dataset.value:+b.dataset.value})
  })
  function showSidebar(show) {
    const pos=getPosition()
    if (!narrow.matches) {
      expanded=show
      write('collapsed',!show)
    }
    const drawer=show && narrow.matches && !focused
    document.body.classList.toggle('collapsed',!expanded && !narrow.matches)
    document.body.classList.toggle('drawer',drawer)
    $('shade').hidden=!drawer
    $('main').inert=drawer
    if(drawer) $('collapse').focus({preventScroll:true})
    if(!show && sidebar.contains(document.activeElement)) $('expand').focus({preventScroll:true})
    restorePosition(pos)
  }
  function hideDrawer() {
    if (document.body.classList.contains('drawer')) showSidebar(false)
  }
  $('collapse').onclick=()=>showSidebar(false)
  $('expand').onclick=()=>showSidebar(true)
  $('shade').onclick=hideDrawer
  narrow.addEventListener('change',()=>showSidebar(!narrow.matches && expanded))
  all('.group-label').forEach(b=>b.onclick=()=>{
    const list=$(b.getAttribute('aria-controls'))
    list.hidden=!list.hidden
    b.setAttribute('aria-expanded',!list.hidden)
  })
  function focusMode(enable) {
    const pos=getPosition()
    closeSearch()
    hideDrawer()
    focused=enable
    document.body.classList.toggle('focus',enable)
    $('exit').hidden=!enable
    restorePosition(pos)
    if(enable) reading.focus({preventScroll:true})
  }
  $('focus').onclick=()=>focusMode(true)
  $('exit').onclick=()=>focusMode(false)
  function hidePopup(refocus=false) {
    if(!popAnchor) return
    const old=popAnchor
    if(old.hasAttribute('aria-expanded')) old.setAttribute('aria-expanded','false')
    all('.popover').forEach(p=>p.hidden=true)
    $('popoverLayer').hidden=true
    popAnchor=null
    if(refocus) old.focus({preventScroll:true})
  }
  function popup(anchor,id) {
    if(popAnchor===anchor) return hidePopup()
    hidePopup()
    popAnchor=anchor
    if(anchor.hasAttribute('aria-expanded')) anchor.setAttribute('aria-expanded','true')
    const panel=$(id)
    $('popoverLayer').hidden=panel.hidden=false
    const rect=anchor.getBoundingClientRect()
    const w=$('popoverLayer').clientWidth,h=$('popoverLayer').clientHeight
    const top=Math.min(rect.bottom+8,h-panel.offsetHeight-12)
    const x=id==='filePanel'?rect.left-24:rect.right-panel.offsetWidth
    panel.style.top=Math.max(10,top)+'px'
    panel.style.left=clamp(x,12,w-panel.offsetWidth-12)+'px'
    panel.querySelector('button')?.focus({preventScroll:true})
  }
  $('popoverLayer').addEventListener('click',e=>{
    if(e.target===$('popoverLayer')) hidePopup(true)
  })
  $('type').onclick=()=>popup($('type'),'typePanel')
  $('more').onclick=()=>popup($('more'),'morePanel')
  function renderFiles() {
    const list=$('recent')
    const rows=docs.map(doc=>{
      const selected=doc===current
      const row=el('li',selected?'selected':'')
      const entry=btn('file',doc.name,()=>openDoc(doc),'entry')
      if(selected) entry.setAttribute('aria-current','page')
      entry.append(el('span','',doc.name))
      const menu=btn('dots',doc.name+' 的操作',e=>{
        fileTarget=doc
        popup(e.currentTarget,'filePanel')
      },'iconbtn filemenu')
      row.append(entry,menu)
      return row
    })
    list.replaceChildren(...rows)
    list.scrollTop=0
  }
  function renderTOC() {
    const toc=$('toc')
    toc.replaceChildren()
    if(!headings.length) {
      toc.append(el('li','empty',raw?'源文模式下不显示目录':'文稿暂无标题'))
      return
    }
    const minDepth=headings.reduce((min,h)=>Math.min(min,h.depth),6)
    const fragment=document.createDocumentFragment()
    headings.forEach((h,index)=>{
      const row=el('li')
      const b=btn(null,h.label,()=>{hideDrawer();jump(h.node)},'')
      b.textContent=h.label
      b.style.setProperty('--indent',Math.max(0,Math.min(3,h.depth-minDepth)))
      h.button=b
      row.append(b)
      fragment.append(row)
    })
    toc.append(fragment)
  }
  function renderMarks() {
    $('markGroup').hidden=!current.marks.length
    const rows=current.marks.map(mark=>{
      const row=el('li')
      const b=btn('bookmark',mark.label,()=>{
        hideDrawer()
        if(raw) toggleRaw()
        restorePosition(mark.position)
      },'entry')
      b.append(el('span','',mark.label))
      row.append(b,btn('x','移除书签 '+mark.label,()=>removeMark(mark),'iconbtn filemenu'))
      return row
    })
    $('marks').replaceChildren(...rows)
    updateBookmark()
  }
  const maxScroll=()=>Math.max(0,reading.scrollHeight-reading.clientHeight)
  const ratio=()=>maxScroll()?clamp(reading.scrollTop/maxScroll(),0,1):0
  const relativeTop=node=>node.getBoundingClientRect().top-reading.getBoundingClientRect().top
  function getPosition() {
    const y=ratio(), children=article.children
    if(!children.length || y<=0 || y>=.9999) return {y}
    // Track a block and an offset within it so font changes don't lose the line.
    let lo=0, hi=children.length-1
    while(lo<hi) {
      const mid=Math.ceil((lo+hi)/2)
      if(relativeTop(children[mid])<=12) lo=mid
      else hi=mid-1
    }
    const node=children[lo]
    const offset=(12-relativeTop(node))/Math.max(1,node.offsetHeight)
    return {y,index:lo,offset}
  }
  function restorePosition(pos) {
    if(!pos) return updateProgress()
    const node=article.children[pos.index]
    reading.scrollTop=node ? reading.scrollTop+relativeTop(node)+node.offsetHeight*pos.offset-12 : (pos.y||0)*maxScroll()
    updateProgress()
  }
  function jump(node) {
    if(!node) return
    reading.scrollTop=node===article.firstElementChild ? 0 : reading.scrollTop+relativeTop(node)-22
    updateProgress()
  }
  function updateBookmark() {
    const saved=current?.marks?.some(m=>m.section===active)
    $('bookmark').disabled=raw||!current
    $('bookmark').setAttribute('aria-pressed',!!saved && !raw)
    label($('bookmark'),raw?'源文模式下无法添加书签':saved?'移除本节书签':'添加书签')
  }
  function updateProgress() {
    const p=ratio(), pc=Math.round(p*100)+'%'
    $('progress').value=Math.round(p*1000)
    $('progress').setAttribute('aria-valuetext',pc)
    $('progress').style.setProperty('--fill',pc)
    $('percent').textContent=pc
    $('topline').style.transform='scaleX('+p+')'
    let next=-1
    if(headings.length) {
      let lo=0,hi=headings.length-1
      while(lo<hi) {
        const mid=Math.ceil((lo+hi)/2)
        if(relativeTop(headings[mid].node)<=50) lo=mid
        else hi=mid-1
      }
      next=p>=.999?headings.length-1:lo
    }
    if(active!==next) {
      const prev=headings[active]?.button, b=headings[next]?.button
      prev?.classList.remove('current')
      prev?.removeAttribute('aria-current')
      b?.classList.add('current')
      b?.setAttribute('aria-current','location')
      active=next
      updateBookmark()
    }
    if(!raw && current && !locked) {
      lastPosition=getPosition()
      lastTop=reading.scrollTop
      current.position=lastPosition
    }
  }
  const storeSoon=debounce(()=>saveState(current),250)
  let frame=0
  reading.addEventListener('scroll',()=>{
    if(frame) return
    frame=requestAnimationFrame(()=>{frame=0;updateProgress();storeSoon()})
  },{passive:true})
  $('progress').oninput=e=>{
    reading.scrollTop=Number(e.target.value)/1000*maxScroll()
    updateProgress()
  }
  function removeMark(mark) {
    current.marks=current.marks.filter(m=>m!==mark)
    renderMarks()
    saveState(current)
    notify('已移除书签')
  }
  $('bookmark').onclick=()=>{
    const existing=current.marks.find(m=>m.section===active)
    if(existing) return removeMark(existing)
    current.marks.push({section:active,label:headings[active]?.label||current.name,position:getPosition()})
    current.marks.sort((a,b)=>a.position.y-b.position.y)
    $('marks').hidden=false
    $('markGroup').querySelector('button').setAttribute('aria-expanded','true')
    renderMarks()
    saveState(current)
    notify('已在当前位置添加书签')
  }
  function releaseImages() {
    for(const src of images.values()) URL.revokeObjectURL(src)
    images.clear()
  }
  function display(pos) {
    locked=true
    active=-1
    const serial=++openSerial
    const layout=()=>{
      if(serial!==openSerial) return
      const position=lastPosition
      if(!raw && position?.index!=null && Math.abs(reading.scrollTop - (lastTop||0))<2) restorePosition(position)
      else updateProgress()
    }
    try {
      headings=render(current,article,{raw,images,copy,layout,enlarge})
    } catch(error) {
      raw=true
      headings=[]
      article.replaceChildren(el('pre','raw',current.text))
      notify('无法排版这份文稿，已切换到源文',4000)
    }
    reading.setAttribute('aria-busy','false')
    renderTOC()
    renderMarks()
    $('filename').textContent=current.name
    $('filename').title=current.name
    document.title=current.name+' · 墨屿'
    document.querySelector('[data-action=source] span').textContent=raw?'返回排版阅读':'查看源文'
    locked=false
    restorePosition(pos||{y:0})
    // A second pass accounts for newly decoded images and initial font layout.
    requestAnimationFrame(()=>{if(serial===openSerial && pos && !raw) restorePosition(pos)})
  }
  function openDoc(doc,force=false) {
    closeSearch()
    hideDrawer()
    if(current===doc && !force) return
    if(current) saveState(current)
    current=doc
    docs=[doc,...docs.filter(d=>d!==doc)]
    raw=false
    releaseImages()
    // Continue displaying illustrations that were saved by earlier versions.
    for(const [name,file] of doc.attachments||[]) images.set(name,URL.createObjectURL(file))
    renderFiles()
    display(doc.position)
    saveList()
  }
  function toggleRaw() {
    closeSearch()
    const pos=raw?current.position:{y:ratio()}
    raw=!raw
    display(pos)
    notify(raw?'正在查看 Markdown 源文':'已返回排版阅读')
  }
  function clearMatches() {
    const parents=new Set()
    for(const mark of searchMarks.flat()) {
      parents.add(mark.parentNode)
      mark.replaceWith(document.createTextNode(mark.textContent))
    }
    for(const p of parents) p?.normalize()
    searchMarks=[];matchIndex=-1
    $('matches').textContent=''
    $('prev').disabled=$('next').disabled=true
  }
  function moveMatch(delta) {
    if(!searchMarks.length) return
    searchMarks[matchIndex]?.forEach(node=>node.classList.remove('hit'))
    matchIndex=(matchIndex+delta+searchMarks.length)%searchMarks.length
    const group=searchMarks[matchIndex]
    group.forEach(node=>node.classList.add('hit'))
    group[0].scrollIntoView({block:'center',inline:'nearest'})
    $('matches').textContent=(matchIndex+1)+' / '+searchMarks.length+(searchMarks.length>=1000?'+':'')
  }
  function search() {
    clearTimeout(queryTimer)
    queryTimer=null
    clearMatches()
    const q=$('query').value.trim()
    if(!q) return
    const re=new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi')
    const walker=document.createTreeWalker(article,NodeFilter.SHOW_TEXT)
    // Search a paragraph as a unit, even across emphasis or a link. Keep
    // original elements and listeners, adding a mark per text-node fragment.
    const blocks=[]
    for(let node=walker.nextNode();node;node=walker.nextNode()) {
      const parent=node.parentElement
      if(parent.closest('.metadata,.codehead,button,.katex,svg')) continue
      const host=parent.closest('p,pre,li,h1,h2,h3,h4,h5,h6,td,th,blockquote')||parent
      if(blocks[blocks.length-1]?.host!==host) blocks.push({host,text:'',nodes:[]})
      const block=blocks[blocks.length-1]
      block.nodes.push({node,start:block.text.length})
      block.text+=node.nodeValue
    }
    for(const {nodes,text} of blocks) {
      re.lastIndex=0
      const ranges=[]
      let match
      while(searchMarks.length<1000 && (match=re.exec(text))) {
        const group=[]
        ranges.push({start:match.index,end:re.lastIndex,group})
        searchMarks.push(group)
      }
      if(!ranges.length) continue
      let cursor=0
      for(const {node,start} of nodes) {
        const str=node.nodeValue, end=start+str.length
        while(cursor<ranges.length && ranges[cursor].end<=start) cursor++
        if(cursor===ranges.length) break
        if(!str.length || ranges[cursor].start>=end) continue
        const frag=document.createDocumentFragment()
        let offset=0
        for(let i=cursor;i<ranges.length && ranges[i].start<end;i++) {
          const r=ranges[i], from=Math.max(0,r.start-start), to=Math.min(str.length,r.end-start)
          const mark=el('mark','',str.slice(from,to))
          r.group.push(mark)
          frag.append(str.slice(offset,from),mark)
          offset=to
        }
        frag.append(str.slice(offset))
        node.replaceWith(frag)
      }
      if(searchMarks.length>=1000) break
    }
    $('prev').disabled=$('next').disabled=!searchMarks.length
    if(!searchMarks.length) $('matches').textContent='未找到'
    else moveMatch(1)
  }
  function openSearch() {
    if(focused) focusMode(false)
    hideDrawer()
    $('searchbar').hidden=false
    $('find').classList.add('on')
    $('query').focus()
    $('query').select()
    if(!$('query').value) clearMatches()
  }
  function closeSearch() {
    if($('searchbar').hidden) return
    clearTimeout(queryTimer)
    queryTimer=null
    clearMatches()
    $('query').value=''
    $('searchbar').hidden=true
    $('find').classList.remove('on')
    updateProgress()
  }
  $('find').onclick=()=>$('searchbar').hidden?openSearch():closeSearch()
  $('query').oninput=()=>{clearTimeout(queryTimer);queryTimer=setTimeout(search,130)}
  $('query').onkeydown=e=>{
    if(e.key==='Enter' && !e.isComposing) {
      e.preventDefault()
      if(!searchMarks.length || queryTimer) search()
      else moveMatch(e.shiftKey?-1:1)
    }
  }
  $('next').onclick=()=>moveMatch(1)
  $('prev').onclick=()=>moveMatch(-1)
  $('endfind').onclick=closeSearch
  article.addEventListener('click',e=>{
    const a=e.target.closest('a')
    if(!a||e.defaultPrevented||!a.hash&&!a.dataset.file&&a.getAttribute('href')!=='#') return
    if(!a.getAttribute('href')?.startsWith('#')) return
    e.preventDefault()
    if(a.dataset.file) {
      const name=baseName(a.dataset.file)
      const doc=docs.find(d=>d.name.normalize('NFC')===name)
      if(!doc) return notify('请先打开链接指向的本地文稿')
      openDoc(doc)
    }
    const target=decodeURL((a.dataset.file?.split('#')[1]||a.hash.slice(1)))
    if(!target) return jump(article.firstElementChild)
    const node=document.getElementById(target)
    const match=node&&article.contains(node)?node:headings.find(h=>h.key===slug(target))?.node
    if(match) jump(match)
    else notify('没有找到对应的小节')
  })
  function dialog(title,content,box=false) {
    hidePopup()
    dlg.classList.toggle('lightbox',box)
    $('dialogTitle').textContent=title
    if(typeof content==='string') body.innerHTML=content
    else body.replaceChildren(content)
    if(!dlg.open) dlg.showModal()
    dlg.scrollTop=0
  }
  function closeDialog(){if(dlg.open) dlg.close()}
  $('closeDialog').onclick=closeDialog
  dlg.addEventListener('click',e=>{
    const r=dlg.getBoundingClientRect()
    if(e.target===dlg && (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)) closeDialog()
  })
  function enlarge(image) {
    dialog('查看图片',image.cloneNode(),true)
  }
  function confirmAction(title,message,action,callback) {
    dialog(title,el('p','',message))
    const row=el('div','dialog-buttons')
    const cancel=btn(null,'取消',closeDialog,'secondary')
    const ok=btn(null,action,()=>{closeDialog();callback()},'primary remove')
    cancel.textContent='取消';ok.textContent=action
    row.append(cancel,ok)
    body.append(row)
    cancel.focus()
  }
  function homeGuide() {
    dialog('添加到主屏幕','<p>在 iPad 上，可以从主屏幕直接打开墨屿。</p><ol><li>在 <strong>Safari 浏览器</strong>中打开墨屿的网址，按页面提示登录。</li><li>轻点工具栏的「分享」，选择「添加到主屏幕」。找不到时，向下滚动或轻点「编辑操作」。</li><li>如果看到「作为网页 App 打开」，保持开启，然后轻点「添加」。</li><li>联网点开主屏幕的墨屿，在「设置」中确认离线资源状态，再打开自己的文稿。</li></ol><p class="hint">Safari 和主屏幕 App 可能使用各自的阅读记录。系统清理网站数据后，需要重新联网打开。</p>')
  }
  function showSettings() {
    dialog('设置','<label class="row"><strong>记住最近阅读</strong><input id="keep" type="checkbox"></label><p class="hint">在这台设备的浏览器里保存文稿副本、书签和进度。关闭后清除这些记录，保留排版偏好。原文件不会改动。</p><button class="row danger" id="clear">清除本机阅读记录</button><button class="row" id="restore">恢复示例文稿</button><hr><button class="row" id="guide">添加到主屏幕'+icon('right')+'</button><p id="offline" class="hint"></p><button class="row" id="tips">打开文件与快捷键'+icon('right')+'</button><button class="row" id="trouble">无法打开文件'+icon('right')+'</button><hr><p class="hint">墨屿 1.1.1 · 文稿在设备上解析。只有点按外部图片或链接时，才会访问对应网站。</p>')
    $('keep').checked=remember
    $('keep').onchange=e=>{
      if(!e.target.checked) {
        e.target.checked=true
        confirmAction('关闭阅读记录？','本机保存的文稿副本、进度和书签会被清除。已打开的文稿可继续读到关闭页面。','关闭并清除',()=>clearHistory(false))
      } else {
        remember=true
        write('remember',true)
        for(const doc of docs) {persist(doc);saveState(doc)}
        saveList()
        notify('已开启阅读记录')
      }
    }
    $('restore').onclick=()=>{
      hiddenSamples=[]
      for(const doc of samples) if(!docs.includes(doc)) docs.push(restoreState(doc))
      renderFiles();saveList();closeDialog();notify('示例文稿已恢复')
    }
    $('clear').onclick=()=>confirmAction('清除阅读记录？','将从此浏览器清除文稿副本、进度和书签，恢复初始示例文稿。不会删除「文件」里的原件。','清除记录',()=>clearHistory(remember,true))
    $('offline').textContent=offline.message
    $('guide').onclick=homeGuide
    $('trouble').onclick=()=>importHelp()
    $('tips').onclick=()=>dialog('打开文件与快捷键','<p>点「打开文件」，从「我的 iPad」或 iCloud 云盘选择 .md、.markdown、.mdown 或 .txt 文件。单击文件名即可选择。多选请使用「更多操作」里的「打开多个文件」，也可以把文件拖到阅读页。单篇文稿最大 5 MB。</p><p>仅导入 Markdown 和纯文本文稿。文内嵌入的图片会直接显示，外部图片需轻点后加载。</p><p>也可以在「更多操作」中粘贴 Markdown，或切换到源文查看原始标记。</p><hr><div class="row">打开文件<kbd>⌘ O</kbd></div><div class="row">查找<kbd>⌘ F</kbd></div><div class="row">添加或移除书签<kbd>⌘ D</kbd></div><div class="row">退出专注阅读<kbd>Esc</kbd></div><p class="hint">部分组合键可能由系统或浏览器接管。</p>')
  }
  $('settings').onclick=showSettings
  async function clearHistory(enabled,reset=false) {
    stopImport()
    storeSoon.cancel()
    try {if(db) await storage('clear')}
    catch {return notify('浏览器未能清除本机记录，请在系统设置中清除网站数据',5000)}
    remember=enabled
    write('remember',remember)
    for (const k of ['hidden','current','order']) write(k,null)
    for(const doc of docs) clearPosition(doc)
    if(reset) {
      current=null; hiddenSamples=[]
      docs=samples.map(restoreState)
      openDoc(docs[0])
    } else renderMarks()
    notify(enabled?'已清除本机阅读记录':'已清除记录，本次文稿仅临时保留')
  }
  function removeDoc(doc) {
    if(docs.length===1 && doc.id==='lake') return notify('请先打开另一份文稿，再移除最后一份示例')
    confirmAction('移除文稿？','将移除「'+doc.name+'」的本机副本、进度和书签。原文件不受影响。','移除',async()=>{
      if(doc.user && db) {
        try {await storage('delete',doc.id)}
        catch {return notify('无法移除本机副本，请稍后重试')}
      }
      if(!doc.user) hiddenSamples.push(doc.id)
      docs=docs.filter(d=>d!==doc)
      clearPosition(doc)
      if(!docs.length) {
        hiddenSamples=hiddenSamples.filter(x=>x!=='lake')
        docs=[restoreState(samples[0])]
      }
      if(current===doc) {current=null;openDoc(docs[0])}
      else {renderFiles();saveList()}
      notify('已从列表中移除')
    })
  }
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text)
      notify('已复制')
    } catch {
      const area=el('textarea')
      area.value=text
      area.readOnly=true
      dialog('请长按复制',area)
      area.focus()
      area.select()
    }
  }
  function save(doc) {
    const a=el('a')
    const content=doc.text
    a.href=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}))
    a.download=doc.name
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  }
  function pasteDialog() {
    dialog('粘贴文本','<textarea id="pasteArea" placeholder="在这里粘贴 Markdown 或纯文本…" aria-label="粘贴 Markdown" spellcheck="false"></textarea><div class="dialog-buttons"><button class="secondary" id="cancelPaste">取消</button><button class="primary" id="readPaste" disabled>开始阅读</button></div>')
    const area=$('pasteArea')
    area.oninput=()=>$('readPaste').disabled=!area.value.trim()
    $('readPaste').onclick=()=>{
      const text=area.value
      const name=(text.match(/^#\s+(.+)$/m)?.[1]||text.trim().split('\n')[0]||'粘贴文稿').replace(/[\\/:*?"<>|]/g,'').trim().slice(0,32)
      closeDialog()
      importFiles([new File([text],(name||'粘贴文稿')+'.md')])
    }
    $('cancelPaste').onclick=closeDialog
    area.focus()
  }
  all('.menu button').forEach(b=>b.onclick=()=>{
    const doc=fileTarget
    hidePopup()
    const actions={open:openPicker,batch:()=>$('batchPicker').click(),paste:pasteDialog,source:toggleRaw,copy:()=>copy(current.text),download:()=>save(current),print:()=>{closeSearch();window.print()},home:homeGuide,settings:showSettings,read:()=>openDoc(doc),save:()=>save(doc),remove:()=>removeDoc(doc)}
    actions[b.dataset.action]()
  })
  const {timed,isText,filename,readDocument,identity,attachPicker}=window.MoyuIO
  let awaitingPicker=null, job=null
  const showFileStatus=(message,busy=true)=>{
    $('fileSpinner').hidden=!busy
    $('fileMessage').textContent=message
    $('fileStatus').hidden=false
    label($('fileDismiss'),busy?'取消打开':'关闭提示')
  }
  function stopImport() {
    if(awaitingPicker) clearTimeout(awaitingPicker.timer)
    awaitingPicker=null
    job?.abort()
    job=null
    $('fileStatus').hidden=true
  }
  function openPicker() {
    const field=$('topPicker').getClientRects().length ? $('topPicker') : $('picker')
    field.click()
  }
  function importHelp(reason='',failed=[]) {
    stopImport()
    const panel=el('div')
    if(reason) panel.append(el('p','file-details',reason))
    panel.append(el('p','','如果文件名旁有云朵图标，请先让 iPad 下载文件。'))
    const steps=el('ol')
    for(const line of [
      '打开系统「文件」App，长按文稿，选择「立即下载」或轻点云朵图标。',
      '等下载完成，再回到墨屿重新选择。如果仍打不开，可复制到「我的 iPad」后再选。',
      '也可以在分屏中把文稿直接拖到阅读区，或复制原文后点「粘贴文本」。'
    ]) steps.append(el('li','',line))
    panel.append(steps)
    const row=el('div','dialog-buttons file-buttons')
    const choice=(name,callback,style='secondary')=>{
      const b=btn(null,name,()=>{closeDialog();callback()},style)
      b.textContent=name
      row.append(b)
    }
    choice('粘贴文本',pasteDialog)
    if(failed.length) choice('重试读取',()=>importFiles(failed))
    choice('重新选择',openPicker,'primary')
    panel.append(row)
    dialog('打开文稿',panel)
  }
  $('fileHelp').onclick=()=>importHelp()
  $('fileDismiss').onclick=stopImport
  function recoverSelection() {
    const pending=awaitingPicker
    if(!pending || document.hidden || pending.receive()) return
    if(Date.now()-pending.start>=1400) showFileStatus('还没收到文稿。若文件在云端，请先下载。',false)
  }
  const pickerCallbacks={
    start(input,receive) {
      stopImport()
      awaitingPicker={input,receive,start:Date.now(),timer:setTimeout(recoverSelection,1600)}
    },
    receive(files) {importFiles(files)},
    empty(input) {
      if(!awaitingPicker || awaitingPicker.input===input) {
        stopImport()
        showFileStatus('系统没有返回文件，请下载后重新选择。',false)
      }
    },
    cancel(input) {
      if(awaitingPicker?.input!==input) return
      stopImport()
      notify('未选取文件',1800)
    }
  }
  for(const field of ['picker','topPicker','batchPicker']) attachPicker($(field),pickerCallbacks)
  // Some iPad file providers populate FileList only when the picker dismisses.
  for(const event of ['focus','pageshow']) window.addEventListener(event,()=>{if(awaitingPicker) setTimeout(recoverSelection,250)})
  document.addEventListener('visibilitychange',()=>{if(!document.hidden && awaitingPicker) setTimeout(recoverSelection,250)})
  async function importFiles(files) {
    stopImport()
    if(!files.length) return
    const texts=files.filter(isText)
    if(!texts.length) return notify('请选择 .md、.markdown 或 .txt 文稿',4500)
    const controller=new AbortController()
    const {signal}=controller
    job=controller
    const added=[], failed=[], issues=[]
    const skipped=files.length-texts.length
    let empty=false
    try {
      for(const [index,file] of texts.entries()) {
        const name=filename(file)||'未命名文稿.md'
        const count=texts.length>1?'（'+(index+1)+'/'+texts.length+'）':''
        showFileStatus('正在读取'+count+'「'+name+'」')
        try {
          const text=await readDocument(file,signal,()=>showFileStatus('正在重新读取「'+name+'」'))
          const id=await identity(name,text,signal)
          if(signal.aborted) return
          const doc=docs.find(d=>d.id===id && d.text===text && d.name===name)
            || restoreState({id,name,date:file.lastModified||Date.now(),text,user:true})
          if(added.includes(doc)) continue
          // Opening is independent of IndexedDB. A blocked write never hides
          // the first readable document or prevents a subsequent new selection.
          if(!added.length) {
            openDoc(doc,true)
            empty=!text.trim()
          } else {
            docs=docs.filter(d=>d!==doc)
            docs.splice(added.length,0,doc)
            renderFiles()
            saveList()
          }
          added.push(doc)
          persist(doc)
        } catch(e) {
          if(signal.aborted) return
          if(!['size','binary'].includes(e.code)) failed.push(file)
          const msg=['size','read','binary'].includes(e.code)?e.message:'未能打开文稿，请重新选择。'
          issues.push('「'+name+'」'+msg)
        }
      }
      if(signal.aborted) return
      if(issues.length) {
        const summary=issues.slice(0,3).join('\n')+(issues.length>3?'\n另有 '+(issues.length-3)+' 份未打开。':'')
        if(!dlg.open) importHelp(summary,failed)
        else notify(summary,6000)
      } else if(empty) {
        showFileStatus('文件内容为空。若原件有内容，请先在「文件」中下载。',false)
      } else if(added.length) {
        const count=added.length
        const note=(count>1?'已打开 '+count+' 份文稿':'已打开「'+added[0].name+'」')+(skipped?'，已跳过 '+skipped+' 个不支持的文件':'')
        notify(note,1900)
      }
    } finally {
      if(job===controller) {
        job=null
        if(!empty) $('fileStatus').hidden=true
      }
    }
  }
  let dragLevel=0
  document.addEventListener('dragenter',e=>{
    if(!e.dataTransfer?.types.includes('Files')) return
    e.preventDefault()
    if(++dragLevel>0) $('drop').hidden=false
  })
  document.addEventListener('dragover',e=>e.preventDefault())
  document.addEventListener('dragleave',()=>{if(--dragLevel<=0) {dragLevel=0;$('drop').hidden=true}})
  document.addEventListener('drop',e=>{
    e.preventDefault()
    dragLevel=0;$('drop').hidden=true
    if(dlg.open) return
    hidePopup()
    importFiles(Array.from(e.dataTransfer.files))
  })
  document.addEventListener('keydown',e=>{
    if(dlg.open||e.isComposing) return
    if(e.key==='Escape') {
      if(!$('fileStatus').hidden) stopImport()
      else if(popAnchor) hidePopup(true)
      else if(document.body.classList.contains('drawer')) hideDrawer()
      else if(!$('searchbar').hidden) closeSearch()
      else if(focused) focusMode(false)
      return
    }
    if(e.key==='Tab' && (popAnchor || document.body.classList.contains('drawer'))) {
      const host=popAnchor?document.querySelector('.popover:not([hidden])'):sidebar
      const list=all('button:not(:disabled),input',host).filter(n=>n.offsetWidth)
      const index=list.indexOf(document.activeElement)
      if(index<0 || (index===0&&e.shiftKey) || (index===list.length-1&&!e.shiftKey)) {
        e.preventDefault()
        list[e.shiftKey?list.length-1:0]?.focus()
      }
    }
    if(e.metaKey||e.ctrlKey) {
      const action={f:openSearch,o:openPicker,d:()=>$('bookmark').click()}[e.key.toLowerCase()]
      if(action) {
        e.preventDefault()
        hidePopup()
        action()
      }
    } else if(!e.target.closest('input,textarea,button') && !popAnchor) {
      if(['PageUp','PageDown','ArrowUp','ArrowDown','Home','End',' '].includes(e.key)) {
        e.preventDefault()
        const page=reading.clientHeight*.85
        const delta={PageUp:-page,PageDown:page,ArrowUp:-50,ArrowDown:50,Home:-maxScroll(),End:maxScroll(),' ':e.shiftKey?-page:page}
        reading.scrollTop+=delta[e.key]
      }
    }
  })
  window.addEventListener('resize',debounce(()=>{
    if(popAnchor && !narrow.matches) hidePopup()
    if(!raw && lastPosition) restorePosition(lastPosition)
    else updateProgress()
  },100))
  function flush() {
    if(!raw) updateProgress()
    saveState(current)
  }
  window.addEventListener('pagehide',flush)
  document.addEventListener('visibilitychange',()=>{if(document.hidden) flush()})
  async function prepareOffline() {
    if(location.protocol==='file:' || window.MoyuStandalone) offline.message='单文件版本已内置阅读资源。'
    else if('serviceWorker' in navigator) {
      try {
        const reg=await navigator.serviceWorker.register('./sw.js')
        const active=await Promise.race([navigator.serviceWorker.ready,new Promise(r=>setTimeout(()=>r(null),15000))])
        if(!active || !reg.active || !(await caches.match(reg.scope))) throw Error('not ready')
        offline.message='离线资源已就绪。清除网站数据或登录过期后可能需要联网。'
      } catch {offline.message='尚未确认离线资源可用，请保持联网。'}
    } else offline.message='此浏览环境不支持离线缓存，请联网打开。'
    if($('offline')) $('offline').textContent=offline.message
  }
  let loadingLibrary
  async function init() {
    applyPrefs()
    showSidebar(!narrow.matches && expanded)
    let local=[]
    try {
      db=await timed(openDB,4000)
      if(remember) local=await storage('getAll')
    } catch {db=null;notify('此浏览环境无法保存文稿，仅本次可读',4000)}
    const order=read('order',[])
    const existing=new Set(docs.map(d=>d.id))
    const library=[...local,...builtins()].filter(d=>!existing.has(d.id)).map(restoreState)
    const index=d=>order.includes(d.id)?order.indexOf(d.id):Infinity
    library.sort((a,b)=>index(a)-index(b))
    docs.push(...library)
    if(!docs.length) {hiddenSamples=[];docs=samples.map(restoreState)}
    if(!current) openDoc(docs.find(d=>d.id===read('current',null))||docs[0])
    else {renderFiles();saveList()}
    prepareOffline()
  }
  loadingLibrary=init()
})()
