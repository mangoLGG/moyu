import MarkdownIt from 'markdown-it'
import footnote from 'markdown-it-footnote'
import { katex } from '@mdit/plugin-katex'
import hljs from "highlight.js/lib/core"
import javascript from "highlight.js/lib/languages/javascript"
import typescript from "highlight.js/lib/languages/typescript"
import python from "highlight.js/lib/languages/python"
import css from "highlight.js/lib/languages/css"
import json from "highlight.js/lib/languages/json"
import xml from "highlight.js/lib/languages/xml"
import swift from "highlight.js/lib/languages/swift"
import java from "highlight.js/lib/languages/java"
import cpp from "highlight.js/lib/languages/cpp"
import go from "highlight.js/lib/languages/go"
import rust from "highlight.js/lib/languages/rust"
import sql from "highlight.js/lib/languages/sql"
import yaml from "highlight.js/lib/languages/yaml"
import bash from "highlight.js/lib/languages/bash"
for (const [id, lang] of Object.entries({javascript, typescript,python,css,json,xml,swift,java,cpp,go,rust,sql,yaml,bash})) hljs.registerLanguage(id,lang)
window.MoyuLib = {MarkdownIt, footnote, katex, hljs}
