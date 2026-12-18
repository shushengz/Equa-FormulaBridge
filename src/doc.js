function equations(doc){return Array.from(doc.getElementsByTagName('*')).filter(e=>
   (e.namespaceURI===W&&e.localName==='object'&&/^Equation\.(DSMT|3)/.test(first(e,'OLEObject')?.getAttribute('ProgID')))||
   (e.namespaceURI===M&&e.localName==='oMath'))
}
const mainPath='word/document.xml',relPath='word/_rels/document.xml.rels'
const xml=x=>{
 check(!/<!DOCTYPE/i.test(x),'暂不支持带 DTD 的文档')
 const d=new DOMParser().parseFromString(x,'application/xml')
 check(!d.querySelector('parsererror'),'无法读取文档 XML')
 return d
}
const serial=d=>new XMLSerializer().serializeToString(d)
const first=(e,k)=>e.getElementsByTagNameNS('*',k)[0]
const wrapper=expr=>'<m:oMath xmlns:m="'+M+'" xmlns:w="'+W+'">'+word(parseFormula(expr))+'</m:oMath>'
const pathFor=t=>/^(media|embeddings)\/[\w .-]+$/.test(t)?'word/'+t:null
function context(e){
 const p=e.parentElement.localName==='r'?e.parentElement.parentElement:e.parentElement
 const kids=Array.from(p.children),i=kids.indexOf(e.parentElement.localName==='r'?e.parentElement:e)
 const text=k=>k.localName==='oMath'||first(k,'object')?' ◇ ':k.textContent
 const a=kids.slice(0,i).map(text).join(''),b=kids.slice(i+1).map(text).join('')
 return [a.length>90?'… '+a.slice(-90).replace(/^\S*\s/,''):a,b.length>90?b.slice(0,90).replace(/\s\S*$/,'')+' …':b]
}
async function readDoc(bytes){
 check(bytes.byteLength<=80*1024*1024,'请打开小于 80 MB 的文档')
 const zip=await JSZip.loadAsync(bytes)
 check(zip.file(mainPath)&&zip.file(relPath),'请使用未加密的 .docx 文件')
 check(!zip.file('word/vbaProject.bin')&&!Object.keys(zip.files).some(x=>x.startsWith('_xmlsignatures/')),'暂不处理带宏或数字签名的文件')
 const raw=await zip.file(mainPath).async('string')
 const doc=xml(raw),rels=xml(await zip.file(relPath).async('string'))
 const targets=new Map(Array.from(rels.documentElement.children,r=>[r.getAttribute('Id'),r.getAttribute('TargetMode')==='External'?null:pathFor(r.getAttribute('Target'))]))
 const nodes=equations(doc)
 let items=[],skipped=0
 for(const [pos,obj] of nodes.entries()){
   const isMT=obj.namespaceURI===W
   const node=isMT?obj.parentElement:obj
   const ids=[],ctx=context(obj)
   let src='',reason=''
   try{
    if(isMT){
     check(node.localName==='r'&&node.parentElement.localName==='p'&&Array.from(node.children).every(c=>c===obj||c.localName==='rPr'),'混排或修订区域已保留')
     let data
     for(const [key,reader] of [['OLEObject',nativeStream],['imagedata',wmfStream]]){
       const id=first(obj,key)?.getAttributeNS(R,'id')
       if(id)ids.push(id)
       if(!data&&targets.get(id)){
        const f=zip.file(targets.get(id))
        if(f&&f._data.uncompressedSize<8e6){
         try{data=reader(await f.async('uint8array'))}catch{}
        }
       }
     }
     check(data,'找不到可读取的 MathType 数据')
     src=decodeMTEF(data)
     parseFormula(src)
    }else{
     const parent=obj.parentElement
     check(parent.namespaceURI===W&&parent.localName==='p'||
       parent.namespaceURI===M&&parent.localName==='oMathPara'&&parent.parentElement.localName==='p'&&Array.from(parent.children).every(c=>c===obj||c.localName==='oMathParaPr'))
     src=unpack(obj)
     parseFormula(src)
    }
   }catch(err){
    if(!isMT){skipped++;continue}
    reason=err.message;src=''
   }
   items.push({pos,isMT,ids,ctx,src,value:src,reason})
 }
 return {bytes,raw,items,skipped,targets}
}
async function exportDoc(model,onlyChanged){
 const {items,bytes,raw,targets}=model
 const zip=await JSZip.loadAsync(bytes),doc=xml(raw)
 const nodes=equations(doc)
 let used=new Set(),count=0
 for(const it of items){
   if(it.reason||((onlyChanged||!it.isMT)&&it.value===it.src))continue
   let obj=nodes[it.pos],node=it.isMT?obj.parentElement:obj
   let eq=xml(wrapper(texInput(it.value))).documentElement
   node.replaceWith(doc.importNode(eq,true))
   it.ids.forEach(id=>used.add(id));count++
 }
 check(count,'没有需要导出的公式')
 let output=serial(doc)
 xml(output)
 zip.file(mainPath,output)
 if(used.size){
   const rels=xml(await zip.file(relPath).async('string'))
   const candidates=new Set()
   const live=new Set(Array.from(doc.getElementsByTagName('*')).flatMap(e=>Array.from(e.attributes).filter(a=>a.namespaceURI===R).map(a=>a.value)))
   for(const r of Array.from(rels.documentElement.children)){
     const id=r.getAttribute('Id')
     if(used.has(id)&&!live.has(id)&&targets.get(id)){
       candidates.add(targets.get(id));r.remove()
     }
   }
   zip.file(relPath,serial(rels))
   // Keep shared media, including relationships in headers and footers.
   for(const path of Object.keys(zip.files).filter(n=>n.endsWith('.rels'))){
     const refs=xml(await zip.file(path).async('string'))
     for(const rel of refs.documentElement.children){
       const name=rel.getAttribute('Target')?.split('/').pop()
       for(const f of candidates)if(f.endsWith('/'+name))candidates.delete(f)
     }
   }
   const types=xml(await zip.file('[Content_Types].xml').async('string'))
   for(const part of Array.from(types.documentElement.children))if(candidates.has(part.getAttribute('PartName')?.slice(1)))part.remove()
   for(const path of candidates)zip.remove(path)
   zip.file('[Content_Types].xml',serial(types))
 }
 return zip.generateAsync({type:'uint8array',compression:'DEFLATE'})
}
