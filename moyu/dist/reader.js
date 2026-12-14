'use strict';
(() => {
  const { MarkdownIt, footnote, katex, hljs } = window.MoyuLib
  const paths = {
    panel:'<rect x="2.8" y="4" width="18.4" height="16" rx="2.5"/><path d="M9.2 4v16"/>',
    folder:'<path d="M3 18V6a2 2 0 0 1 2-2h4l2.4 2.6H19a2 2 0 0 1 2 2v1.8M3 18.5l2.4-7a1.6 1.6 0 0 1 1.6-1.1h14c.9 0 1.4.8 1.1 1.6l-2.3 6.5a2 2 0 0 1-2 1.4H4.5A1.5 1.5 0 0 1 3 18.5Z"/>',
    file:'<path d="M13.5 2.5H6.8a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h10.4a2 2 0 0 0 2-2V8.2L13.5 2.5Z"/><path d="M13 3v4a1.5 1.5 0 0 0 1.5 1.5h4M8.5 12.5h7m-7 4H14"/>',
    search:'<circle cx="10.7" cy="10.7" r="7.6"/><path d="m16.5 16.5 4.3 4.3"/>',
    bookmark:'<path class="bookmark-icon" d="M5.5 20.6V5A2 2 0 0 1 7.5 3h9a2 2 0 0 1 2 2v15.6a.4.4 0 0 1-.64.32L12 16.8l-5.86 4.12a.4.4 0 0 1-.64-.32Z"/>',
    focus:'<path d="M8.5 3.5H5.3a1.8 1.8 0 0 0-1.8 1.8v3.2M15.5 3.5h3.2a1.8 1.8 0 0 1 1.8 1.8v3.2m0 7v3.2a1.8 1.8 0 0 1-1.8 1.8h-3.2m-7 0H5.3a1.8 1.8 0 0 1-1.8-1.8v-3.2"/>',
    shrink:'<path d="M8.5 3v5H3M16 3v5h5M8.5 21v-5H3m13 5v-5h5"/>',
    dots:'<path d="M4.5 12h.1M12 12h.1m7.4 0h.1" stroke-width="3.3"/>',
    down:'<path d="m6 9 6 6 6-6"/>', up:'<path d="m6 15 6-6 6 6"/>',right:'<path d="m9 6 6 6-6 6"/>',
    moon:'<path d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z"/>',
    sun:'<circle cx="12" cy="12" r="4.3"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
    gear:'<circle cx="12" cy="12" r="3.2"/><path d="M10.5 2h3l.9 2.4 2 .9 2.4-1.1 2 2-1 2.4.8 2.1 2.1.7v2.1l-2.3.9-.8 2 1 2.2-2.1 2-2.2-1-2 .9-.8 2h-3l-.9-2.2-2-.8-2.3 1-2-2 1-2.3-.8-2-2.1-.9v-2.6l2.2-.8.9-2-1-2.3 2-2 2.4 1 2-.8z" transform="translate(.6 .3) scale(.95)"/>',
    x:'<path d="M6 6l12 12m0-12L6 18"/>', plus:'<path d="M5 12h14M12 5v14"/>', minus:'<path d="M5 12h14"/>',
    auto:'<circle cx="12" cy="12" r="9"/><path d="M12 3v18a9 9 0 0 0 0-18" fill="currentColor"/>',
    paste:'<rect x="8" y="2" width="8" height="5" rx="2"/><path d="M8 4H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2M8 12h8m-8 4h6"/>',
    code:'<path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16"/>',
    copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2"/>',
    save:'<path d="M12 3v11m-4-4 4 4 4-4M4 14v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5"/>',
    printer:'<path d="M6 9V3h12v6m-12 9H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M18 12h.2"/><path d="M6 15h12v6H6z"/>',
    home:'<path d="M3 10 12 3l9 7v9a2 2 0 0 1-2 2h-5v-7h-4v7H5a2 2 0 0 1-2-2z"/>',
    book:'<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
    trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M10 10v7m4-7v7"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M7.5 3v4m9-4v4"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6.8V12l3.4 2.1"/>',
    text:'<path d="M4 8V5h16v3M12 5v14M8 19h8"/>',
    image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.3"/><path d="m3 17 5-5 4 4 4-5 5 6"/>'
  }
  const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[name]+'</svg>'
  const el = (tag, cls, text) => {
    const node = document.createElement(tag)
    if (cls) node.className = cls
    if (text != null) node.textContent = text
    return node
  }
  const btn = (name, label, action, cls='iconbtn') => {
    const node = el('button', cls)
    node.ariaLabel = label
    node.setAttribute('aria-label',label)
    node.title = label
    if (name) node.innerHTML = icon(name)
    node.addEventListener('click',action)
    return node
  }
  function decodeURL(value) {
    try { return decodeURIComponent(value) } catch { return value }
  }
  const baseName = path => decodeURL(path.split(/[?#]/)[0]).split(/[\\/]/).pop().normalize('NFC')
  const slug = str => str.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu,'').replace(/\s+/g,'-')
  const md = new MarkdownIt({
    html:false, linkify:true, maxNesting:32,
    highlight(code,lang) {
      if (!lang || code.length>50000 || !hljs.getLanguage(lang)) return ''
      return hljs.highlight(code,{language:lang,ignoreIllegals:true}).value
    }
  }).use(footnote).use(katex,{trust:false,maxSize:20,maxExpand:500,mathFence:true})
  // All resource requests from the document are deferred until the user opts in.
  md.renderer.rules.image = (tokens, i) => {
    const t = tokens[i]
    return '<span class="image-slot" data-src="'+md.utils.escapeHtml(t.attrGet('src')||'')+'">'+md.utils.escapeHtml(t.content)+'</span>'
  }
  const formatDate = date => {
    if (!date) return ''
    const d = new Date(typeof date === 'string' && date.length===10 ? date+'T12:00:00' : date)
    return Number.isFinite(+d) ? d.getFullYear()+' 年 '+(d.getMonth()+1)+' 月 '+d.getDate()+' 日' : ''
  }
  function measure(text) {
    const other = text.replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu, ' ')
    const cjk = text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu)
    return (cjk?.length||0) + (other.match(/[\p{L}\p{N}]+/gu)?.length||0)
  }
  function decodeFile(bytes) {
    const a = new Uint8Array(bytes)
    let enc = a[0]===255 && a[1]===254?'utf-16le':a[0]===254 && a[1]===255?'utf-16be':'utf-8'
    if (enc === 'utf-8' && a.subarray(0,8192).includes(0)) throw Error('文件好像不是纯文本，请选择 Markdown 或 TXT 文件。')
    let content
    try {content = new TextDecoder(enc,{fatal:true}).decode(a)}
    catch {content = new TextDecoder('gb18030').decode(a)}
    return content.replace(/^\uFEFF/,'')
  }
  function render(doc, article, hooks) {
    if(!doc.text.trim()) {
      article.replaceChildren(el('p','empty','这份文稿是空的'))
      return []
    }
    if (hooks.raw) {
      article.replaceChildren(el('pre','raw',doc.text))
      return []
    }
    if (/\.txt$/i.test(doc.name)) {
      article.replaceChildren(el('pre','raw',doc.text))
    } else {
      article.innerHTML = md.render(doc.text)
    }
    const first = article.firstElementChild
    const title = first?.tagName === 'H1' ? first : el('h1','',doc.name.replace(/\.[^.]+$/,''))
    if (first!==title) article.prepend(title)
    const n = measure(article.textContent)
    const meta = el('div','metadata')
    for (const [glyph,label] of [['calendar',formatDate(doc.date)],['text',n.toLocaleString('zh-CN')+' 字'],['clock','约 '+Math.max(1,Math.ceil(n/340))+' 分钟']]) {
      if (!label) continue
      const item = el('span')
      item.innerHTML = icon(glyph)
      item.append(label)
      meta.append(item)
    }
    title.after(meta)
    for (const a of article.querySelectorAll('a[href]')) {
      const href=a.getAttribute('href')
      if (href.startsWith('#')) continue
      if (/^https?:\/\//i.test(href) || /^mailto:/i.test(href)) {
        a.target='_blank'; a.rel='noopener noreferrer nofollow'
      } else {
        a.removeAttribute('href')
        if (!/^[a-z][a-z0-9+.-]*:/i.test(href)) {
          a.href='#'; a.dataset.file=href
        }
      }
    }
    for (const slot of article.querySelectorAll('.image-slot')) {
      const path=slot.dataset.src, alt=slot.textContent, name=baseName(path)
      const network=/^https?:\/\//i.test(path)
      const isCover = doc.id==='lake' && path==='assets/lake.webp'
      const setImage = src => {
        const img=el('img')
        img.alt=alt || '文稿插图'
        img.referrerPolicy='no-referrer'
        img.addEventListener('load', hooks.layout)
        img.addEventListener('error', () => {
          img.replaceWith(el('span','remote','图片无法显示 · '+(alt||name)))
          hooks.layout()
        })
        img.addEventListener('click', e=>{
          if (!img.closest('a')) hooks.enlarge(img)
        })
        if(isCover) slot.parentElement.className='cover'
        slot.replaceWith(img)
        img.src=src
      }
      if(isCover) setImage(window.MoyuCover||path)
      else if(/^data:image\/(png|gif|jpeg|webp|avif);base64,/i.test(path)) setImage(path)
      else if(!network && hooks.images.has(name)) setImage(hooks.images.get(name))
      else if(network) {
        const label = '加载外部图片 · '+(alt||name||'插图')
        const b=btn('image',label,e=>{
          e.preventDefault()
          setImage(path)
        },'remote')
        b.append(label)
        b.title=decodeURL(path)
        slot.replaceWith(b)
      } else {
        slot.replaceWith(el('span','remote','本地插图未嵌入 · '+(alt||name||'插图')))
      }
    }
    for (const table of article.querySelectorAll('table')) {
      const wrap=el('div','tablewrap')
      table.before(wrap)
      wrap.append(table)
    }
    for (const code of article.querySelectorAll('pre>code')) {
      const wrap=el('div','codebox'), bar=el('div','codehead'), pre=code.parentNode
      const lang=Array.from(code.classList).find(c=>c.startsWith('language-'))
      bar.append(lang?.slice(9) || '代码',btn('copy','复制代码',()=>hooks.copy(code.textContent)))
      pre.before(wrap)
      wrap.append(bar,pre)
    }
    for (const li of article.querySelectorAll('li')) {
      const node = li.firstElementChild?.tagName==='P' && li.firstChild?.nodeType!==3 ? li.firstElementChild.firstChild : li.firstChild
      const m = node?.nodeType===3 && node.nodeValue.match(/^\[([ xX])\]\s+/)
      if (!m) continue
      node.nodeValue=node.nodeValue.slice(m[0].length)
      const cb = el('input')
      cb.type='checkbox'; cb.disabled=true; cb.checked=m[1]!==' '
      li.classList.add('task')
      node.before(cb)
    }
    const slugs=new Set()
    return [...article.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((node,i)=>{
      const label=node.textContent.trim() || '未命名小节'
      const base=slug(label)
      let key=base, serial=0
      while (slugs.has(key)) key=base+'-'+(++serial)
      slugs.add(key)
      node.id='section-'+i
      return {node,key,label,depth:Number(node.tagName.slice(1))}
    })
  }
  window.Moyu = {render,icon,el,btn,decodeFile,slug,baseName,decodeURL,measure}
})()
