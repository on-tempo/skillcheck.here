import { BOSSES } from '../scoring.mjs';
import { sheets } from './FieldGuide';
import { fights } from './profile';

export async function exportTiers(group:string, tiers:Record<string,string>){
  const rows=['S','A','B','C','D'].map(grade=>{
    const entries=fights.filter(e=>e.group===group && tiers[e.boss]===grade);
    return {grade, entries, height:Math.max(1,Math.ceil(entries.length/5))*156};
  });
  const images=new Map<number,HTMLImageElement>();
  for(const {entries} of rows) for(const {sheet} of entries){
    if(images.has(sheet)) continue;
    const image=new Image();
    image.src=sheets['./field'+(sheet||'')+'.jpg'];
    images.set(sheet,image);
  }
  await Promise.all(Array.from(images.values(),image=>image.decode()));
  const canvas=document.createElement('canvas');
  canvas.width=1230;
  canvas.height=rows.reduce((height,row)=>height+row.height,140);
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#102128';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#f5e4cb';
  ctx.font='36px Georgia';
  ctx.fillText('Sekiro  /  '+group+' ranked by difficulty',30,57);
  ctx.font='21px system-ui';
  ctx.fillText('skillcheck.here',1030,55);
  let y=90;
  rows.forEach(({grade,entries,height},i)=>{
    ctx.fillStyle=['#ec9885','#f0ba8d','#ddce8c','#a8c6a3','#9fbec2'][i];
    ctx.fillRect(26,y,92,height-6);
    ctx.fillStyle='#102128';
    ctx.font='bold 48px Georgia';
    ctx.fillText(grade,54,y+height/2+12);
    entries.forEach(({boss,sheet,tile},j)=>{
      const img=images.get(sheet)!;
      const n=sheet?4:3, w=img.width/n,h=img.height/n;
      const left=130+j%5*216,top=y+Math.floor(j/5)*156;
      ctx.drawImage(img,tile%n*w+2,Math.floor(tile/n)*h+2,w-4,h-4,left,top,208,117);
      ctx.fillStyle='#e3e7df';
      ctx.font='16px system-ui';
      ctx.fillText(BOSSES[boss],left,top+139,208);
    });
    y+=height;
  });
  const link=document.createElement('a');
  link.download='skillcheck-'+group+'.png';
  link.href=canvas.toDataURL('image/png');
  link.click();
}
