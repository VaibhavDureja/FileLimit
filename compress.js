(function(root){
'use strict';
function dimensions(w,h,maxWidth,maxHeight){
  if(![w,h,maxWidth,maxHeight].every(x=>Number.isSafeInteger(x)&&x>0))throw Error('Invalid dimensions');
  const scale=Math.min(1,maxWidth/w,maxHeight/h,Math.sqrt(16000000/(w*h)));
  return {width:Math.max(1,Math.floor(w*scale)),height:Math.max(1,Math.floor(h*scale))};
}
async function fit({width,height,target,encode,allowShrink=true,lossless=false}){
  if(!Number.isSafeInteger(target)||target<1024)throw Error('Target must be at least 1 KB (1024 bytes)');
  if(![width,height].every(x=>Number.isSafeInteger(x)&&x>0))throw Error('Invalid dimensions');
  const qualities=lossless?[1]:[.95,.85,.75,.65,.55,.45,.35,.25,.15,.07];
  for(let round=0;round<24;round++){
    for(const quality of qualities){
      const blob=await encode(width,height,quality);
      if(!blob||!Number.isFinite(blob.size)||blob.size<=0)throw Error('Image encoding failed');
      if(blob.size<=target)return {blob,width,height,quality};
    }
    if(!allowShrink||Math.max(width,height)<=32)break;
    const nextW=Math.max(1,Math.floor(width*.75)),nextH=Math.max(1,Math.floor(height*.75));
    if(nextW===width&&nextH===height)break;
    width=nextW;height=nextH;
  }
  throw Error('Could not meet the limit without exceeding the permitted resizing');
}
async function compress(file,options){
  if(!/^image\/(jpeg|png|webp|avif|gif|bmp)$/i.test(file.type))throw Error('Choose JPEG, PNG, WebP, AVIF, GIF or BMP');
  if(file.size>25000000)throw Error('Input exceeds 25 MB');
  const format=options.format||'jpeg';
  if(!['jpeg','webp','png'].includes(format))throw Error('Choose JPEG, WebP or PNG output');
  const mime='image/'+format;
  const img=await createImageBitmap(file);
  try{
    const {width,height}=dimensions(img.width,img.height,options.maxWidth,options.maxHeight);
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d',{alpha:format!=='jpeg'});
    if(!ctx)throw Error('Canvas unavailable');
    let oldW=0,oldH=0;
    return await fit({width,height,target:options.target,allowShrink:options.allowShrink,lossless:format==='png',encode:async(w,h,q)=>{
      if(w!==oldW||h!==oldH){
        canvas.width=w;canvas.height=h;
        if(format==='jpeg'){ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);}
        ctx.drawImage(img,0,0,w,h);
        oldW=w;oldH=h;
      }
      return new Promise((resolve,reject)=>canvas.toBlob(
        b=>b&&b.type===mime?resolve(b):reject(Error('This browser could not encode '+format.toUpperCase())),mime,q));
    }});
  }finally{img.close();}
}
const api={dimensions,fit,compress};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FileLimit=api;
})(globalThis);
