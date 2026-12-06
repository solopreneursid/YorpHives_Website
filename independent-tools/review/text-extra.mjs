// Bounded line diff; never interpret source text as HTML.
export function lineDiff(a,b){
 const x=a.split(/\r?\n/),y=b.split(/\r?\n/);if(x.length*y.length>1000000||x.length+y.length>4000)throw Error('Diff limited to 4,000 lines and 1 million line pairs.');
 const w=y.length+1,d=new Uint16Array((x.length+1)*w);
 for(let i=x.length-1;i>=0;i--)for(let j=y.length-1;j>=0;j--)d[i*w+j]=x[i]===y[j]?1+d[(i+1)*w+j+1]:Math.max(d[(i+1)*w+j],d[i*w+j+1]);
 let i=0,j=0;const out=[];while(i<x.length||j<y.length){if(i<x.length&&j<y.length&&x[i]===y[j]){out.push('  '+x[i++]);j++;}else if(j<y.length&&(i===x.length||d[i*w+j+1]>d[(i+1)*w+j]))out.push('+ '+y[j++]);else out.push('- '+x[i++]);}return out.join('\n');
}
export function regexMatches(pattern,flags,text){if(!pattern||pattern.length>500||text.length>100000||!/^[gimsu]*$/.test(flags)||new Set(flags).size!==flags.length)throw Error('Invalid pattern, flags or input length.');const r=new RegExp(pattern,flags.includes('g')?flags:flags+'g');const matches=[];for(const m of text.matchAll(r)){matches.push({index:m.index,value:m[0].slice(0,300),groups:m.slice(1,11).map(v=>v===undefined?null:v.slice(0,300))});if(matches.length>=100)break;}return matches;}
