// Word and WPS exchange inline OLE objects in an RTF object destination.
// Keep an actual Equation.DSMT4 storage in objdata, and a separate preview.
function toHexString(data){
 const table=Array.from({length:256},(_,i)=>i.toString(16).padStart(2,'0'))
 const lines=[]
 for(let i=0;i<data.length;i+=64){
   let line=''
   for(let j=i;j<Math.min(i+64,data.length);j++)line+=table[data[j]]
   lines.push(line)
 }
 return lines.join('\n')
}
function rtfEquation(mt,view){
 const storage=equationStorage(mt)
 const name=ascii('Equation.DSMT4\0')
 const object=Uint8Array.from([...le32(0x501),...le32(2),...le32(name.length),...name,...le32(0),...le32(0),...le32(storage.length),...storage,...le32(0x501),...le32(0)])
 const w=Math.round(view.width*20),h=Math.round(view.height*20)
 const picture=bytes=>'{\\pict\\picw'+Math.round(w*2540/1440)+'\\pich'+Math.round(h*2540/1440)+'\\picwgoal'+w+'\\pichgoal'+h+'\\wmetafile8\n'+toHexString(bytes.subarray(22))+'}'
 const primary=picture(view.data)
 const pic=view.vector?picture(view.vector):primary
 return '{\\rtf1\\ansi\\ansicpg1252\\deff0{\\fonttbl{\\f0\\froman Times New Roman;}}\\pard\\plain\\f0\\fs24{\\dn'+Math.round(view.descent*2)+'{\\object\\objemb\\objsetsize\\objw'+w+'\\objh'+h+'{\\*\\objclass Equation.DSMT4}{\\*\\objdata\n'+toHexString(object)+'}{\\result{\\*\\shppict'+primary+'}{\\nonshppict'+pic+'}}}}}'
}
function decodeRTF(s){
 const objects=[...s.matchAll(/\\objdata\b(?:\s|\\[a-z]+\d* )*([0-9a-fA-F\s]+)/gi)]
 check(objects.length<=1,'一次只能处理一个公式，请单独选中公式再复制。')
 if(objects.length){
   const encoded=objects[0][1].replace(/\s/g,'')
   check(encoded.length<=4e6,'对象过大，请只复制一个公式。')
   const pos=encoded.toLowerCase().indexOf('d0cf11e0a1b11ae1')
   if(pos>=0&&pos%2===0){
     const bytes=hexBytes(encoded.slice(pos))
     return nativeStream(bytes)
   }
 }
 // Some applications omit objdata, but preserve the WMF application comment.
 const stream=s.replace(/\s/g,'').match(/417070734d464343[0-9a-f]{20}44657369676e20536369656e63652c20496e632e00[0-9a-f]+/i)
 if(stream)return wmfStream(hexBytes(stream[0].slice(0,131072)))
 throw Error('未发现 MathType 源数据。请在 Word 或 WPS 中单击选中整个公式后复制。')
}
function asBase64(b){
 let out=''
 for(let i=0;i<b.length;i+=24576)out+=btoa(String.fromCharCode(...b.subarray(i,i+24576)))
 return out
}
const fromBase64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
// Markdown exports can escape only punctuation, leaving commands such as
// \frac untouched. Do not globally collapse \\ (it also separates rows).
function cleanPastedTeX(text){
 let v=text.trim()
 const wrapped=(v.startsWith('\\\\[')&&v.endsWith('\\\\]'))||
               (v.startsWith('\\\\(')&&v.endsWith('\\\\)'))
 const doubledEnv=/(?<!\\)\\\\begin\{/.test(v)&&/(?<!\\)\\\\end\{/.test(v)
 const escaped=wrapped||doubledEnv||/(?<!\\)\\_[{A-Za-z0-9]|(?<!\\)\\[ \t]*[\r\n]/.test(v)
 if(!escaped)return text
 if(wrapped)v=v.slice(1,-3)+v.slice(-2) // remove one slash from each wrapper
 v=v.replace(/(?<!\\)\\[ \t]*(?=\r?\n)/g,'')
 // Fully escaped environments use two slashes on both begin and end.
 const doubled=doubledEnv||
   (wrapped&&/\\\\[a-zA-Z]/.test(v)&&!/(?<!\\)\\[a-zA-Z]/.test(v))
 if(doubled)v=v.replace(/\\\\/g,'\\')
 else v=v.replace(/\\\\\\\\/g,'\\\\').replace(/(?<!\\)\\\\,/g,'\\,')
 return v.replace(/(?<!\\)\\_/g,'_')
}
function texInput(s){
 let v=cleanPastedTeX(s).trim()
 if(v.startsWith('$$')&&v.endsWith('$$'))v=v.slice(2,-2)
 else if(v.startsWith('$')&&v.endsWith('$'))v=v.slice(1,-1)
 else if((v.startsWith('\\(')&&v.endsWith('\\)'))||(v.startsWith('\\[')&&v.endsWith('\\]')))v=v.slice(2,-2)
 // Each command is matched with \\ as an alternative, so a row break is never read as \ plus the next character.
 const command={'\\displaystyle':'','\\textstyle':'','\\limits':'','\\nolimits':'','\\dfrac':'\\frac','\\tfrac':'\\frac',
   '\\lVert':'‖','\\rVert':'‖','\\Vert':'‖','\\|':'‖','\\lvert':'|','\\rvert':'|','\\vert':'|',
   '\\quad':'\\,','\\qquad':'\\,','\\;':'\\,','\\:':'\\,','\\ ':'\\,','\\!':'','\\widehat':'\\hat','\\widetilde':'\\tilde','\\hline':''}
 return v.replace(/[\r\n\t]+/g,' ')
   .replace(/\\\\(?:\s*\[\s*[+-]?(?:\d+\.?\d*|\.\d+)\s*(?:pt|em|ex|mm|cm|in|px|mu|bp|pc|sp|dd|cc)\s*\])?|\\[a-zA-Z]+|\\./g,m=>m.startsWith('\\\\')?'\\\\':command[m]??m)
   .replace(/\\(?:operatorname|text)\{([A-Za-z]+)\}/g,'\\mathrm{$1}')
   .replace(/\\begin\{array\}\{[lcr]+\}/g,'\\begin{matrix}').replace(/\\end\{array\}/g,'\\end{matrix}').trim()
}
// WPS uses a high-resolution DIB in WMF. Word gets pure vector paths so
// downsampling the DIB cannot remove thin strokes such as fraction bars.
function formulaPayload(source,quality='hd'){
 const tree=parseFormula(texInput(source)),mt=encodeMTEF(tree)
 verifyMTEF(tree,mt)
 const view=vectorPreview(tree,mt,12,quality!=='vector')
 const rtf=rtfEquation(mt,view)
 check(rtf.length<8000000,'公式预览过大，请缩短公式。')
 check(sameBytes(decodeRTF(rtf),mt)&&sameBytes(wmfStream(view.data),mt),'公式回读校验失败')
 return {rtf,mt:asBase64(mt)}
}
