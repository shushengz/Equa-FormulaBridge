// MathType 7 / MTEF 5. Style and size defaults match the Windows document.
const hexBytes=s=>Uint8Array.from(s.match(/../g),pair=>parseInt(pair,16))
const ascii=s=>Array.from(new TextEncoder().encode(s))
const le16=v=>[v&255,(v>>>8)&255]
const le32=v=>[...le16(v),...le16(v>>>16)]
const sameBytes=(a,b)=>a.length===b.length&&a.every((v,i)=>b[i]===v)
const mtDefaults=hexBytes('050100070444534d543700001357696e416c6c4261736963436f6465506167657300110554696d6573204e657720526f6d616e00110353796d626f6c001105436f7572696572204e65770011044d54204578747261001357696e416c6c436f64655061676573001106cbcecce500120008212f458f442f4150f4100f475f4150f21f1e4150f4150f4100f445f425f48f425f4100f4100f435f4100f48f45f42a5f48f48f4100f4100f40f48f417f48f4100f412a5f445f45f45f45f45f410f0c010001000102020202000200010001000300010004000500')
const greekMap=new Map(Array.from('αβχδεφγηιϕκλμνοπθρστϒςωξψζΑΒΧΔΕΦΓΗΙϑΚΛΜΝΟΠΘΡΣΤΥϖΩΞΨΖ',(c,i)=>[c,'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'.charCodeAt(i)]))
const symbolPos={'′':162,'″':178,'+':43,'−':45,'=':61,'×':180,'∞':165,'∈':206,'≥':179,'≤':163,'→':174,'∑':229,'±':177,'≠':185,'≈':187,'⋅':215,'÷':184,'<':60,'>':62}
function encodeMTEF(tree){
 const body=[],emit=(...x)=>body.push(...x)
 // MTEF negative typefaces are 1-based references to FONT_STYLE_DEF.
 // The defaults already define Times New Roman as font 1.
 const styles=new Map()
 function explicitFace(style){
   if(!styles.has(style))styles.set(style,-styles.size-1)
   return styles.get(style)
 }
 const char=(face,code,pos,flags=0)=>emit(2,flags|(pos!=null?4:0),face+128,...le16(code),...(pos==null?[]:[pos]))
 function literal(c,style){
   const u=c.codePointAt(0)
   check(u<=0xffff&&u>=32,'该字符无法用 MTEF 5 保存，请换用普通字母和样式')
   if(style==='mathcal'||c==='ℒ'){
     const letter=c==='ℒ'?'L':c
     check(/^[A-Z]$/.test(letter),'花体回写支持大写英文字母')
     const code=({B:0x212c,E:0x2130,F:0x2131,H:0x210b,I:0x2110,L:0x2112,M:0x2133,R:0x211b})[letter]||0xf100+letter.charCodeAt(0)-65
     return char(explicitFace('mathcal'),code,letter.charCodeAt(0))
   }
   if(style==='mathbb'){
     const s=glyphs(style,c)
     check(s.length===1&&s!==c,'此双线体字母暂不支持')
     return literal(s)
   }
   if(style==='boldsymbol')return char(explicitFace(style),u)
   if(style==='mathbf')return char(7,u)
   if(style==='mathrm')return char(1,u)
   if(c===' ')return char(24,0xef01)
   if(/[A-Za-z]/.test(c))return char(3,u)
   if(/[0-9]/.test(c))return char(8,u)
   if(greekMap.has(c))return char(u>=0x391&&u<=0x3a9?5:4,u,greekMap.get(c))
   if(c in symbolPos)return char(6,u,symbolPos[c])
   // MT Extra positions; the ellipses match what MathType writes for \ldots and friends.
   const extra={'ℓ':108,'ℝ':161,'≜':64,'…':75,'⋯':76,'⋮':77,'⋱':79}
   if(c in extra)return char(11,u,extra[c])
   if('()[]{},./:;|!?'.includes(c))return char(2,u)
   check('∂∇∫∏∝∩∪∉⊂⊆∀∃∅∧∨≤≡⇔⇒↔←↑↓√ℂℕℤℚℙℍ∗·%*'.includes(c),'暂不支持回写字符 '+c)
   return char(6,u)
 }
 function write(n,level=0){
   const {k,t,x,y,l,h,style}=n
   const size=10+Math.min(2,level)
   function slot(child,sub=0){
     if(!child)return emit(1,1)
     emit(1,0);write(child,level+sub);emit(0)
   }
   function template(type,variant=0){emit(3,0,type,variant,0)}
   if(k==='row'){n.a.forEach(a=>write(a,level));return}
   if(k==='r'){for(const c of t)literal(c,style);return}
   if(k==='s'){
     write(x,level);template(l&&h?29:l?27:28)
     emit(Math.min(12,size+1));slot(l,1);slot(h,1)
   }else if(k==='frac'){
     template(11);slot(x);slot(y)
   }else if(k==='sqrt'){
     template(10);slot(x);slot(null)
   }else if(k==='sum'||k==='prod'){
     // Limit bits: 0x10 lower, 0x20 upper, 0x40 summation-style positions.
     template(k==='sum'?16:17,64+(l?16:0)+(h?32:0))
     slot(x);emit(Math.min(size+1,12));slot(l,1);slot(h,1)
     emit(level?14:13);k==='sum'?char(6,0x2211,229):char(6,0x220f,213)
   }else if(k==='int'){
     // Integral template as MathType writes it: low bits count the signs, 4 adds a contour loop.
     const [count,loop]={int:[1,0],iint:[2,0],iiint:[3,0],oint:[1,4]}[n.op]
     template(15,count+loop+(l?16:0)+(h?32:0))
     slot(x);emit(Math.min(size+1,12));slot(l,1);slot(h,1)
     emit(level?14:13)
     if(loop)char(11,0xee11,209)
     for(let j=0;j<count;j++)char(6,0x222b,242)
   }else if(k==='mat'){
     // MATRIX record: cells centred (left for cases), baseline-centred rows, no partition lines, one line per cell.
     const rows=n.rows.length,cols=n.rows[0].length
     emit(5,0,1,n.left?1:2,1,rows,cols,...new Array(Math.floor((rows+4)/4)+Math.floor((cols+4)/4)).fill(0))
     for(const r of n.rows)for(const c of r)slot(c)
   }else if(k==='hat'||k==='tilde'){
     template(k==='hat'?33:32);slot(x);char(22,k==='hat'?0x302:0x303)
   }else if(k==='d'){
     const type=n.a?['⟨','(','{','[','|','‖'].indexOf(n.a):['⟩',')','}',']','|','‖'].indexOf(n.b)
     check(type>=0&&(!n.a||!n.b||['⟩',')','}',']','|','‖'][type]===n.b),'回写需要成对的定界符')
     if(casesBlock(n))n.x.a[0].left=true
     template(type,(n.a?1:0)+(n.b?2:0));slot(x)
     if(n.a)char(22,type===5?0xec09:n.a.charCodeAt(0))
     if(n.b)char(22,type===5?0xec0a:n.b.charCodeAt(0))
   }else throw Error('未支持的公式结构')
   emit(0,size)
 }
 write(tree)
 const fonts=[]
 for(const style of styles.keys()){
   if(style==='mathcal')fonts.push(19,...ascii('EuclidMath1\0'),17,7,...ascii('Euclid Math One\0'),8,6,0)
   else fonts.push(8,1,3) // Times New Roman, bold + italic
 }
 check(body.length<30000,'单个公式过长，请拆分')
 return Uint8Array.from([...mtDefaults,10,1,0,...fonts,16,0,0,0,0,0,0,0,15,1,...body,0,0])
}
// Construct a CFB v3 storage with a single FAT, two directory sectors,
// and mini streams for the standard OLE metadata. No unrelated data copied.
function equationStorage(mt){
 const clsid=hexBytes('03ce020000000000c000000000000046')
 const nativeData=Uint8Array.from([28,0,...le32(0x20000),...le16(0xc382),...le32(mt.length),...new Uint8Array(16),...mt])
 const streams=[
  ['\x01Ole',hexBytes('0100000208000000000000000000000000000000')],
  ['\x01CompObj',hexBytes('0100feff030a0000ffffffff03ce020000000000c000000000000046160000004d6174685479706520372e30204571756174696f6e000c0000004d61746854797065204546000f0000004571756174696f6e2e44534d543400f439b271000000000000000000000000')],
  ['\x03ObjInfo',hexBytes('030004000000')],
  ['Equation Native',nativeData]]
 let miniCount=0,bigCount=0
 for(const [,data] of streams){
   if(data.length<4096)miniCount+=Math.ceil(data.length/64)
   else bigCount+=Math.ceil(data.length/512)
 }
 const miniSectors=Math.ceil(miniCount/8),sectors=4+miniSectors+bigCount
 check(sectors<=128&&miniCount<=128)
 const b=new Uint8Array(512*(1+sectors)),v=new DataView(b.buffer)
 const u16=(i,x)=>v.setUint16(i,x,true),u32=(i,x)=>v.setUint32(i,x,true)
 b.set(hexBytes('d0cf11e0a1b11ae1'))
 u16(24,62);u16(26,3);u16(28,65534);u16(30,9);u16(32,6)
 u32(44,1);u32(48,1);u32(56,4096);u32(60,3);u32(64,1);u32(68,-2)
 b.fill(255,80,1024);b.fill(255,2048,2560)
 u32(512,-3);u32(516,2);u32(520,-2);u32(524,-2)
 function chain(base,start,n){for(let j=0;j<n;j++)u32(base+4*(start+j),j+1<n?start+j+1:-2)}
 chain(512,4,miniSectors)
 function entry(i,name,start,size,left=-1,right=-1){
   const p=1024+i*128
   for(let k=0;k<name.length;k++)u16(p+2*k,name.charCodeAt(k))
   u16(p+64,2*(name.length+1));b[p+66]=i?2:5;b[p+67]=i===4?0:1
   u32(p+68,left);u32(p+72,right);u32(p+76,i?-1:2)
   if(!i)b.set(clsid,p+80)
   u32(p+116,start);u32(p+120,size)
 }
 entry(0,'Root Entry',4,miniCount*64)
 let mini=0
 streams.forEach(([name,data],idx)=>{
   const big=data.length>=4096,start=big?4+miniSectors:mini
   entry(idx+1,name,start,data.length,idx===1?1:-1,[ -1,3,4,-1 ][idx])
   const count=Math.ceil(data.length/(big?512:64))
   chain(big?512:2048,start,count)
   b.set(data,big?(start+1)*512:2560+64*start)
   if(!big)mini+=count
 })
 check(sameBytes(nativeStream(b),mt),'OLE 写入校验失败')
 return b
}
