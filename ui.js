'use strict';
const $=id=>document.getElementById(id);
let urls=[];
function clear(){urls.forEach(x=>URL.revokeObjectURL(x));urls=[];$('results').replaceChildren();}
function number(id,min,max){const n=Number($(id).value);if(!Number.isInteger(n)||n<min||n>max)throw Error('Invalid '+id);return n;}
$('run').addEventListener('click',async()=>{
  const files=[...$('files').files];
  if(!files.length||files.length>20){$('status').textContent='Choose 1–20 images.';return;}
  let options;
  try{options={target:number('target',2,25000)*1000,maxWidth:number('width',1,8000),maxHeight:number('height',1,8000),allowShrink:$('shrink').checked,format:$('format').value};}catch(e){$('status').textContent=e.message;return;}
  clear();$('run').disabled=true;
  let success=0;
  try{for(const [i,f] of files.entries()){
    $('status').textContent='Processing '+(i+1)+' of '+files.length+'…';
    const row=document.createElement('div');row.className='result';$('results').append(row);
    const title=document.createElement('strong');title.textContent=f.name;row.append(title);
    const p=document.createElement('p');row.append(p);
    try{
      const r=await FileLimit.compress(f,options);
      const url=URL.createObjectURL(r.blob);urls.push(url);
      p.textContent=f.size.toLocaleString()+' → '+r.blob.size.toLocaleString()+' bytes • '+r.width+' × '+r.height+' px';
      const ext=options.format==='jpeg'?'jpg':options.format;
      const a=document.createElement('a');a.className='download';a.href=url;a.download=(f.name.replace(/\.[^.]*$/,'')||'image')+'-filelimit.'+ext;
      a.textContent='Download '+(ext==='webp'?'WebP':options.format.toUpperCase());row.append(a);success++;
    }catch(e){p.textContent='Not compressed: '+e.message;}
  }}finally{$('run').disabled=false;$('status').textContent=success+' of '+files.length+' images met the limit.';}
});
