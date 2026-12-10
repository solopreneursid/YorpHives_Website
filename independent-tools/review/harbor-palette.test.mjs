import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
const theme=await readFile(new URL('./gallery.css',import.meta.url),'utf8');
const rgb=hex=>hex.slice(0,6).match(/../g).map(ch=>parseInt(ch,16)/255);
const rgbHex=raw=>raw.length===3||raw.length===4?[...raw].map(ch=>ch+ch).join(''):raw;
const luminance=hex=>rgb(rgbHex(hex)).reduce((v,c,i)=>v+(c<=.04045?c/12.92:((c+.055)/1.055)**2.4)*[.2126,.7152,.0722][i],0);
const ratio=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
const color=name=>{const result=theme.match(new RegExp('--'+name+':#([a-f0-9]{3,8})(?:;|})','i'));assert.ok(result,name);return result[1];};
test('logo-led theme keeps text and actions legible on all key surfaces',()=>{
 for(const [label,ink,paper,threshold=4.5] of [
  ['body',color('yhb-ink'),color('yhb-paper')],['subtext',color('yhb-copy'),color('yhb-paper')],
  ['links',color('ga-link'),color('yhb-paper')],['primary action highlight','fff',color('ga-action')],
  ['primary action base','fff',color('ga-action-deep')],['mint hero type',color('ga-pop'),color('ga-hero-lift')],
  ['navigation labels','dcebf0',color('ga-header')],['navigation CTA','082e33','83eacb'],
  ['focus ring',color('ga-focus'),color('yhb-paper'),3]
 ])assert.ok(ratio(ink,paper)>=threshold,label+' contrast: '+ratio(ink,paper).toFixed(2));
});
test('Harbor theme does not use violet for surface, text or control colors',()=>{
 for(const m of theme.matchAll(/#([a-f0-9]{3,8})\b/gi)){
  if(![3,4,6,8].includes(m[1].length))continue;
  const [r,g,b]=rgb(rgbHex(m[1])),max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min;
  if(!delta||delta/max<.055)continue;
  const hue=(60*(max===r?(g-b)/delta:max===g?(b-r)/delta+2:(r-g)/delta+4)+360)%360;
  assert.ok(hue<234||hue>315,'Unexpected violet value '+m[0]);
 }
});
