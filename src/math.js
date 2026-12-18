const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const M='http://schemas.openxmlformats.org/officeDocument/2006/math'
const R='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const symbols={alpha:'α',beta:'β',gamma:'γ',delta:'δ',epsilon:'ε',theta:'θ',lambda:'λ',mu:'μ',pi:'π',sigma:'σ',tau:'τ',phi:'φ',omega:'ω',Delta:'Δ',Sigma:'Σ',Omega:'Ω',ell:'ℓ',prime:'′',times:'×',cdot:'⋅',infty:'∞',le:'≤',ge:'≥',geq:'≥',leq:'≤',to:'→',in:'∈',neq:'≠',pm:'±',approx:'≈',cdots:'⋯',ldots:'…',dots:'…',vdots:'⋮',ddots:'⋱',',':' ','{':'{','}':'}'}
const sty={boldsymbol:'<m:sty m:val="bi"/>',mathcal:'<m:sty m:val="p"/>',mathbf:'<m:sty m:val="b"/>',mathrm:'<m:sty m:val="p"/>',mathbb:'<m:sty m:val="p"/>'}
const tag=(k,x)=>'<m:'+k+'>'+x+'</m:'+k+'>'
const relations=new Set(['=','<','>','≤','≥','≠','≈','≡','≜','∝','→','⇒','⇔','∈','∉','⊂','⊆'])
// LaTeX environments as [left fence, right fence]. cases is a left brace only.
const envs={matrix:['',''],pmatrix:['(',')'],bmatrix:['[',']'],Bmatrix:['{','}'],vmatrix:['|','|'],Vmatrix:['‖','‖'],cases:['{','']}
const integrals={int:'∫',iint:'∬',iiint:'∭',oint:'∮'}
const bigOps={sum:'∑',prod:'∏'}
function parseFormula(input){
 check(input.trim()&&input.length<8192&&!/[\x00-\x08\x0b-\x1f]/.test(input),'请填写有效的公式')
 const tokens=input.match(/\\[a-zA-Z]+|\\.|[^\s]/gu)||[]
 let i=0,depth=0
 const tok=()=>tokens[i++]
 const cellEnd=t=>t==='&'||t==='\\\\'||t==='\\end'
 const isRelation=t=>relations.has(t)||t?.startsWith('\\')&&relations.has(symbols[t.slice(1)])
 // Parse atoms with their scripts until stop(next token) holds; the stop token is not consumed.
 function items(stop){
   const a=[]
   while(i<tokens.length&&!stop(tokens[i])){
     const x=atom(stop)
     let [l,h]=scripts()
     a.push(l||h?{k:'s',x,l,h}:x)
   }
   return a
 }
 function seq(end){
   check(++depth<90,'嵌套太深')
   const a=items(t=>t===end)
   if(end)check(tok()===end,'缺少 '+end)
   depth--;check(a.length,'公式中有空白项')
   return {k:'row',a}
 }
 function scripts(){
   let l,h
   while(tokens[i]==='_'||tokens[i]==='^'||tokens[i]==="'"){
     const marker=tok()
     if(marker==='_'){check(!l,'重复下标');l=atom();continue}
     check(!h,'重复上标')
     if(marker==='^'){h=atom();continue}
     const primes=[{k:'r',t:'′'}]
     while(tokens[i]==="'"){i++;primes.push({k:'r',t:'′'})}
     h={k:'row',a:primes}
   }
   return [l,h]
 }
 function name(){
   check(tok()==='{','环境名需要写在 {} 中')
   let s=''
   while(i<tokens.length&&tokens[i]!=='}')s+=tok()
   check(tok()==='}','缺少 }')
   return s
 }
 // The body of a big operator: {group}, or everything up to the next relation.
 function operand(stop){
   if(tokens[i]==='{'){
     if(tokens[i+1]==='}'){i+=2;return null}
     return atom(stop)
   }
   const a=items(t=>stop(t)||isRelation(t))
   return a.length?{k:'row',a}:null
 }
 function matrix(env){
   check(++depth<90,'嵌套太深')
   const rows=[[]]
   for(;;){
     check(i<tokens.length,'缺少 \\end{'+env+'}')
     const a=items(cellEnd)
     rows.at(-1).push(a.length?{k:'row',a}:null)
     const t=tok()
     if(t==='&')continue
     if(t==='\\\\'){rows.push([]);continue}
     check(name()===env,'\\begin{'+env+'} 与 \\end 不匹配')
     break
   }
   if(rows.length>1&&rows.at(-1).every(c=>!c))rows.pop()
   const cols=Math.max(...rows.map(r=>r.length))
   for(const r of rows)while(r.length<cols)r.push(null)
   check(rows.length<=60&&cols<=60&&rows.length*cols<=900,'矩阵过大')
   check(rows.some(r=>r.some(Boolean)),'矩阵为空')
   depth--
   return {k:'mat',rows}
 }
 function atom(stop=()=>false){
   const t=tok()
   check(t&&!['}','_','^','\\right','\\','&','\\\\','\\end'].includes(t),'请检查括号或上下标')
   if(t==='{')return seq('}')
   if(!t.startsWith('\\'))return {k:'r',t:t==='-'?'−':t}
   const k=t.slice(1)
   if(Object.hasOwn(symbols,k))return {k:'r',t:symbols[k]}
   if(k==='boldsymbol'||k==='bm'){
     // Keep a separate bold-italic style throughout MathML, OMML and MTEF.
     const group=tokens[i]==='{'
     if(group)i++
     let s=''
     do{
       const next=tok()
       const ch=next?.startsWith('\\')?symbols[next.slice(1)]:next
       check(ch&&/^[A-Za-z\p{Script=Greek}]$/u.test(ch),'粗斜体仅支持英文字母和希腊字母，例如 \\bm{V}、\\boldsymbol{\\alpha}')
       s+=ch
     }while(group&&i<tokens.length&&tokens[i]!=='}')
     if(group)check(tok()==='}','缺少 }')
     return {k:'r',t:s,style:'boldsymbol'}
   }
   if(Object.hasOwn(sty,k)){
     check(tok()==='{','样式后需要 {文字}')
     let s=''
     while(i<tokens.length&&tokens[i]!=='}')s+=tok()
     check(tok()==='}'&&/^[\p{L}\p{N}]+$/u.test(s),'样式内只支持字母和数字')
     return {k:'r',t:s,style:k}
   }
   if(k==='left'){
     const a=tok(),x=seq('\\right'),b=tok()
     check(['(','[','\\{','|','‖','⟨','.'].includes(a)&&[')',']','\\}','|','‖','⟩','.'].includes(b)&&!(a==='.'&&b==='.'),'请检查定界符')
     return {k:'d',x,a:a==='.'?'':a.at(-1),b:b==='.'?'':b.at(-1)}
   }
   if(k==='begin'){
     const env=name()
     check(Object.hasOwn(envs,env),'不支持环境 '+env+'，可用 matrix、pmatrix、bmatrix、Bmatrix、vmatrix、Vmatrix、cases')
     const mat=matrix(env),[a,b]=envs[env]
     return a||b?{k:'d',a,b,x:{k:'row',a:[mat]}}:mat
   }
   if(k==='frac')return {k,x:atom(),y:atom()}
   if(['hat','tilde','sqrt'].includes(k))return {k,x:atom()}
   if(Object.hasOwn(bigOps,k)){
     const [l,h]=scripts()
     return {k,l,h,x:operand(stop)}
   }
   if(Object.hasOwn(integrals,k)){
     const [l,h]=scripts()
     return {k:'int',op:k,l,h,x:operand(stop)}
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
// A matrix alone inside a left brace is a cases block, aligned left.
const casesBlock=n=>n.k==='d'&&n.a==='{'&&!n.b&&n.x.a.length===1&&n.x.a[0].k==='mat'
function word(n,align='center'){
 if(!n)return ''
 const {k,x,l,h,t,style}=n
 const arg=(name,node)=>tag(name,word(node))
 const val=(name,value)=>'<m:'+name+' m:val="'+esc(value)+'"/>'
 if(k==='row')return n.a.map(word).join('')
 if(k==='r')return tag('r',(style?tag('rPr',sty[style]):'')+'<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr>'+tag('t',esc(style&&style!=='mathrm'&&style!=='boldsymbol'?glyphs(style,t):t)))
 if(k==='s')return tag(l&&h?'sSubSup':l?'sSub':'sSup',arg('e',x)+(l?arg('sub',l):'')+(h?arg('sup',h):''))
 if(k==='d')return tag('d',tag('dPr',val('begChr',n.a)+val('endChr',n.b))+tag('e',casesBlock(n)?word(x.a[0],'left'):word(x)))
 if(k==='mat'){
   const pr=tag('mPr',tag('mcs',tag('mc',tag('mcPr',val('count',n.rows[0].length)+val('mcJc',align)))))
   return tag('m',pr+n.rows.map(r=>tag('mr',r.map(c=>tag('e',word(c))).join(''))).join(''))
 }
 if(k==='int')return tag('nary',tag('naryPr',val('chr',integrals[n.op])+val('limLoc','subSup')+val('subHide',l?'0':'1')+val('supHide',h?'0':'1'))+arg('sub',l)+arg('sup',h)+arg('e',x))
 if(k==='frac')return tag('f',arg('num',x)+arg('den',n.y))
 if(k==='sqrt')return tag('rad',tag('radPr',val('degHide','1'))+tag('deg','')+arg('e',x))
 if(k in bigOps)return tag('nary',tag('naryPr',val('chr',bigOps[k])+val('limLoc','undOvr')+val('subHide',l?'0':'1')+val('supHide',h?'0':'1'))+arg('sub',l)+arg('sup',h)+arg('e',x))
 return tag('acc',tag('accPr',val('chr',k==='hat'?'̂':'̃'))+arg('e',x))
}
function table(m,align){
 return '<mtable columnalign="'+align+'"'+(align==='left'?' columnspacing="1em"':'')+'>'+m.rows.map(r=>'<mtr>'+r.map(c=>'<mtd>'+preview(c)+'</mtd>').join('')+'</mtr>').join('')+'</mtable>'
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
   if(style==='boldsymbol'){
     const letters=Array.from(t,c=>'<mi mathvariant="bold-italic">'+esc(c)+'</mi>').join('')
     return t.length===1?letters:el('mrow',letters)
   }
   // Only explicit delimiters (k='d') should grow to their contents.
   if('()[]{}|‖⟨⟩'.includes(t))return '<mo stretchy="false">'+esc(t)+'</mo>'
   if(style==='mathrm')return '<mi mathvariant="normal">'+esc(t)+'</mi>'
   if(style){
     const v=glyphs(style,t)
     return el('mi',esc(v))
   }
   return t===' '?'<mspace width="0.17em"></mspace>':el(/\p{L}/u.test(t)?'mi':/\d/.test(t)?'mn':'mo',esc(t))
 }
 if(k==='s')return el(l&&h?'msubsup':l?'msub':'msup',preview(x)+preview(l)+preview(h))
 if(k in bigOps||k==='int'){
   let op='<mo>'+(k==='int'?integrals[n.op]:bigOps[k])+'</mo>'
   if(l||h)op=k==='int'?el(l&&h?'msubsup':l?'msub':'msup',op+preview(l)+preview(h)):el(l&&h?'munderover':l?'munder':'mover',op+preview(l)+preview(h))
   return el('mrow',op+preview(x))
 }
 if(k==='mat')return table(n,'center')
 if(k==='d'){
   const inner=casesBlock(n)?table(x.a[0],'left'):preview(x)
   return el('mrow',(n.a?el('mo',esc(n.a)):'')+inner+(n.b?el('mo',esc(n.b)):''))
 }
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
 // Word matrices (m) hold rows of cells; equation arrays (eqArr) hold rows split by &.
 function table(x,env){
   const rows=x.localName==='m'
     ?(check(Array.from(x.children).every(c=>c.namespaceURI===M&&['mPr','mr'].includes(c.localName))),attrs(x,'mr').map(r=>attrs(r,'e').map(body).join('&')))
     :(check(Array.from(x.children).every(c=>c.namespaceURI===M&&['eqArrPr','e'].includes(c.localName))),attrs(x,'e').map(body))
   return '\\begin{'+env+'}'+rows.join('\\\\')+'\\end{'+env+'}'
 }
 check(e.namespaceURI===M)
 switch(e.localName){
  case 'oMath':return body(e)
  case 'r':{
    check(Array.from(e.children).every(c=>c.localName==='rPr'||c.namespaceURI===M&&c.localName==='t'))
    const s=val('rPr','scr'),sty=val('rPr','sty')
    const style=s==='script'?'mathcal':s==='double-struck'?'mathbb':sty==='bi'?'boldsymbol':sty==='b'?'mathbf':sty==='p'||child('nor',child('rPr')||null)?'mathrm':''
    let text=attrs(e,'t').map(t=>t.textContent).join('')
    return Array.from(text,c=>{
     if(/\s/u.test(c))return '\\,'
     check(!'\\^_'.includes(c))
     const [form,letter]=glyphMap.get(c)||[style,c]
     if(form==='boldsymbol'&&/^[A-Za-z\p{Script=Greek}]$/u.test(letter))return '\\boldsymbol{'+letter+'}'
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
  case 'd':{
   allowed('dPr','e');check(attrs(e,'e').length===1)
   const beg=val('dPr','begChr')??'(',end=val('dPr','endChr')??')'
   const inner=Array.from(child('e').children).filter(c=>!(c.namespaceURI===M&&c.localName==='argPr'))
   const env={'()':'pmatrix','[]':'bmatrix','{}':'Bmatrix','||':'vmatrix','‖‖':'Vmatrix','{':'cases'}[beg+end]
   if(env&&inner.length===1&&['m','eqArr'].includes(inner[0].localName))return table(inner[0],env)
   return '\\left'+(beg?delim(beg):'.')+body(child('e'))+'\\right'+(end?delim(end):'.')
  }
  case 'm':case 'eqArr':return table(e,'matrix')
  case 'nary':{
   allowed('naryPr','e','sup','sub')
   const op={'∑':'sum','∏':'prod','∫':'int','∬':'iint','∭':'iiint','∮':'oint'}[val('naryPr','chr')??'∫']
   check(op)
   return '\\'+op+scripts()+arg('e')
  }
  case 'f':
   allowed('fPr','num','den');check([undefined,'bar'].includes(val('fPr','type')))
   return '\\frac'+arg('num')+arg('den')
  case 'func':
   allowed('funcPr','fName','e');return body(child('fName'))+body(child('e'))
  default:throw Error('其他 Word 公式')
 }
}
