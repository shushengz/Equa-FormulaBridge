const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const M='http://schemas.openxmlformats.org/officeDocument/2006/math'
const R='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const symbols={alpha:'α',beta:'β',gamma:'γ',delta:'δ',epsilon:'ε',theta:'θ',lambda:'λ',mu:'μ',pi:'π',sigma:'σ',tau:'τ',phi:'φ',omega:'ω',Delta:'Δ',Sigma:'Σ',Omega:'Ω',ell:'ℓ',times:'×',cdot:'⋅',infty:'∞',le:'≤',ge:'≥',geq:'≥',leq:'≤',to:'→',in:'∈',neq:'≠',pm:'±',approx:'≈',',':' ','{':'{','}':'}'}
const sty={mathcal:'<m:sty m:val="p"/>',mathbf:'<m:sty m:val="b"/>',mathrm:'<m:sty m:val="p"/>',mathbb:'<m:sty m:val="p"/>'}
const tag=(k,x)=>'<m:'+k+'>'+x+'</m:'+k+'>'
function parseFormula(input){
 check(input.trim()&&input.length<8192&&!/[\x00-\x08\x0b-\x1f]/.test(input),'请填写有效的公式')
 const tokens=input.match(/\\[a-zA-Z]+|\\.|[^\s]/gu)||[]
 let i=0,depth=0
 const tok=()=>tokens[i++]
 function seq(end){
   check(++depth<90,'嵌套太深')
   let a=[]
   while(i<tokens.length&&tokens[i]!==end){
     const x=atom()
     let [l,h]=scripts()
     a.push(l||h?{k:'s',x,l,h}:x)
   }
   if(end)check(tok()===end,'缺少 '+end)
   depth--;check(a.length,'公式中有空白项')
   return {k:'row',a}
 }
 function scripts(){
   let l,h
   while(tokens[i]==='_'||tokens[i]==='^'){
     if(tok()==='_'){check(!l,'重复下标');l=atom()}
     else{check(!h,'重复上标');h=atom()}
   }
   return [l,h]
 }
 function atom(){
   const t=tok()
   check(t&&!['}','_','^','\\right','\\'].includes(t),'请检查括号或上下标')
   if(t==='{')return seq('}')
   if(!t.startsWith('\\'))return {k:'r',t:t==='-'?'−':t}
   const k=t.slice(1)
   if(Object.hasOwn(symbols,k))return {k:'r',t:symbols[k]}
   if(Object.hasOwn(sty,k)){
     check(tok()==='{','样式后需要 {文字}')
     let s=''
     while(i<tokens.length&&tokens[i]!=='}')s+=tok()
     check(tok()==='}'&&/^[\p{L}\p{N}]+$/u.test(s),'样式内只支持字母和数字')
     return {k:'r',t:s,style:k}
   }
   if(k==='left'){
     const a=tok(),x=seq('\\right'),b=tok()
     check(['(','[','\\{','|','‖','⟨'].includes(a)&&[')',']','\\}','|','‖','⟩'].includes(b),'请检查定界符')
     return {k:'d',x,a:a.at(-1),b:b.at(-1)}
   }
   if(k==='frac')return {k,x:atom(),y:atom()}
   if(['hat','tilde','sqrt'].includes(k))return {k,x:atom()}
   if(k==='sum'){
     let [l,h]=scripts()
     return {k,l,h,x:atom()}
   }
   if(['ln','exp','sin','cos','log','max','min'].includes(k))return {k:'r',t:k,style:'mathrm'}
   throw Error('不支持命令 '+t+'，可尝试直接输入符号')
 }
 return seq()
}
function glyphs(style,t){
     return Array.from(t,c=>{
       if(!/[a-zA-Z]/.test(c))return c
       let offset=c<='Z'?c.charCodeAt(0)-65:c.charCodeAt(0)-71
       return ({mathcal:{B:'ℬ',E:'ℰ',F:'ℱ',H:'ℋ',I:'ℐ',L:'ℒ',M:'ℳ',R:'ℛ',e:'ℯ',g:'ℊ',o:'ℴ'},mathbb:{C:'ℂ',H:'ℍ',N:'ℕ',P:'ℙ',Q:'ℚ',R:'ℝ',Z:'ℤ'}}[style]?.[c]||String.fromCodePoint(({mathcal:0x1d49c,mathbf:0x1d400,mathbb:0x1d538})[style]+offset))
     }).join('')
}
function word(n){
 if(!n)return ''
 const {k,x,l,h,t,style}=n
 const arg=(name,node)=>tag(name,word(node))
 const val=(name,value)=>'<m:'+name+' m:val="'+esc(value)+'"/>'
 if(k==='row')return n.a.map(word).join('')
 if(k==='r')return tag('r',(style?tag('rPr',sty[style]):'')+'<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr>'+tag('t',esc(style&&style!=='mathrm'?glyphs(style,t):t)))
 if(k==='s')return tag(l&&h?'sSubSup':l?'sSub':'sSup',arg('e',x)+(l?arg('sub',l):'')+(h?arg('sup',h):''))
 if(k==='d')return tag('d',tag('dPr',val('begChr',n.a)+val('endChr',n.b))+arg('e',x))
 if(k==='frac')return tag('f',arg('num',x)+arg('den',n.y))
 if(k==='sqrt')return tag('rad',tag('radPr',val('degHide','1'))+tag('deg','')+arg('e',x))
 if(k==='sum')return tag('nary',tag('naryPr',val('chr','∑')+val('limLoc','undOvr')+val('subHide',l?'0':'1')+val('supHide',h?'0':'1'))+arg('sub',l)+arg('sup',h)+arg('e',x))
 return tag('acc',tag('accPr',val('chr',k==='hat'?'̂':'̃'))+arg('e',x))
}
function preview(n){
 if(!n)return ''
 const {k,x,l,h,t,style}=n
 const el=(name,s)=>'<'+name+'>'+s+'</'+name+'>'
 if(k==='row')return el('mrow',n.a.map(preview).join(''))
 if(k==='r'){
   // Unicode SCRIPT CAPITAL L selects MathJax's mathscr face. Keep the
   // Latin letter and select the TeX calligraphic face for mathcal instead.
   if(style==='mathcal'&&/^[A-Z]+$/.test(t)){
     const letters=Array.from(t,c=>'<mi mathvariant="-tex-calligraphic">'+c+'</mi>').join('')
     return t.length===1?letters:el('mrow',letters)
   }
   if(style==='mathrm')return '<mi mathvariant="normal">'+esc(t)+'</mi>'
   if(style){
     const v=glyphs(style,t)
     return el('mi',esc(v))
   }
   return t===' '?'<mspace width="0.17em"></mspace>':el(/\p{L}/u.test(t)?'mi':/\d/.test(t)?'mn':'mo',esc(t))
 }
 if(k==='s')return el(l&&h?'msubsup':l?'msub':'msup',preview(x)+preview(l)+preview(h))
 if(k==='sum'){
   let op='<mo>∑</mo>'
   if(l||h)op=el(l&&h?'munderover':l?'munder':'mover',op+preview(l)+preview(h))
   return el('mrow',op+preview(x))
 }
 if(k==='d')return el('mrow',el('mo',esc(n.a))+preview(x)+el('mo',esc(n.b)))
 if(k==='frac')return el('mfrac',preview(x)+preview(n.y))
 if(k==='sqrt')return el('msqrt',preview(x))
 return el('mover',preview(x)+el('mo',k==='hat'?'^':'~'))
}
// Word can split and merge runs and add formatting properties when saving.
// Accept known structures only. Unknown operations remain in the document.
const abc='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const glyphMap=new Map(['mathcal','mathbb','mathbf'].flatMap(style=>Array.from(glyphs(style,abc),(c,i)=>[c,[style,abc[i]]])))
function unpack(e){
 const attrs=(x,k)=>Array.from(x?.children||[]).filter(c=>c.namespaceURI===M&&c.localName===k)
 const child=(k,parent=e)=>attrs(parent,k)[0]
 const val=(p,k)=>child(k,child(p)||null)?.getAttributeNS(M,'val')
 const body=x=>Array.from(x.children).filter(c=>!(c.namespaceURI===M&&c.localName==='argPr')).map(unpack).join('')
 const arg=k=>'{'+body(child(k))+'}'
 const scripts=()=>['sub','sup'].map((k,i)=>child(k)?.textContent.trim()?('_^'[i]+arg(k)):'').join('')
 const delim=c=>'{}'.includes(c)?'\\'+c:c
 const allowed=(...keys)=>check(Array.from(e.children).every(c=>c.namespaceURI===M&&keys.includes(c.localName)))
 check(e.namespaceURI===M)
 switch(e.localName){
  case 'oMath':return body(e)
  case 'r':{
    check(Array.from(e.children).every(c=>c.localName==='rPr'||c.namespaceURI===M&&c.localName==='t'))
    const s=val('rPr','scr'),sty=val('rPr','sty')
    const style=s==='script'?'mathcal':s==='double-struck'?'mathbb':sty==='b'?'mathbf':sty==='p'||child('nor',child('rPr')||null)?'mathrm':''
    let text=attrs(e,'t').map(t=>t.textContent).join('')
    return Array.from(text,c=>{
     if(/\s/u.test(c))return '\\,'
     check(!'\\^_'.includes(c))
     const [form,letter]=glyphMap.get(c)||[style,c]
     return form&&/[A-Za-z]/.test(letter)?'\\'+form+'{'+letter+'}':delim(c)
    }).join('').replace(/(?:\\mathrm\{[A-Za-z]\}){2,}/g,x=>'\\mathrm{'+x.replace(/\\mathrm\{(.)\}/g,'$1')+'}')
  }
  case 'sSub':case 'sSup':case 'sSubSup':{
   allowed('e','sub','sup',e.localName+'Pr')
   const base=body(child('e'))
   return (parseFormula(base).a.length===1?base:arg('e'))+scripts()
  }
  case 'acc':{
   allowed('accPr','e')
   const c=val('accPr','chr')
   check(['̂','^','̃','~'].includes(c))
   return (['̂','^'].includes(c)?'\\hat':'\\tilde')+arg('e')
  }
  case 'rad':
   allowed('radPr','deg','e');check(!child('deg')?.textContent.trim());return '\\sqrt'+arg('e')
  case 'd':
   allowed('dPr','e');check(attrs(e,'e').length===1)
   return '\\left'+delim(val('dPr','begChr')??'(')+body(child('e'))+'\\right'+delim(val('dPr','endChr')??')')
  case 'nary':
   allowed('naryPr','e','sup','sub');check(val('naryPr','chr')==='∑')
   return '\\sum'+scripts()+arg('e')
  case 'f':
   allowed('fPr','num','den');check([undefined,'bar'].includes(val('fPr','type')))
   return '\\frac'+arg('num')+arg('den')
  case 'func':
   allowed('funcPr','fName','e');return body(child('fName'))+body(child('e'))
  default:throw Error('其他 Word 公式')
 }
}
