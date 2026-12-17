// Formula history. The Mac app keeps it in Application Support; the browser
// page falls back to localStorage. Newest first, one entry per formula.
const History={items:[],max:200}
const howText={wps:'复制到 WPS',word:'复制到 Word',latex:'复制 LaTeX',paste:'从文档粘贴',rtf:'下载 RTF'}
function historySet(list){
 History.items=(Array.isArray(list)?list:[]).filter(x=>x&&typeof x.tex==='string'&&x.tex.trim()).slice(0,History.max)
 drawHistory()
}
window.loadHistory=json=>{try{historySet(JSON.parse(json||'[]'))}catch{historySet([])}}
function historySave(){
 const data=JSON.stringify(History.items)
 if(native)native.postMessage({action:'history',data})
 else try{localStorage.setItem('equa.history',data)}catch{}
}
function historyAdd(tex,how){
 tex=tex.trim()
 if(!tex)return
 History.items=[{tex,how,time:Date.now()},...History.items.filter(x=>x.tex!==tex)].slice(0,History.max)
 historySave();drawHistory()
}
function dayGroup(t){
 const day=d=>new Date(d.getFullYear(),d.getMonth(),d.getDate()).getTime()
 const diff=Math.round((day(new Date())-day(new Date(t)))/864e5)
 return diff<1?'今天':diff<2?'昨天':'更早'
}
function timeText(t,group){
 const d=new Date(t)
 return group==='更早'?(d.getMonth()+1)+'月'+d.getDate()+'日':String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')
}
function drawHistory(){
 const q=$('histSearch').value.trim().toLowerCase()
 const n=History.items.length
 $('histCount').textContent=n?n+' 条':''
 $('histClear').disabled=!n
 const shown=History.items.map((x,i)=>[x,i]).filter(([x])=>!q||x.tex.toLowerCase().includes(q))
 if(!shown.length){
  $('histList').innerHTML='<p class="empty-list">'+(q?'没有匹配的公式。':'复制或粘贴过的公式会记录在这里，点一下就能重新载入。')+'</p>'
  return
 }
 let html='',last=''
 for(const [x,i] of shown){
  const g=dayGroup(x.time)
  if(g!==last){html+='<div class="group">'+g+'</div>';last=g}
  let eq
  try{eq=math(texInput(x.tex))}catch{eq='<span class="muted">'+esc(x.tex.slice(0,80))+'</span>'}
  html+='<div class="item"><button data-h="'+i+'" title="'+esc(x.tex)+'"><span class="eq">'+eq+'</span><span class="meta">'+timeText(x.time,g)+(howText[x.how]?' · '+howText[x.how]:'')+'</span></button>'+
   '<button class="del" data-d="'+i+'" aria-label="从历史中删除" title="删除"><svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M2 2l6 6M8 2l-6 6"/></svg></button></div>'
 }
 $('histList').innerHTML=html
 markHistory()
}
function markHistory(){
 const t=latexBox.value.trim()
 for(const b of $('histList').querySelectorAll('button[data-h]'))b.parentElement.classList.toggle('on',History.items[+b.dataset.h]?.tex===t)
}
$('histSearch').oninput=drawHistory
$('histList').onclick=e=>{
 const del=e.target.closest('button[data-d]')
 if(del){History.items.splice(+del.dataset.d,1);historySave();drawHistory();return}
 const b=e.target.closest('button[data-h]')
 if(!b)return
 const x=History.items[+b.dataset.h]
 if(!x)return
 if(texDirty()&&latexBox.value.trim()!==x.tex&&!confirm('用历史公式替换当前输入吗？'))return
 setFormula(x.tex,'历史记录')
}
$('histClear').onclick=()=>{
 if(!History.items.length||!confirm('清除全部 '+History.items.length+' 条历史公式？此操作无法撤销。'))return
 History.items=[];historySave();drawHistory()
}
if(!native){try{historySet(JSON.parse(localStorage.getItem('equa.history')||'[]'))}catch{historySet([])}}

// Start up.
showPage(true);refreshSingle();drawHistory()
MathJax.startup.promise.then(()=>{svgCache.clear();refreshSingle();drawHistory()})
