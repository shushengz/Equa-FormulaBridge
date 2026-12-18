// Headless API for the `equa` command line. Each call returns a JSON string.
//
// equaCLI.docx(base64) turns LaTeX written as text in a .docx ($…$, $$…$$,
// \(…\), \[…\]) and every readable Word equation into MathType objects.

// Inline $…$ follows the pandoc rule: no space just inside the dollars and
// no digit right after the closing one, so "$5 and $10" stays text.
const MATH_RE=/\\\\\[[^\u0000]+?\\\\\]|\\\\\([^\u0000]+?\\\\\)|\$\$[^$\u0000]+?\$\$|(?<![\\$])\$(?![\s$])[^$\u0000\n]+?(?<![\s\\])\$(?!\d)|\\\([^\u0000]+?\\\)|\\\[[^\u0000]+?\\\]/g
const XMLNS='http://www.w3.org/XML/1998/namespace'
function formulaError(tex){
 try{
  const tree=parseFormula(texInput(tex)),mt=encodeMTEF(tree)
  verifyMTEF(tree,mt)
  return ''
 }catch(e){return e.message}
}
function textRun(src,text){
 const doc=src.ownerDocument,r=doc.createElementNS(W,'w:r')
 const pr=Array.from(src.children).find(c=>c.namespaceURI===W&&c.localName==='rPr')
 if(pr)r.append(pr.cloneNode(true))
 const t=doc.createElementNS(W,'w:t')
 t.setAttributeNS(XMLNS,'xml:space','preserve');t.textContent=text
 r.append(t)
 return r
}
// Replace LaTeX text in each paragraph with Word equations (OMML).
async function latexTextToOMML(bytes){
 const zip=await JSZip.loadAsync(bytes)
 check(zip.file(mainPath),'不是有效的 .docx 文件')
 const doc=xml(await zip.file(mainPath).async('string'))
 const found=[],failed=[]
 let n=0
 for(const p of Array.from(doc.getElementsByTagNameNS(W,'p'))){
  const kids=Array.from(p.children).filter(k=>!(k.namespaceURI===W&&k.localName==='pPr'))
  const units=[]
  for(const k of kids){
   const plain=k.namespaceURI===W&&k.localName==='r'&&Array.from(k.children).every(c=>c.namespaceURI===W&&['rPr','t'].includes(c.localName))
   if(plain){
    const text=Array.from(k.children).filter(c=>c.localName==='t').map(c=>c.textContent).join('')
    for(const ch of text.split(''))units.push({ch,run:k})
   }else units.push({ch:'\u0000',node:k})
  }
  const text=units.map(u=>u.ch).join('')
  if(!/[$\\]/.test(text))continue
  const matches=[...text.matchAll(MATH_RE)]
  if(!matches.length)continue
  const out=[]
  let pos=0,changed=false,display=false
  const flush=(a,b)=>{
   for(let i=a;i<b;){
    const u=units[i]
    if(u.node){out.push(u.node);i++;continue}
    let j=i,s=''
    while(j<b&&units[j].run===u.run){s+=units[j].ch;j++}
    out.push(textRun(u.run,s));i=j
   }
  }
  for(const m of matches){
   const tex=m[0]
   const isDisplay=tex.startsWith('$$')||tex.startsWith('\\[')||tex.startsWith('\\\\[')
   n++
   const error=formulaError(tex)
   if(error){failed.push({n,tex,error});continue}
   flush(pos,m.index)
   out.push(doc.importNode(xml(wrapper(texInput(tex))).documentElement,true))
   pos=m.index+m[0].length;changed=true;found.push({n,tex})
   if(isDisplay&&text.trim()===tex)display=true
  }
  if(!changed)continue
  flush(pos,units.length)
  for(const k of kids)k.remove()
  p.append(...out)
  if(display){
   let pPr=Array.from(p.children).find(c=>c.namespaceURI===W&&c.localName==='pPr')
   if(!pPr){pPr=doc.createElementNS(W,'w:pPr');p.prepend(pPr)}
   let jc=Array.from(pPr.children).find(c=>c.localName==='jc')
   if(!jc){jc=doc.createElementNS(W,'w:jc');pPr.append(jc)}
   jc.setAttributeNS(W,'w:val','center')
  }
 }
 // \$ stands for a literal dollar sign.
 for(const t of Array.from(doc.getElementsByTagNameNS(W,'t')))if(t.textContent.includes('\\$'))t.textContent=t.textContent.replaceAll('\\$','$')
 zip.file(mainPath,serial(doc))
 return {bytes:await zip.generateAsync({type:'uint8array',compression:'DEFLATE'}),found,failed}
}
async function convertDocx(bytes,quality='hd'){
 await MathJax.startup.promise
 const {bytes:mid,found,failed}=await latexTextToOMML(bytes)
 const model=await readDoc(mid)
 let word=0,kept=0
 for(const it of model.items){
  if(it.isMT){kept++;continue}
  const error=formulaError(it.src)
  if(error){it.reason=error;failed.push({n:'Word 公式 '+(it.pos+1),tex:it.src,error})}
  else word++
 }
 word-=found.length
 check(found.length+word,(kept?'文中 '+kept+' 处公式已经是 MathType，':'没有找到 $…$ 公式或 Word 公式，')+(failed.length?failed.length+' 处 LaTeX 有错误：'+failed.map(f=>f.tex+'（'+f.error+'）').join('；'):'没有需要转换的内容'))
 const data=await exportMathType(model,false,quality)
 return {data,latex:found.length,word,kept,skipped:model.skipped,failed}
}
window.equaCLI={
 async check(list){
  await MathJax.startup.promise
  return JSON.stringify(list.map(tex=>{
   let error=formulaError(tex)
   if(!error)try{vectorPreview(parseFormula(texInput(tex)),encodeMTEF(parseFormula(texInput(tex))))}catch(e){error=e.message}
   return {tex,error}
  }))
 },
 async payload(tex,quality){
  await MathJax.startup.promise
  return JSON.stringify(formulaPayload(tex,quality))
 },
 async docx(b64,quality){
  const r=await convertDocx(fromBase64(b64),quality)
  return JSON.stringify({...r,data:asBase64(r.data)})
 },
}
