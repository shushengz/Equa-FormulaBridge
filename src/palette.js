// Symbol palette shared by both views, and LaTeX syntax colouring.
Object.assign(symbols,{eta:'η',kappa:'κ',nu:'ν',xi:'ξ',zeta:'ζ',rho:'ρ',chi:'χ',psi:'ψ',upsilon:'υ',varepsilon:'ε',varphi:'φ',Gamma:'Γ',Lambda:'Λ',Theta:'Θ',Phi:'Φ',Psi:'Ψ',Xi:'Ξ',Pi:'Π',partial:'∂',nabla:'∇',propto:'∝',div:'÷',notin:'∉',forall:'∀',exists:'∃',subset:'⊂',subseteq:'⊆',cup:'∪',cap:'∩',emptyset:'∅',equiv:'≡',rightarrow:'→',leftarrow:'←',Rightarrow:'⇒',leftrightarrow:'↔',ast:'∗',ne:'≠'})
// [label, LaTeX inserted, name, wrap(selection) or null, plain-text label]
const wrapWith=(a,b)=>s=>a+s+b
const PALETTE=[
 ['结构',[
  ['<i>a</i>⁄<i>b</i>','\\frac{a}{b}','分式',s=>'\\frac{'+s+'}{b}'],
  ['√<i>x</i>','\\sqrt{x}','根号',wrapWith('\\sqrt{','}')],
  ['<i>x</i>²','^{2}','上标',s=>s+'^{2}'],
  ['<i>x</i>ᵢ','_{i}','下标',s=>s+'_{i}'],
  ['∑','\\sum_{i=1}^{n}{x_i}','求和',wrapWith('\\sum_{i=1}^{n}{','}')],
  ['∏','\\prod_{i=1}^{n}{x_i}','连乘',wrapWith('\\prod_{i=1}^{n}{','}')],
  ['∫','\\int_{a}^{b}{f(x)\\,\\mathrm{d}x}','定积分',wrapWith('\\int_{a}^{b}{','\\,\\mathrm{d}x}')],
  ['∬','\\iint_{D}{f(x,y)\\,\\mathrm{d}x\\,\\mathrm{d}y}','二重积分',wrapWith('\\iint_{D}{','\\,\\mathrm{d}x\\,\\mathrm{d}y}')],
  ['∮','\\oint_{C}{f\\,\\mathrm{d}s}','曲线积分',wrapWith('\\oint_{C}{','\\,\\mathrm{d}s}')],
  ['(⋮)','\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}','圆括号矩阵',wrapWith('\\begin{pmatrix} ',' & b \\\\ c & d \\end{pmatrix}')],
  ['[⋮]','\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}','方括号矩阵',wrapWith('\\begin{bmatrix} ',' & b \\\\ c & d \\end{bmatrix}')],
  ['|⋮|','\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix}','行列式',wrapWith('\\begin{vmatrix} ',' & b \\\\ c & d \\end{vmatrix}')],
  ['{⋮','\\begin{cases} x, & x \\ge 0 \\\\ -x, & x < 0 \\end{cases}','分段函数',wrapWith('\\begin{cases} ',', & x \\ge 0 \\\\ -x, & x < 0 \\end{cases}')],
  ['( )','\\left( x \\right)','圆括号',wrapWith('\\left( ',' \\right)')],
  ['[ ]','\\left[ x \\right]','方括号',wrapWith('\\left[ ',' \\right]')],
  ['{ }','\\left\\{ x \\right\\}','花括号',wrapWith('\\left\\{ ',' \\right\\}')],
  ['| |','\\left| x \\right|','绝对值',wrapWith('\\left| ',' \\right|')],
  ['<i>x̂</i>','\\hat{x}','帽子',wrapWith('\\hat{','}')],
  ['<i>x̃</i>','\\tilde{x}','波浪',wrapWith('\\tilde{','}')],
 ]],
 ['希腊字母',Object.entries({alpha:'α',beta:'β',gamma:'γ',delta:'δ',epsilon:'ε',zeta:'ζ',eta:'η',theta:'θ',kappa:'κ',lambda:'λ',mu:'μ',nu:'ν',xi:'ξ',pi:'π',rho:'ρ',sigma:'σ',tau:'τ',phi:'φ',chi:'χ',psi:'ψ',omega:'ω',Gamma:'Γ',Delta:'Δ',Theta:'Θ',Lambda:'Λ',Pi:'Π',Sigma:'Σ',Phi:'Φ',Psi:'Ψ',Omega:'Ω'})
  .map(([k,v])=>['<i>'+v+'</i>','\\'+k+' ',k])],
 ['运算与关系',Object.entries({times:'×',div:'÷',cdot:'⋅',pm:'±',neq:'≠',approx:'≈',equiv:'≡',le:'≤',ge:'≥',propto:'∝',in:'∈',notin:'∉',subset:'⊂',subseteq:'⊆',cup:'∪',cap:'∩',emptyset:'∅',forall:'∀',exists:'∃',to:'→',Rightarrow:'⇒',leftrightarrow:'↔',infty:'∞',cdots:'⋯',vdots:'⋮',ddots:'⋱',partial:'∂',nabla:'∇',ell:'ℓ'})
  .map(([k,v])=>[v,'\\'+k+' ',k])],
 ['字体',[
  ['<span style="font-family:\'Snell Roundhand\',\'Apple Chancery\',cursive">L</span>','\\mathcal{L}','花体',wrapWith('\\mathcal{','}')],
  ['<b>x</b>','\\mathbf{x}','粗体',wrapWith('\\mathbf{','}')],
  ['<b><i>V</i></b>','\\boldsymbol{V}','粗斜体',wrapWith('\\boldsymbol{','}')],
  ['ℝ','\\mathbb{R}','黑板体',wrapWith('\\mathbb{','}')],
  ['d','\\mathrm{d}','正体',wrapWith('\\mathrm{','}')],
  ...['sin','cos','log','ln','exp','max','min'].map(f=>[f,'\\'+f+' ','函数 '+f,null,true]),
 ]],
]
function insertText(box,text){
 box.focus()
 if(!document.execCommand('insertText',false,text))box.setRangeText(text,box.selectionStart,box.selectionEnd,'end')
}
function makePalette(groupsEl,chipsEl,box){
 let active=0
 function draw(){
  groupsEl.innerHTML=PALETTE.map((g,i)=>'<button role="tab" data-g="'+i+'"'+(i===active?' class="on"':'')+'>'+g[0]+'</button>').join('')
  chipsEl.innerHTML=PALETTE[active][1].map((c,i)=>'<button data-c="'+i+'" title="'+esc(c[2]+'    '+c[1].trim())+'"'+(c[4]?' class="word"':'')+'>'+c[0]+'</button>').join('')
 }
 groupsEl.onclick=e=>{const b=e.target.closest('button');if(b){active=+b.dataset.g;draw()}}
 // Keep the editor's selection while clicking a symbol.
 chipsEl.onmousedown=e=>{if(e.target.closest('button'))e.preventDefault()}
 chipsEl.onclick=e=>{
  const b=e.target.closest('button')
  if(!b||box.disabled)return
  const c=PALETTE[active][1][+b.dataset.c]
  const sel=box.value.slice(box.selectionStart,box.selectionEnd)
  insertText(box,sel&&c[3]?c[3](sel):c[1])
 }
 draw()
}
// The textarea draws transparent text over a coloured copy of itself.
function paintCode(box){
 const pre=box.previousElementSibling
 pre.innerHTML=esc(box.value).replace(/\\[a-zA-Z]+/g,'<span class="cmd">$&</span>')+'\n'
 pre.scrollTop=box.scrollTop
}
makePalette($('groups'),$('buttons'),$('latex'))
makePalette($('docGroups'),$('tools'),$('input'))
