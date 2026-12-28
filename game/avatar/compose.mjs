// 오늘 한 판 · 전신 레이어 / 브라우저 전용 ES 모듈
const make=(w=512,h=w)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
let g,c,rows=[],assets={},D='#180f21',I='#fff4d7',Y='#efae42',G='#ffe19a',R='#cf2839',T='#1b968c',B='#252034',F='#ffd4ac',S='#dc8566';
const p=(d,f,l=2.2,col=D)=>{let a=new Path2D(d);if(f){g.fillStyle=f;g.fill(a)}if(l){g.lineWidth=l;g.strokeStyle=col;g.stroke(a)}};
const e=(x,y,a,b,f,l=0,col=D)=>{g.beginPath();g.ellipse(x,y,a,b,0,0,7);if(f){g.fillStyle=f;g.fill()}if(l){g.strokeStyle=col;g.lineWidth=l;g.stroke()}};
const line=(d,col=D,w=1.6)=>p(d,null,w,col);
function grad(x,y,X,Z,...s){let a=g.createLinearGradient(x,y,X,Z);s.forEach((k,i)=>a.addColorStop(i/(s.length-1),k));return a}
const metal=()=>grad(82,0,171,0,'#774022',Y,G,Y,'#9f4e20');
function jewel(x,y,r=4){e(x,y,r,r,Y,1.4);e(x,y,r*.65,r*.65,T);e(x-1,y-1,r*.28,r*.28,I)}
function flower(x,y,s=1,col=R){for(let i=0;i<5;i++){let a=i*1.257;e(x+Math.cos(a)*s*4,y+Math.sin(a)*s*4,3.5*s,3.5*s,col,s*.8,'#7e2332')}e(x,y,s*2.4,s*2.4,G)}
function start(){c=make();g=c.getContext('2d',{willReadFrequently:true});g.scale(2,2);g.lineJoin='round';g.lineCap='round'}
function save(name,label,part,sex='all'){assets[name]=c;rows.push({name,label,part,sex})}
function fist(x,y){g.save();g.translate(x,y);p('M-8 -4 Q-4 -13 4 -8 Q12 -8 10 2 Q10 8 3 9 Q-7 10 -8 4Z',F);p('M-6 3Q3 8 9 1Q9 10 0 8Z',S,0);line('M-4 -3 Q4 -6 4 0 M7 0L10 0 M6 4L9 4','#a9504a',1.2);g.restore()}
const palettes=[['#142342','#234174','#355e9e','#5284bf','#86b3dc'],['#65192d','#9e2035','#cd3145','#ed5960','#ff977e'],['#432239','#713d33','#9d6045','#c48457','#e9b883'],['#736483','#aea3ab','#ddd6c5','#fff1d1','#fffcf2'],['#141326','#242335','#343448','#464860','#70728a']];
function robe(j,dye=0){
let w=j>=5,k=j%5,armor=k===3,hood=k===4,bag=j===5,skirt=w&&!armor&&!hood,formal=k===2;
let [d,l,m,h,u]=palettes[dye],cloth=grad(77,0,166,0,d,m,h,m,l),trim=formal||armor?Y:I;
let hem=skirt?232:hood?200:armor?214:222;
if(hood||armor)for(let x of [106,142]){p('M'+(x-14)+' 189h28l-3 31 -4 7h-17l-6 -13Z',cloth);line('M'+(x-10)+' 220h19',d,4);line('M'+(x+4)+' 208l-6 6',l,2)}
if(hood)p('M98 157Q75 140 99 134L146 136Q166 134 158 158Z',l);
p('M103 149Q89 145 83 158L67 180L90 194L105 169Z',cloth);
p('M68 176L93 186L89 195L64 186Z',trim,1.8);
p('M148 147Q159 146 163 157L170 156L177 176L157 187L145 179Z',cloth);
p('M165 156L173 153L180 176L171 180Z',trim,1.8);
let edge=skirt?59:hood?91:armor?78:71,end=skirt?188:hood?157:armor?171:172;
p('M104 157L149 157Q152 177 '+end+' '+(hem-6)+'Q125 '+(hem+8)+' '+edge+' '+(hem-6)+'Q95 179 104 157Z',cloth,2.6);
if(!hood){
for(let i=-2;i<=2;i++){let x=123+i*((end-edge)/5.9);p('M'+(123+i*9)+' 179L'+(x-6)+' '+(hem-7)+'l9 2Z',i%2?l:d,0);line('M'+(x+5)+' '+(hem-11)+'l-2 -9',h,1.5)}
line('M'+(edge+5)+' '+(hem-10)+'Q125 '+(hem+3)+' '+(end-5)+' '+(hem-10),trim,2);if(skirt||formal)for(let i=-2;i<=2;i++)flower(124+i*20,hem-12-Math.abs(i)*1.6,.48,G)}
p('M110 138L125 149L139 138L153 146L153 174L158 184Q127 191 91 183L97 148Z',bag?I:cloth);
if(hood){
p('M96 146L115 139L129 152L141 139L155 142Q152 154 128 158Q100 155 96 146Z',h);
line('M115 154v15M138 154v13',I,2);p('M107 176L139 176L148 191Q122 195 99 191Z',l,1.5);line('M105 176l-6 9M140 176l6 9',u,2);
p('M124 166l4 -4 4 4 -4 4Z',G,1)
}else{
p('M111 137L130 152L142 137L148 141L123 168L117 162L124 156L105 142Z',I,1.5);line('M125 156L140 140',d,1.3);
if(armor){
p('M96 151L124 159L152 150L155 178L94 178Z','#30354a');
for(let y of [156,165,185,196])for(let x=94;x<154;x+=12){p('M'+x+' '+y+'h12v8l-6 3 -6 -3Z',x%5===0?h:m,1.1);line('M'+(x+2)+' '+(y+2)+'h7',u,1);e(x+6,y+6,1.2,1.2,Y)}
for(let x of [81,150]){p('M'+(x-4)+' 164q3 -24 21 -17l4 16 -23 5Z',l);line('M'+x+' 161l19 -4',Y,2)}
e(126,163,12,12,metal(),1.8);e(126,163,9,9,d);flower(126,163,.83,G)
}else if(formal){
p('M113 153L142 153L142 176L113 176Z',d,1.6,Y);
line('M116 161q8 1 10 8l9 -13M127 168l10 -4',I,2);e(135,157,2,2,R);
line('M99 149L97 169M151 148L151 169',G,2)
}else if(k===0&&!w){
p('M98 143Q123 152 144 138L155 144Q140 165 99 155Z',R);p('M105 152L88 178L101 183L118 156Z','#ae2934');line('M93 174l9 4',Y,2);
for(let i=0;i<3;i++)e(129,166+i*15,2,2,Y,1)
}
if(!skirt){p('M96 174Q125 179 153 174L155 183Q124 188 94 183Z',armor?'#8c2f28':d);p('M119 176H137V185H119Z',metal(),1.5);jewel(128,180,3.7)}
else{
p('M96 168Q125 174 152 168V176Q123 182 96 175Z',T,1.4);
p('M132 168q-18 -14 -17 -2q0 4 14 6l-16 22 9 -1 11 -20 4 15 7 -4 -9 -13q19 -3 11 -10Z','#147771',1.4);jewel(132,170);
if(bag){line('M149 146L92 189','#452131',6);line('M149 146L92 189','#cf7d3c',3);p('M73 181L99 186L95 207L69 201Z','#98502a');line('M74 189l23 4',Y,2);jewel(85,193)}
}}
if(armor&&w){
p('M93 174Q123 180 156 174L158 183L92 183Z',T);p('M143 181Q165 189 183 182L178 190L185 194Q160 199 143 185Z','#32b29a');jewel(139,181,5);
line('M102 152L120 161M148 151L133 161',G,2);flower(126,163,1.1,'#f6a345')
}
if(hood&&w){
p('M94 145Q99 135 107 143Q121 155 150 139L157 147Q135 166 106 157Z',T);line('M98 144Q124 168 155 143','#88e1b2',1.8);flower(109,167,1.05,'#f2888b');p('M93 193Q120 200 155 193L161 205Q127 214 87 205Z',cloth);line('M94 202Q131 209 157 202',I,2)
}
fist(79,190);fist(180,166)
}

