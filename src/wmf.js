// MathJax SVG glyphs use absolute line and quadratic commands.
// Convert outlines to polygons so the preview does not require MathType fonts.
function outlines(d){
 const tokens=d.match(/[a-zA-Z]|-?(?:\d*\.)?\d+(?:e[-+]?\d+)?/g)||[]
 let i=0,x=0,y=0,cx,cy,cmd,paths=[],points
 const num=()=>{let n=Number(tokens[i++]);check(Number.isFinite(n),'预览路径无效');return n}
 function add(X,Y){x=X;y=Y;points.push([x,y])}
 while(i<tokens.length){
   if(/^[a-zA-Z]$/.test(tokens[i]))cmd=tokens[i++]
   const rel=cmd===cmd.toLowerCase(),dx=rel?x:0,dy=rel?y:0
   switch(cmd.toUpperCase()){
    case 'M':points=[];paths.push(points);add(num()+dx,num()+dy);cmd=rel?'l':'L';break
    case 'Z':[x,y]=points[0];cmd='';break
    case 'L':add(num()+dx,num()+dy);break
    case 'H':add(num()+dx,y);break
    case 'V':add(x,num()+dy);break
    case 'Q':case 'T':{
     let a=x,b=y,u=cmd.toUpperCase()==='Q'?num()+dx:2*x-(cx??x),v=cmd.toUpperCase()==='Q'?num()+dy:2*y-(cy??y)
     let X=num()+dx,Y=num()+dy
     const steps=Math.min(96,Math.max(1,Math.ceil(Math.sqrt(Math.hypot(a-2*u+X,b-2*v+Y)/0.25))))
     for(let j=1;j<=steps;j++){
       let t=j/steps,h=1-t
       add(h*h*a+2*t*h*u+t*t*X,h*h*b+2*t*h*v+t*t*Y)
     }
     cx=u;cy=v;continue
    }
    default:throw Error('无法绘制这个字形的预览 '+cmd)
   }
   cx=cy=undefined
 }
 return paths.filter(a=>a.length>=3)
}
function transformParts(parts,m){
 return parts.map(a=>a.map(([x,y])=>[x*m.a+y*m.c+m.e,x*m.b+y*m.d+m.f]))
}
// MathJax places stretched delimiter pieces in nested SVG viewports.
// Clip WMF polygons in viewBox coordinates before placing each piece.
// Intersect each contour with the four edges (Sutherland-Hodgman).
function clipParts(parts,{x,y,width,height}){
 for(const [axis,edge,sign] of [[0,x,1],[0,x+width,-1],[1,y,1],[1,y+height,-1]]){
   parts=parts.map(points=>{
     const out=[]
     let a=points[points.length-1],inside=(a[axis]-edge)*sign>=0
     for(const b of points){
       const next=(b[axis]-edge)*sign>=0
       if(next!==inside){
         const t=(edge-a[axis])/(b[axis]-a[axis])
         out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])])
       }
       if(next)out.push(b)
       a=b;inside=next
     }
     return out
   }).filter(points=>points.length>=3)
 }
 return parts
}
// Rasterize the actual curves before WPS has a chance to quantize WMF vertices.
// Both previews use the same point dimensions, padding and baseline.
function smoothPreview(shapes,left,top,width,height,em){
 const pxPerPt=Math.min(1080/72,7200/Math.max(width,height),Math.sqrt(2550000/(width*height)))
 const w=Math.ceil(width*pxPerPt),h=Math.ceil(height*pxPerPt)
 const hi=document.createElement('canvas'),lo=document.createElement('canvas')
 try{
   hi.width=2*w;hi.height=2*h
   lo.width=w;lo.height=h
   const ctx=hi.getContext('2d'),out=lo.getContext('2d')
   check(ctx&&out,'无法生成高清预览，请切换为矢量。')
   const sx=hi.width*em/(1000*width),sy=hi.height*em/(1000*height)
   ctx.setTransform(sx,0,0,sy,-left*sx,-top*sy)
   for(const {el,m,clips} of shapes){
     ctx.save()
     ctx.transform(m.a,m.b,m.c,m.d,m.e,m.f)
     // Enter viewports from the outside in, retaining the original curves.
     for(const {box,inner} of clips){
       ctx.beginPath()
       ctx.rect(box.x,box.y,box.width,box.height)
       ctx.clip()
       ctx.transform(inner.a,inner.b,inner.c,inner.d,inner.e,inner.f)
     }
     if(el.localName==='path')ctx.fill(new Path2D(el.getAttribute('d')))
     else ctx.fillRect(...['x','y','width','height'].map(k=>Number(el.getAttribute(k))||0))
     ctx.restore()
   }
   out.imageSmoothingEnabled=true
   out.imageSmoothingQuality='high'
   out.drawImage(hi,0,0,w,h)
   return {rgba:out.getImageData(0,0,w,h).data,w,h}
 }finally{hi.width=lo.width=0}
}
// 8-bit indexed DIB inside a WMF. WPS downsamples standalone PNGs when saving a DOCX.
function stretchDIB({rgba,w,h},W,H){
 const row=(w+3)&~3,bytes=row*h
 // META_STRETCHDIB, SRCCOPY. Grayscale palette, bottom-up, DWORD-aligned rows.
 const prefix=[...le32(0x00cc0020),...[0,h,w,0,0,H,W,0,0].flatMap(le16),
    ...le32(40),...le32(w),...le32(h),...le16(1),...le16(8),
    ...[0,bytes,0,0,256,0].flatMap(le32)]
 for(let j=0;j<256;j++)prefix.push(j,j,j,0)
 const size=3+(prefix.length+bytes)/2
 const record=new Uint8Array(size*2)
 record.set([...le32(size),...le16(0xf43),...prefix])
 for(let i=0;i<h;i++){
   let p=6+prefix.length+(h-1-i)*row
   for(let j=0;j<w;j++)record[p++]=255-rgba[4*(i*w+j)+3]
 }
 return record
}
function makeWMF(header,records){
 const sizes=records.map(r=>r.length/2)
 const words=sizes.reduce((a,b)=>a+b,9)
 const data=new Uint8Array(22+2*words)
 data.set([...header.flatMap(le16),1,0,9,0,0,3,...le32(words),2,0,...le32(Math.max(...sizes)),0,0])
 let offset=40
 for(const r of records){data.set(r,offset);offset+=r.length}
 return data
}
function vectorPreview(tree,mt,pt=12,smooth=false){
 const markup='<math display="block">'+preview(tree)+'</math>'
 const svg=MathJax.mathml2svg(markup).querySelector('svg')
 check(svg&&!svg.querySelector('text,image,use,[data-mml-node="merror"]'),'此公式包含无法绘制的字形，请检查符号')
 let paths=[],shapes=[]
 for(const el of svg.querySelectorAll('path,rect')){
   const f=k=>Number(el.getAttribute(k))||0
   const x=f('x'),y=f('y'),X=x+f('width'),Y=y+f('height')
   let parts=el.localName==='path'?outlines(el.getAttribute('d')):[[[x,y],[X,y],[X,Y],[x,Y]]]
   const clips=[]
   let m=new DOMMatrix()
   for(let e=el;e!==svg;e=e.parentElement){
     if(e.localName==='svg'){
       // MathJax uses unitless viewports with the default xMidYMid meet.
       // The viewport offset and viewBox are not part of SVG.transform.
       const box=e.viewBox.baseVal,w=Number(e.getAttribute('width')),h=Number(e.getAttribute('height'))
       check(box.width>0&&box.height>0&&w>0&&h>0,'公式定界符的绘制区域无效')
       const scale=Math.min(w/box.width,h/box.height)
       const dx=Number(e.getAttribute('x'))+(w-box.width*scale)/2
       const dy=Number(e.getAttribute('y'))+(h-box.height*scale)/2
       parts=clipParts(transformParts(parts,m),box)
       if(smooth)clips.unshift({box,inner:m})
       m=new DOMMatrix().translate(dx,dy).scale(scale).translate(-box.x,-box.y)
     }
     const t=e.transform.baseVal.consolidate()
     if(t)m=new DOMMatrix([t.matrix.a,t.matrix.b,t.matrix.c,t.matrix.d,t.matrix.e,t.matrix.f]).multiply(m)
   }
   if(smooth)shapes.push({el,m,clips})
   if(parts.length)paths.push(transformParts(parts,m))
 }
 check(paths.length,'预览为空')
 let l=0,t=0,r=0,b=0
 for(const p of paths)for(const q of p)for(const [x,y] of q){
   l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
 }
 const pad=65,em=Math.min(pt,436000/(r-l+2*pad))
 const width=(r-l+2*pad)*em/1000,height=(b-t+2*pad)*em/1000,descent=(b+pad)*em/1000
 const inch=Math.min(14400,Math.floor(32000*72/Math.max(width,height)))
 check(inch>100&&width>0&&height>0)
 const scale=inch*em/72000,W=Math.ceil(width*inch/72),H=Math.ceil(height*inch/72)
 const recs=[]
 function record(op,data){
   if(data.length%2)data.push(0)
   recs.push([...le32(3+data.length/2),...le16(op),...data])
 }
 const words=(op,...args)=>record(op,args.flatMap(le16))
 const comment=a=>record(0x626,[15,0,...le16(a.length),...a])
 words(0x102,1);words(0x20b,0,0);words(0x20c,H,W)
 comment([...ascii('MathType\0\0'),...le16(Math.round(descent*32))])
 const start=recs.length
 words(0x106,1);words(0x2fa,5,0,0,0,0);words(0x12d,0)
 words(0x2fc,0,0,0,0);words(0x12d,1)
 for(const parts of paths){
   let pts=[parts.length,...parts.map(a=>a.length)]
   for(const part of parts)for(const [x,y] of part)pts.push(Math.round((x-l+pad)*scale),Math.round((y-t+pad)*scale))
   record(0x538,pts.flatMap(le16))
 }
 const end=recs.length
 comment([...ascii('AppsMFCC'),1,0,...le32(mt.length),...le32(mt.length),...ascii('Design Science, Inc.\0'),...mt])
 words(0)
 const header=[0xcdd7,0x9ac6,0,0,0,W,H,inch,0,0]
 header.push(header.reduce((a,b)=>a^b,0))
 const vector=makeWMF(header,recs)
 if(!smooth)return {data:vector,width,height,descent}
 const raster=smoothPreview(shapes,l-pad,t-pad,width,height,em)
 const halftone=[4,0,0,0,7,1,4,0]
 const data=makeWMF(header,[...recs.slice(0,start),halftone,stretchDIB(raster,W,H),...recs.slice(end)])
 return {data,vector,width,height,descent}
}
