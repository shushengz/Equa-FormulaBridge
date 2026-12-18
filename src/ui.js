// Shared helpers and the whole-document view.
const $=id=>document.getElementById(id)
const native=window.webkit?.messageHandlers?.bridge
let model,index=0,filename='',timer,busy=false,lastSave=''
const current=()=>model.items[index]
const snapshot=()=>JSON.stringify(model?.items.map(i=>i.value))
const changed=x=>x.src!==x.value
function note(t){
 clearTimeout(timer);$('notice').hidden=!t;$('notice').textContent=t
 timer=setTimeout(()=>$('notice').hidden=true,5000)
}
// Render LaTeX to an SVG string with MathJax. Throws on invalid input.
const svgCache=new Map()
function math(tex){
 if(svgCache.has(tex))return svgCache.get(tex)
 check(typeof MathJax.mathml2svg==='function','正在加载预览…')
 const svg=MathJax.mathml2svg('<math display="block">'+preview(parseFormula(tex))+'</math>').querySelector('svg')
 check(svg&&!svg.querySelector('[data-mml-node="merror"]'),'无法渲染，请检查输入。')
 svg.removeAttribute('style');svg.setAttribute('aria-hidden','true')
 const html=svg.outerHTML
 if(svgCache.size>=400)svgCache.delete(svgCache.keys().next().value)
 svgCache.set(tex,html)
 return html
}
// Scale a rendered formula down until it fits its box.
function fitFormula(box,max){
 const svg=box.querySelector('svg')
 if(!svg||!box.clientWidth)return
 box.style.fontSize=max+'px'
 const r=svg.getBoundingClientRect(),cs=getComputedStyle(box)
 const aw=box.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight)
 const ah=box.clientHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom)
 const k=Math.min(1,aw/r.width,ah/r.height)
 box.style.fontSize=Math.max(12,Math.floor(max*k))+'px'
}
function segmented(el,onChange){
 el.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b||b.classList.contains('on'))return
  for(const x of el.children){x.classList.toggle('on',x===b);x.setAttribute('aria-checked',x===b)}
  onChange?.(b.dataset.v)
 })
}
const segValue=el=>el.querySelector('.on')?.dataset.v
function exportMode(){
 const mt=segValue($('outFmt'))==='mt',only=$('onlyChanged').checked
 return mt?(only?'mtedit':'mt'):(only?'edit':'all')
}
function showPage(single){
 $('solo').hidden=!single;$('workspace').hidden=single
 $('singleBar').hidden=!single;$('docBar').hidden=single
 $('tabSingle').classList.toggle('on',single);$('tabDoc').classList.toggle('on',!single)
 const has=!!model
 $('docEmpty').hidden=has;$('docMain').hidden=$('foot').hidden=$('docSide').hidden=!has
 $('name').textContent=has?filename:''
 if(single){$('latex').focus();fitFormula($('live'),40)}
 else if(has)fitFormula($('preview'),34)
}
$('tabSingle').onclick=()=>showPage(true)
$('tabDoc').onclick=()=>showPage(false)
function toggleSide(){document.body.classList.toggle('noside');window.dispatchEvent(new Event('resize'))}
$('sideToggle').onclick=toggleSide
function update(){
 const {items,skipped}=model,mode=exportMode(),edits=items.filter(changed).length
 $('docQuality').hidden=!mode.startsWith('mt')
 const failed=items.filter(x=>x.reason).length+skipped
 const total=items.filter(x=>!x.reason&&(changed(x)||mode==='mt'&&!x.isMT||x.isMT&&mode==='all')).length
 const err=items.findIndex(x=>x.invalid)
 let text=err>=0?'请检查第 '+(err+1)+' 处的输入':'已修改 '+edits+' 处 · 将导出 '+total+' 处'+(failed?' · '+failed+' 处未识别，保留原样':'')
 if(err<0&&!total)text='没有需要转换的公式，请先修改'+(failed?' · 跳过 '+failed+' 处':'')
 const color=err>=0?'bad':total?'ok':'muted-dot'
 $('status').innerHTML='<i class="dot" style="background:var(--'+color+')"></i>'+esc(text)
 $('status').title=text
 $('count').textContent='共 '+items.length+' 处'+(edits?' · 已改 '+edits:'')
 $('save').disabled=busy||err>=0||!total
 flagChanges()
}
function drawList(){
 const q=$('search').value.toLowerCase().trim()
 let html=''
 model.items.forEach((it,i)=>{
   if(q&&![it.src,it.value,...it.ctx,String(i+1)].join(' ').toLowerCase().includes(q))return
   let eq
   if(it.reason)eq='<span class="muted" style="font-size:12px">未识别 · 将保留原对象</span>'
   else if(it.invalid)eq='<span style="color:var(--bad);font-size:12px">请检查输入</span>'
   else{try{eq=math(texInput(it.value))}catch{eq='<span class="muted">'+esc(it.value)+'</span>'}}
   const dot=it.reason?'<i class="dot unknown" title="未识别"></i>':changed(it)?'<i class="dot changed" title="已修改"></i>':'<i></i>'
   const ctx=it.ctx.join('').trim()?'…'+it.ctx[0].trim().slice(-16)+' ◇ '+it.ctx[1].trim().slice(0,30):'独立公式'
   html+='<div class="item'+(i===index?' on':'')+'"><button data-i="'+i+'"><span class="num">'+String(i+1).padStart(2,'0')+'</span><span class="eq">'+eq+'</span>'+dot+'<span class="meta">'+esc(ctx)+'</span></button></div>'
 })
 $('list').innerHTML=html||'<p class="empty-list">没有匹配的公式</p>'
}
function selectItem(i){
 index=i
 const it=current()
 $('title').textContent='第 '+(index+1)+' 处'
 $('type').textContent=it.isMT?'MathType':'Word 公式'
 let mark='原式'
 if(!it.reason&&it.src){try{mark=math(it.src)}catch{}}
 $('ctx').hidden=!it.ctx.join('').trim()
 $('ctx').innerHTML=esc(it.ctx[0])+' <mark>'+mark+'</mark> '+esc(it.ctx[1])
 $('input').value=it.value
 $('input').disabled=!!it.reason;$('tools').hidden=$('docGroups').hidden=!!it.reason
 $('prev').disabled=!i;$('next').disabled=i===model.items.length-1
 refresh()
 $('list').querySelector('.on')?.scrollIntoView({block:'nearest'})
}
function refresh(){
 const it=current()
 it.value=$('input').value
 paintCode($('input'))
 $('reset').disabled=!changed(it);$('changedTag').hidden=!changed(it)
 try{
   check(!it.reason,it.reason)
   $('preview').innerHTML=math(texInput(it.value))
   fitFormula($('preview'),34)
   delete it.invalid
 }catch(err){
   $('preview').innerHTML='<span class="warn">'+esc(err.message)+'</span>'
   if(!it.reason)it.invalid=true
 }
 drawList();update()
}
window.addEventListener('resize',()=>{fitFormula($('live'),40);if(model)fitFormula($('preview'),34)})
async function openFile(file){
 if(!file||busy)return
 if(!/\.docx$/i.test(file.name))return note('请选择 .docx 文件')
 if(model&&lastSave!==snapshot()&&!confirm('还有修改未导出，放弃修改并打开另一份文档？'))return
 busy=true
 try{
   const m=await readDoc(await file.arrayBuffer())
   check(m.items.length,'正文中没有找到可处理的公式。')
   model=m;lastSave=snapshot()
   filename=file.name;$('search').value=''
   $('onlyChanged').checked=false
   showPage(false)
   selectItem(0);note('')
 }catch(e){note('打开失败。'+e.message)}
 finally{busy=false;if(model)update()}
}
$('input').oninput=refresh
$('input').addEventListener('scroll',e=>{e.target.previousElementSibling.scrollTop=e.target.scrollTop})
$('search').oninput=drawList
segmented($('outFmt'),()=>update())
$('onlyChanged').onchange=update
$('reset').onclick=()=>{$('input').value=current().src;refresh()}
$('list').onclick=e=>{const b=e.target.closest('button[data-i]');if(b)selectItem(+b.dataset.i)}
$('prev').onclick=()=>selectItem(index-1)
$('next').onclick=()=>selectItem(index+1)
$('open').onclick=$('openEmpty').onclick=()=>$('file').click()
$('file').onchange=e=>{openFile(e.target.files[0]);e.target.value=''}
window.ondragover=e=>{e.preventDefault();document.body.classList.add('drag')}
window.ondragleave=e=>{if(!e.relatedTarget)document.body.classList.remove('drag')}
window.ondrop=e=>{e.preventDefault();document.body.classList.remove('drag');openFile(e.dataTransfer.files[0])}
let pending=''
window.saved=(ok,msg)=>{
 if(ok)lastSave=pending
 busy=false;update();note(msg)
}
$('save').onclick=async()=>{
 if(busy)return
 busy=true;pending=snapshot();update()
 try{
  const mode=exportMode(),mt=mode.startsWith('mt')
  const frozen={...model,items:model.items.map(x=>({...x}))}
  const out=mt?await exportMathType(frozen,mode==='mtedit',$('docQuality').value):await exportDoc(frozen,mode==='edit')
  const name=filename.replace(/\.docx$/i,mt?'-MathType.docx':'-Word公式.docx')
  if(native){
    native.postMessage({action:'save',name,data:asBase64(out)})
  }else{
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([out],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}))
    a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    saved(true,'已生成副本，请查看浏览器下载记录。')
  }
 }catch(err){saved(false,'无法导出。'+err.message)}
}
// Menu commands from the Mac app.
window.menuOpen=()=>$('file').click()
window.menuSave=()=>{if(!$('workspace').hidden&&model)$('save').click()}
window.toggleSide=toggleSide
window.addEventListener('keydown',e=>{
 // In the Mac app these keys belong to the menu bar.
 if(!e.metaKey||native)return
 if(e.key==='o'){e.preventDefault();$('file').click()}
 if(e.key==='s'&&model&&!$('workspace').hidden){e.preventDefault();$('save').click()}
 if(e.key==='0'){e.preventDefault();toggleSide()}
})