const cache=new Map();
async function load(n){
 if(!cache.has(n)){const img=new Image();img.src=new URL(n+'.png',import.meta.url).href;cache.set(n,img.decode().then(()=>img).catch(err=>{cache.delete(n);throw err}))}
 return cache.get(n);
}
export async function compose(sex,wear,background=true){
 if(!['m','w'].includes(sex)||!Array.isArray(wear)||wear.length!==6||![4,5,5,6,6,10].every((n,i)=>Number.isInteger(wear[i])&&wear[i]>=0&&wear[i]<n))throw new RangeError('선택값 확인');
 const [hair,outfit,color,hat,item,place]=wear;
 const [bg,base,head,clothes,cap,prop]=await Promise.all([background&&load('place-'+place),load(sex+'-base'),load(sex+'-hair-'+hair),!color&&load(sex+'-outfit-'+outfit),hat&&load('hat-'+hat),item&&load('item-'+item)]);
 const canvas=make(),ctx=canvas.getContext('2d');
 if(bg){ctx.drawImage(bg,0,0);ctx.fillStyle='#08091b66';ctx.beginPath();ctx.ellipse(254,445,108,15,0,0,7);ctx.fill();ctx.translate(60,72);ctx.scale(.77,.77)}
 ctx.drawImage(base,0,0);ctx.save();
 if(hat){ctx.beginPath();ctx.rect(0,[0,122,108,108,112,108][hat],512,512);ctx.clip()}
 ctx.drawImage(head,0,0);ctx.restore();
 if(color){start();robe((sex==='w'?5:0)+outfit,color)}
 ctx.drawImage(color?c:clothes,0,0);if(cap)ctx.drawImage(cap,0,0);if(prop)ctx.drawImage(prop,0,0);
 return canvas
}