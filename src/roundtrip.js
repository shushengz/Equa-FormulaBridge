const V='urn:schemas-microsoft-com:vml',O='urn:schemas-microsoft-com:office:office'
function verifyMTEF(tree,mt){
 const back=parseFormula(decodeMTEF(mt))
 // Omit redundant grouping, but keep scripts and all operand boundaries.
 function canon(n){
   if(!n)return ''
   if(n.k==='row')return n.a.map(canon).join('')
   if(n.k==='r'&&n.style==='boldsymbol')return Array.from(n.t,c=>JSON.stringify(['boldsymbol',c])).join('')
   if(n.k==='r')return n.style&&n.style!=='mathrm'?glyphs(n.style,n.t):n.t
   if(n.k==='mat')return JSON.stringify(['mat',n.rows.map(r=>r.map(canon))])
   return JSON.stringify([n.k,n.k==='d'?n.a+n.b:n.k==='int'?n.op:'',canon(n.x),canon(n.y),canon(n.l),canon(n.h)])
 }
 check(canon(tree)===canon(back),'回读校验未通过，无法无损表示该结构')
}
function transplant(doc,it,el,ids,view,seq){
 let run=it.isMT?el.parentElement:null
 if(!run){
   if(el.parentElement.namespaceURI===M&&el.parentElement.localName==='oMathPara')el=el.parentElement
   check(el.parentElement.namespaceURI===W&&el.parentElement.localName==='p','仅支持正文段落中的独立公式')
   let shapeID='_x0000_i'+seq
   const src='<w:r xmlns:w="'+W+'" xmlns:o="'+O+'" xmlns:v="'+V+'" xmlns:r="'+R+'">'+
    '<w:rPr/><w:object><v:shape id="'+shapeID+'" type="#_x0000_t75" o:spt="75" o:ole="t" filled="f" stroked="f">'+
    '<v:imagedata o:title=""/><o:lock v:ext="edit" aspectratio="t"/></v:shape>'+
    '<o:OLEObject Type="Embed" ProgID="Equation.DSMT4" ShapeID="'+shapeID+'" DrawAspect="Content" ObjectID="_'+(1600000000+seq)+'"/></w:object></w:r>'
   run=doc.importNode(xml(src).documentElement,true)
   el.replaceWith(run)
 }
 const shape=first(run,'shape'),ole=first(run,'OLEObject'),img=first(run,'imagedata')
 check(shape&&ole&&img,'此对象的预览方式不支持回写')
 ole.setAttribute('ProgID','Equation.DSMT4')
 ole.setAttribute('Type','Embed')
 ole.setAttributeNS(R,'r:id',ids[0]);img.setAttributeNS(R,'r:id',ids[1])
 if(view.width){
   const style=(shape.getAttribute('style')||'').replace(/(?:width|height)\s*:[^;]*;?/ig,'')
   shape.setAttribute('style',(style?style+';':'')+'height:'+view.height.toFixed(2)+'pt;width:'+view.width.toFixed(2)+'pt;')
   const obj=first(run,'object')
   for(const attr of ['dxaOrig','dyaOrig'])obj.removeAttributeNS(W,attr)
   let pr=first(run,'rPr')
   if(!pr){pr=doc.createElementNS(W,'w:rPr');run.prepend(pr)}
   let pos=first(pr,'position')
   if(!pos){pos=doc.createElementNS(W,'w:position');pr.append(pos)}
   pos.setAttributeNS(W,'w:val',String(-Math.round(view.descent*2)))
 }
}
async function exportMathType(model,onlyChanged=false,quality='hd'){
 const {items,bytes,raw,targets}=model
 const zip=await JSZip.loadAsync(bytes),doc=xml(raw)
 const nodes=equations(doc)
 const rels=xml(await zip.file(relPath).async('string'))
 const types=xml(await zip.file('[Content_Types].xml').async('string'))
 const ids=new Set(Array.from(rels.documentElement.children,e=>e.getAttribute('Id')))
 const oldIds=new Set(),done=[]
 let seq=3000
 function link(id,path,kind,mime,ext){
   const r=rels.createElementNS(rels.documentElement.namespaceURI,'Relationship')
   r.setAttribute('Id',id);r.setAttribute('Target',path.slice(5));r.setAttribute('Type',R+'/'+kind)
   rels.documentElement.append(r);ids.add(id)
   const found=Array.from(types.documentElement.children).find(e=>e.getAttribute('Extension')?.toLowerCase()===ext)
   if(found?.getAttribute('ContentType')!==mime){
     const entry=types.createElementNS(types.documentElement.namespaceURI,found?'Override':'Default')
     entry.setAttribute(found?'PartName':'Extension',found?'/'+path:ext);entry.setAttribute('ContentType',mime)
     if(found)types.documentElement.append(entry);else types.documentElement.prepend(entry)
   }
 }
 await MathJax.startup.promise
 for(const it of items){
   if(it.reason||(it.isMT||onlyChanged)&&it.src===it.value)continue
   try{
     const el=nodes[it.pos],tree=parseFormula(texInput(it.value)),mt=encodeMTEF(tree)
     verifyMTEF(tree,mt)
     const ole=equationStorage(mt)
     const view=vectorPreview(tree,mt,12,quality!=='vector')
     check(sameBytes(wmfStream(view.data),mt),'预览与公式数据不一致')
     let bid,pid,bin,pic
     do{
       ++seq;bid='rIdMT'+seq;pid='rIdPic'+seq
       bin='word/embeddings/oleObject'+seq+'.bin';pic='word/media/image'+seq+'.wmf'
     }while(ids.has(bid)||ids.has(pid)||zip.file(bin)||zip.file(pic)||raw.includes('_x0000_i'+seq)||raw.includes('_'+(1600000000+seq)))
     link(bid,bin,'oleObject','application/vnd.openxmlformats-officedocument.oleObject','bin')
     link(pid,pic,'image','image/x-wmf','wmf')
     zip.file(bin,ole);zip.file(pic,view.data)
     transplant(doc,it,el,[bid,pid],view,seq)
     it.ids.forEach(id=>oldIds.add(id))
     done.push({pos:it.pos,mt})
   }catch(e){throw Error('第 '+(it.pos+1)+' 处 · '+e.message)}
 }
 check(done.length,'请先修改公式，原文中的 MathType 对象已经可以直接保留')
 const output=serial(doc)
 xml(output);zip.file(mainPath,output)
 const live=new Set(Array.from(doc.getElementsByTagName('*')).flatMap(e=>Array.from(e.attributes).filter(a=>a.namespaceURI===R).map(a=>a.value)))
 const remove=new Set()
 for(const r of Array.from(rels.documentElement.children)){
   const id=r.getAttribute('Id')
   if(oldIds.has(id)&&!live.has(id)&&targets.get(id)){remove.add(targets.get(id));r.remove()}
 }
 zip.file(relPath,serial(rels))
 for(const path of Object.keys(zip.files).filter(n=>n.endsWith('.rels'))){
   const refs=xml(await zip.file(path).async('string'))
   for(const rel of refs.documentElement.children){
     const name=rel.getAttribute('Target')?.split('/').pop()
     for(const f of remove)if(f.endsWith('/'+name))remove.delete(f)
   }
 }
 for(const part of Array.from(types.documentElement.children))if(remove.has(part.getAttribute('PartName')?.slice(1)))part.remove()
 for(const f of remove)zip.remove(f)
 zip.file('[Content_Types].xml',serial(types))
 const result=await zip.generateAsync({type:'uint8array',compression:'DEFLATE'})
 const verify=await readDoc(result)
 const byPos=new Map(verify.items.map(it=>[it.pos,it]))
 for(const {pos,mt} of done){
   const it=byPos.get(pos)
   check(it?.isMT&&it.src===decodeMTEF(mt),'导出后第 '+(pos+1)+' 处未通过回读校验')
 }
 return result
}
