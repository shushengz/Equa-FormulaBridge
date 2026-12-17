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
 function character(){
   let flags=byte();check(!(flags&0x39))
   let face=num()-128,c=u16()
   const pos=flags&4?byte():null
   if(face===-1&&pos>=65&&pos<=90&&(c>=0xf100&&c<0xf11a||c>=0x2100&&c<0x2150))return '\\mathcal'+group(String.fromCharCode(pos))
   let t=String.fromCharCode(c)
   if(c===0xec09||c===0xec0a)return "‖"
   if(face===22&&"{}".includes(t))return "\\"+t
   if(custom[c])return '\\mathcal'+group(custom[c])
   if(c===0xef01)return '\\,'
   check(c>=32&&!(c>=0xd800&&c<=0xf8ff)&&!/[\\{}_^]/.test(t),"特殊字形需手动核对")
   if(face===7)return '\\mathbf'+group(t)
   if([1,2,8].includes(face)&&/[a-zA-Z]/.test(t))return '\\mathrm'+group(t)
   check(face>0&&face<=22)
   return t
 }
 function record(depth){
   check(depth<80)
   let out='',slots=[]
   for(;;){
     const r=byte()
     if(!r)return {out,slots}
     if(r===1){
       const f=byte();check(f===0||f===1)
       slots.push(f?'':record(depth+1).out)
     }else if(r===2)out+=character()
     else if(r===3){
       check(byte()===0)
       let type=byte(),variant=byte();if(variant&128)variant=(variant&127)+(byte()<<8)
       byte()
       let {slots:s}=record(depth+1)
       const [a,l,h]=s
       if(type<=5&&variant===3&&s.length===1){
         const left=['⟨','(','\\{','[','|','‖'][type],right=['⟩',')','\\}',']','|','‖'][type]
         out+='\\left'+left+a+'\\right'+right
       }else if(type===11&&s.length===2&&variant===0)out+='\\frac'+group(a)+group(l)
       else if(type===10&&s.length&& !l)out+='\\sqrt'+group(a)
       else if(type===16&&s.length===3)out+='\\sum'+(l?'_'+group(l):'')+(h?'^'+group(h):'')+group(a)
       else if(type>=27&&type<=29&&variant===0&&s.length===2)out+=(a?'_'+group(a):'')+(l?'^'+group(l):'')
       else if((type===32||type===33)&&s.length===1)out+=(type===32?'\\tilde':'\\hat')+group(a)
       else throw Error('未支持的 MathType 模板 '+type)
     }else if(r===8){num();byte()}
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
     }else throw Error('未支持的 MathType 记录 '+r)
   }
 }
 let result=record(0)
 check(result.slots.length===1&&result.slots[0]&&p===b.length)
 return result.slots[0]
  .replace(/(?:\\mathrm\{[A-Za-z]\}){2,}/g,x=>'\\mathrm{'+x.replace(/\\mathrm\{(.)\}/g,'$1')+'}')
}
