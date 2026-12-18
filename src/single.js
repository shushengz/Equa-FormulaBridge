// Single-formula view: paste, edit, preview and copy one formula.
const latexBox=$('latex')
let cleanTex='',copyingTex=null,copyingHow='',discarded='',origin='',originalTex=''
const texDirty=()=>latexBox.value!==cleanTex
const documentDirty=()=>!!model&&lastSave!==snapshot()
function flagChanges(){
 native?.postMessage({action:'dirty',value:texDirty()||documentDirty()})
}
function showStatus(t,kind=''){
 $('info').textContent=t;$('info').className='status '+kind
}
function refreshSingle(){
 const s=latexBox.value.trim(),box=$('live')
 paintCode(latexBox)
 $('copyMT').disabled=true;$('copyTeX').disabled=!s
 $('returnSource').hidden=!originalTex;$('returnSource').disabled=latexBox.value===originalTex
 $('source').textContent=origin||'新建公式'
 $('undoClear').hidden=!discarded
 markHistory()
 try{
  if(!s){
   box.style.fontSize=''
   box.innerHTML='<div id="empty"><b>ƒ</b><strong>粘贴一个公式，或在下方输入 LaTeX</strong><span>在 WPS 或 Word 中选中公式复制，回到这里按 ⌘V</span></div>'
   showStatus('可以直接输入 LaTeX，也可以点上方的符号按钮。','idle')
   return
  }
  const tex=texInput(s),tree=parseFormula(tex)
  box.innerHTML=math(tex)
  check(!box.querySelector('svg text,svg image,svg use'),'此字形无法生成预览，请更换符号。')
  fitFormula(box,40)
  const mt=encodeMTEF(tree)
  verifyMTEF(tree,mt)
  $('copyMT').disabled=false
  showStatus(native?'结构已校验，可以复制为 MathType':'结构已校验。浏览器版可下载 RTF，直接复制请使用 Mac 应用。')
 }catch(e){showStatus(e.message,'bad')}
 finally{flagChanges()}
}
function setFormula(text,src,clean=true){
 showPage(true)
 if(latexBox.value&&latexBox.value!==text)discarded=latexBox.value
 latexBox.value=text;cleanTex=clean?text:'';origin=src;originalTex=clean?text:''
 refreshSingle();latexBox.focus()
}
function resetSingle(){
 if(texDirty()&&!confirm('当前公式还没有复制，继续新建吗？'))return
 setFormula('','')
}
$('newEq').onclick=resetSingle
$('returnSource').onclick=()=>setFormula(originalTex,origin)
$('undoClear').onclick=()=>{const t=discarded;setFormula(t,'已恢复',false)}
latexBox.oninput=refreshSingle
latexBox.addEventListener('scroll',()=>{latexBox.previousElementSibling.scrollTop=latexBox.scrollTop})
$('examples').onchange=e=>{
 const value=e.target.value;e.target.selectedIndex=0
 if(value&&(!texDirty()||confirm('用示例替换当前输入吗？')))setFormula(value,'示例',false)
}
function texFromMT(mt){
 const text=decodeMTEF(mt)
 parseFormula(text)
 const names={α:'alpha',β:'beta',γ:'gamma',δ:'delta',τ:'tau',σ:'sigma',π:'pi',λ:'lambda',θ:'theta',μ:'mu',ω:'omega','∞':'infty','≥':'geq','≤':'leq','ℓ':'ell','∈':'in','×':'times','→':'to','≠':'neq'}
 return text.replace(/−/g,'-').replace(/[αβγδτσπλθμω∞≥≤ℓ∈×→≠]/gu,(c,i,s)=>'\\'+names[c]+(/[a-zA-Z]/.test(s[i+1])?' ':'')).replaceAll('ℝ','\\mathbb{R}').replaceAll('‖','\\Vert ')
}
window.handleClipboard=async(kind,text='')=>{
 try{
   if(kind==='error'){note(text);showStatus(text,'bad');return}
   if(kind==='copied'){
    if(copyingTex!==null){cleanTex=copyingTex;historyAdd(copyingTex,copyingHow)}
    copyingTex=null;flagChanges();note(text);return
   }
   if(kind==='copy'){if(!$('solo').hidden)$('copyMT').click();return}
   if(kind==='tex'){if(!$('solo').hidden)$('copyTeX').click();return}
   if(kind==='new'){resetSingle();return}
   if(kind==='insert'&&$('solo').hidden){
     const dst=document.activeElement
     if(dst===$('input')||dst===$('search'))document.execCommand('insertText',false,dst===$('input')?cleanPastedTeX(text):text)
     return
   }
   if(kind==='insert'&&(document.activeElement===latexBox||document.activeElement===$('histSearch'))){
     insertText(document.activeElement,document.activeElement===latexBox?cleanPastedTeX(text):text);return
   }
   let value,desc,fromDoc=false
   if(kind==='latex'||kind==='insert'){value=cleanPastedTeX(text).trim();desc='LaTeX'}
   else{
    const mt=kind==='rtf'?decodeRTF(text):kind==='ole'?nativeStream(fromBase64(text)):kind==='wmf'?wmfStream(fromBase64(text)):fromBase64(text)
    value=texFromMT(mt);desc='MathType 已识别';fromDoc=true
   }
   if(texDirty()&&value!==latexBox.value&&!confirm('用粘贴的公式替换当前输入吗？'))return
   setFormula(value,desc)
   if(fromDoc)historyAdd(value,'paste')
 }catch(e){showStatus(e.message,'bad');note(e.message)}
}
$('pasteEq').onclick=async()=>{
 if(native)native.postMessage({action:'paste'})
 else{
  try{await handleClipboard('latex',await navigator.clipboard.readText())}
  catch{note('请在编辑框按 ⌘V 粘贴 LaTeX。读取 MathType 对象请用 Mac 应用。')}
 }
}
$('copyTeX').onclick=async()=>{
 copyingTex=latexBox.value;copyingHow='latex'
 if(native)native.postMessage({action:'latex',text:copyingTex})
 else{
  try{await navigator.clipboard.writeText(copyingTex);handleClipboard('copied','已复制 LaTeX')}
  catch{latexBox.select();note('请按 ⌘C 复制选中的 LaTeX。')}
 }
}
segmented($('target'),target=>{$('quality').value=target==='word'?'vector':'hd'})
$('copyMT').onclick=async()=>{
 try{
  copyingTex=latexBox.value
  await MathJax.startup.promise
  const payload=formulaPayload(copyingTex,$('quality').value)
  if(native){
    copyingHow=segValue($('target'))
    native.postMessage({action:'equation',target:copyingHow,...payload})
  }else{
    copyingHow='rtf'
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([payload.rtf],{type:'application/rtf'}))
    a.download='MathType.rtf';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    handleClipboard('copied','已生成含 MathType 对象的 RTF。')
  }
 }catch(e){showStatus(e.message,'bad');note(e.message)}
}
window.addEventListener('keydown',e=>{
 if(!$('solo').hidden&&(e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();$('copyMT').click()}
})
document.addEventListener('paste',e=>{
 const box=document.activeElement
 if(box===latexBox||box===$('input')){
   const raw=e.clipboardData?.getData('text/plain')||''
   const clean=cleanPastedTeX(raw)
   if(clean!==raw&&!e.clipboardData?.getData('text/rtf')?.includes('\\objdata')){
     e.preventDefault();insertText(box,clean);return
   }
 }
 if($('solo').hidden)return
 const rtf=e.clipboardData?.getData('text/rtf')
 if(rtf&&rtf.includes('\\objdata')){e.preventDefault();handleClipboard('rtf',rtf)}
})
if(!native){
 $('target').hidden=$('targetLabel').hidden=true
 $('copyMT').firstChild.textContent='下载 MathType RTF'
 $('pasteEq').childNodes[1].textContent='粘贴 LaTeX'
 window.onbeforeunload=e=>{if(documentDirty()||texDirty()){e.preventDefault();e.returnValue=''}}
}
