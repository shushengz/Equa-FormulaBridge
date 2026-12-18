// Read the Equation Native stream from a Compound File Binary container.
const check=(test,msg="暂不支持此结构")=>{if(!test)throw Error(msg)}
function nativeStream(bytes){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
 const u=(i)=>v.getUint32(i,true), sector=2**v.getUint16(30,true)
 check(u(0)===0xe011cfd0&&[512,4096].includes(sector)&&u(44)<=109)
 const off=n=>sector*(n+1)
 const fat=n=>u(off(u(76+4*Math.floor(n*4/sector)))+(n*4)%sector)
 function chain(start,read,next,limit=bytes.length){
   const a=new Uint8Array(Math.min(limit,bytes.length))
   let pos=0,n=start
   const seen=new Set()
   while(n<0xfffffffa && pos<a.length){
     check(!seen.has(n));seen.add(n)
     let block=read(n).subarray(0,a.length-pos)
     check(block.length);a.set(block,pos);pos+=block.length
     if(pos<a.length)n=next(n)
   }
   return a.slice(0,pos)
 }
 const large=(id,size)=>chain(id,n=>bytes.subarray(off(n),off(n)+sector),fat,size)
 let dir=large(u(48)),d=new DataView(dir.buffer),field=(i)=>d.getUint32(i,true)
 for(let i=128;i+128<=dir.length;i+=128){
   if(dir[i+66]!==2||new TextDecoder('utf-16le').decode(dir.slice(i,i+30))!=='Equation Native')continue
   const n=field(i+120),first=field(i+116)
   check(n<=bytes.length)
   let data
   if(n>=u(56))data=large(first,n)
   else{
    const mini=large(field(116),field(120)),mf=new DataView(large(u(60),sector*u(64)).buffer)
    data=chain(first,j=>mini.subarray(64*j,64*j+64),j=>mf.getUint32(j*4,true),n)
   }
   const len=new DataView(data.buffer).getUint32(8,true)
   check(data[0]===28 && len+28<=data.length)
   return data.slice(28,28+len)
 }
 throw Error("找不到公式数据")
}
function wmfStream(bytes){
 const sig='Design Science, Inc.\0'
 let i=new TextDecoder('latin1').decode(bytes).indexOf(sig)
 check(i>=14)
 const n=new DataView(bytes.buffer,bytes.byteOffset).getUint32(i-4,true)
 i+=sig.length;check(i+n<=bytes.length)
 return bytes.slice(i,i+n)
}
// MTEF v5. Unsupported records stop this equation only.
function decodeMTEF(b){
 check(b[0]===5,"仅支持 MTEF 5")
 let p=5
 function byte(){check(p<b.length,"公式数据不完整");return b[p++]}
 function u16(){return byte()+256*byte()}
 function num(){let x=byte();return x===255?u16():x}
 function str(){while(byte());}
 str();byte()
 const group=s=>'{'+s+'}'
 const custom={0xf117:'X',0xf118:'Y',0x2112:'L'}
 const matrices=new Set(),fontStyles=[]
 function nudge(){const dx=byte(),dy=byte();if(dx===128&&dy===128)p+=4}
 function ruler(){check(byte()===7);for(let n=byte();n>0;n--){byte();u16()}}
 function character(){
   let flags=byte();check(!(flags&0x31));if(flags&8)nudge()
   let face=num()-128,c=u16()
   const pos=flags&4?byte():null
   if(face<0&&fontStyles[-face-1]===3&&/^[A-Za-z\p{Script=Greek}]$/u.test(String.fromCharCode(c)))return '\\boldsymbol'+group(String.fromCharCode(c))
   if(face<0&&pos>=65&&pos<=90&&(c>=0xf100&&c<0xf11a||c>=0x2100&&c<0x2150))return '\\mathcal'+group(String.fromCharCode(pos))
   let t=String.fromCharCode(c)
   if(c===0xec09||c===0xec0a)return "‖"
   if(face===22&&"{}".includes(t))return "\\"+t
   if(custom[c])return '\\mathcal'+group(custom[c])
   if(c===0xef01||face===24&&c>=0xef00&&c<=0xef08)return '\\,'
   check(c>=32&&!(c>=0xd800&&c<=0xf8ff)&&!/[\\{}_^&]/.test(t),"特殊字形需手动核对")
   if(face===7)return '\\mathbf'+group(t)
   if([1,2,8].includes(face)&&/[a-zA-Z]/.test(t))return '\\mathrm'+group(t)
   check(face>0&&face<=22)
   return t
 }
 // Characters in a template's own list (fence, operator signs) are implied by the template.
 function templateChar(){
   const flags=byte();check(!(flags&0x31));if(flags&8)nudge()
   num();u16();if(flags&4)byte()
 }
 function matrix(rows,cols,lines){
   check(lines.length===rows*cols,'矩阵数据不完整')
   const s='\\begin{matrix}'+Array.from({length:rows},(_,r)=>lines.slice(r*cols,r*cols+cols).join('&')).join('\\\\')+'\\end{matrix}'
   matrices.add(s)
   return s
 }
 function template(type,variant,s){
   const [a,l,h]=s
   const limits=()=>(l?'_'+group(l):'')+(h?'^'+group(h):'')
   if(type<=5&&variant>=1&&variant<=3&&s.length===1){
     const left=variant&1?['⟨','(','\\{','[','|','‖'][type]:'.',right=variant&2?['⟩',')','\\}',']','|','‖'][type]:'.'
     const env={'()':'pmatrix','[]':'bmatrix','\\{\\}':'Bmatrix','||':'vmatrix','‖‖':'Vmatrix','\\{.':'cases'}[left+right]
     if(env&&matrices.has(a))return a.replace(/^\\begin\{matrix\}/,'\\begin{'+env+'}').replace(/\\end\{matrix\}$/,'\\end{'+env+'}')
     return '\\left'+left+a+'\\right'+right
   }
   if(type===11&&s.length===2&&variant===0)return '\\frac'+group(a)+group(l)
   if(type===10&&s.length&&!l)return '\\sqrt'+group(a)
   if((type===16||type===17)&&s.length===3)return (type===16?'\\sum':'\\prod')+limits()+group(a)
   if(type===15&&s.length===3){
     const count=variant&3,loop=variant&12
     check(count&&(!loop||loop===4&&count===1),'暂不支持此积分符号')
     return (loop?'\\oint':['\\int','\\iint','\\iiint'][count-1])+limits()+group(a)
   }
   // Big operators whose sign is typed into a fourth slot.
   if((type===21||type===22)&&s.length===4){
     const op={'∑':'\\sum','∏':'\\prod','∫':'\\int','∬':'\\iint','∭':'\\iiint','∮':'\\oint'}[s[3]]
     check(op,'未支持的 MathType 大型运算符')
     return op+limits()+group(a)
   }
   if(type>=27&&type<=29&&variant===0&&s.length===2)return (a?'_'+group(a):'')+(l?'^'+group(l):'')
   if((type===32||type===33)&&s.length===1)return (type===32?'\\tilde':'\\hat')+group(a)
   throw Error('未支持的 MathType 模板 '+type)
 }
 function record(depth,own=false){
   check(depth<80)
   let out='',slots=[]
   for(;;){
     const r=byte()
     if(!r)return {out,slots}
     if(r===1){
       const f=byte();check(!(f&~15))
       if(f&8)nudge();if(f&4)u16();if(f&2)ruler()
       slots.push(f&1?'':record(depth+1).out)
     }else if(r===2){
       if(own)templateChar();else out+=character()
     }else if(r===3){
       const f=byte();check(!(f&~8));if(f&8)nudge()
       let type=byte(),variant=byte();if(variant&128)variant=(variant&127)|(byte()<<8)
       byte()
       out+=template(type,variant,record(depth+1,true).slots)
     }else if(r===4){
       const f=byte();check(!(f&~10));if(f&8)nudge()
       byte();byte();if(f&2)ruler()
       const lines=record(depth+1).slots
       out+=lines.length===1?lines[0]:matrix(lines.length,1,lines)
     }else if(r===5){
       const f=byte();check(!(f&~8));if(f&8)nudge()
       byte();byte();byte()
       const rows=byte(),cols=byte()
       check(rows&&cols,'矩阵数据不完整')
       for(let j=Math.floor((rows+4)/4)+Math.floor((cols+4)/4);j>0;j--)check(!byte(),'暂不支持带分隔线的矩阵')
       out+=matrix(rows,cols,record(depth+1).slots)
     }else if(r===8){num();fontStyles.push(byte())}
     else if(r===9){const a=byte();if(a===101)u16();else if(a===100){byte();u16()}else byte()}
     else if(r>=10&&r<=14)continue
     else if(r===15)num()
     else if(r===16){
       let f=byte();check(!(f&~7));p+=f&1?8:6;if(f&4)str()
     }else if(r===17){num();str()}
     else if(r===19)str()
     else if(r===18){
       check(byte()===0)
       for(let j=0;j<2;j++){
         let count=byte()
         while(count>0){
           let x=byte()
           if((x>>4)===15)count--
           if(count&&(x&15)===15)count--
         }
       }
       for(let j=byte();j>0;j--)if(num())byte()
     }else if(r>=100){const n=num();p+=n}
     else throw Error('未支持的 MathType 记录 '+r)
   }
 }
 const result=record(0)
 const top=result.slots.length===1?result.slots[0]:!result.slots.length&&result.out
 check(top&&b.subarray(p).every(x=>!x))
 return top.replace(/(?:\\mathrm\{[A-Za-z]\}){2,}/g,x=>'\\mathrm{'+x.replace(/\\mathrm\{(.)\}/g,'$1')+'}')
}
