'use strict';
// Premium 3D photo card + quote. Adds to the show without editing drone-show.js.
const QUOTE=['Happy New Year 2027','New year, new hopes, new dreams. Keep shining!'];
let amount=0,pointer=0,card=null,cardFor=null;
addEventListener('pointermove',e=>{pointer=e.clientX/innerWidth*2-1});

// drones fade away as the real photo appears
const baseDot=dot;
dot=(o,x,y,a,col,core)=>baseDot(o,x,y,a*(1-amount),col,core);

// the original photo, untouched, with rounded corners
function makeCard(){
  const k=min(1,1400/max(img.width,img.height)),c=canvas(round(img.width*k),round(img.height*k)),g=c.getContext('2d');
  g.imageSmoothingQuality='high';const r=c.width*.045;
  g.beginPath();g.moveTo(r,0);g.arcTo(c.width,0,c.width,c.height,r);g.arcTo(c.width,c.height,0,c.height,r);g.arcTo(0,c.height,0,0,r);g.arcTo(0,0,c.width,0,r);g.clip();
  g.drawImage(img,0,0,c.width,c.height);return c;
}
function draw3d(t){
  if(cardFor!==img){card=makeCard();cardFor=img}
  const top=max(100,box.y),bottom=H-(name?140:105);let h=max(120,bottom-top),w=h*card.width/card.height;if(w>W*.78){h*=W*.78/w;w=W*.78}
  const cx=W/2,cy=(top+bottom)/2+sin(t*1.4)*5,turn=.32*sin(t*.75)+.25*pointer,D=max(w,h)*2.4,grow=.85+.15*amount;
  const at=(u,depth=0)=>{const x=u*w*cos(turn)-depth*sin(turn),z=u*w*sin(turn)+depth*cos(turn),k=D/(D+z)*grow;return [cx+x*k,h*k/2]};
  const path=(depth,pad=0)=>{const [a,p]=at(-.5,depth),[b,q]=at(.5,depth);ctx.beginPath();ctx.moveTo(a-pad,cy-p-pad);ctx.lineTo(b+pad,cy-q-pad);ctx.lineTo(b+pad,cy+q+pad);ctx.lineTo(a-pad,cy+p+pad);ctx.closePath();return [a,b]};
  const strips=()=>{const n=56;for(let i=0;i<n;i++){const [x0,h0]=at(i/n-.5),[x1,h1]=at((i+1)/n-.5),X=round(x0*DPR)/DPR,hh=(h0+h1)/2;
    ctx.drawImage(card,i*card.width/n,0,card.width/n,card.height,X,cy-hh,round(x1*DPR)/DPR-X,hh*2)}};
  ctx.save();ctx.globalAlpha=amount;
  // soft coloured glow and drop shadow
  ctx.shadowColor=`hsla(${265+45*sin(t*.6)},100%,62%,.85)`;ctx.shadowBlur=60;ctx.shadowOffsetY=16;ctx.fillStyle='#151022';path(14);ctx.fill();ctx.shadowColor='transparent';
  // thickness: stacked layers behind the photo
  for(let d=14;d>0;d-=2){path(d);ctx.fillStyle=`rgb(${210-d*9},${180-d*8},${120-d*5})`;ctx.fill()}
  strips();
  // fading reflection underneath
  ctx.save();ctx.globalAlpha=amount*.16;const [,hm]=at(0),floor2=cy+hm+10;ctx.beginPath();ctx.rect(0,floor2,W,h*.16);ctx.clip();ctx.translate(0,cy+floor2+hm);ctx.scale(1,-1);ctx.translate(0,0);strips();ctx.restore();
  // metallic edge
  const [a,b]=path(0),gold=ctx.createLinearGradient(a,cy-h/2,b,cy+h/2);
  ['#fff4c2','#b8862b','#fff9dd','#9a6a14','#ffe9a0'].forEach((c,i)=>gold.addColorStop(i/4,c));
  ctx.strokeStyle=gold;ctx.lineWidth=3;ctx.stroke();ctx.clip();
  // glass shine that moves as the card turns
  const sx=cx-turn*w*1.8+w*.15,shine=ctx.createLinearGradient(sx-w*.25,cy-h*.2,sx+w*.25,cy+h*.2);
  shine.addColorStop(0,'rgba(255,255,255,0)');shine.addColorStop(.5,'rgba(255,255,255,.13)');shine.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=shine;ctx.fillRect(a,cy-h,b-a,h*2);ctx.restore();
  // Floating neon orbit particles around the holographic photo.
  ctx.save();ctx.globalCompositeOperation='lighter';
  for(let i=0;i<28;i++){
    const phase=t*.55+i*TAU/28,rx=w*.64+12*sin(i*1.7),ry=h*.58;
    const x=cx+cos(phase)*rx,y=cy+sin(phase)*ry;
    const hue=(190+i*7+t*28)%360,alpha=.25+.65*(.5+.5*sin(t*2+i));
    ctx.globalAlpha=amount*alpha;ctx.fillStyle=`hsl(${hue},100%,70%)`;
    ctx.shadowColor=`hsl(${hue},100%,65%)`;ctx.shadowBlur=0;
    ctx.beginPath();ctx.arc(x,y,1.2+(i%4)*.45,0,TAU);ctx.fill();
  }
  // Thin luminous elliptical rings sell the 3D depth.
  ctx.globalAlpha=amount*.35;ctx.shadowBlur=0;ctx.shadowColor='#65dfff';
  ctx.strokeStyle='rgba(100,220,255,.42)';ctx.lineWidth=1.1;
  ctx.beginPath();ctx.ellipse(cx,cy,w*.61,h*.57,-.12+sin(t*.4)*.08,0,TAU);ctx.stroke();
  ctx.strokeStyle='rgba(255,120,220,.3)';ctx.beginPath();
  ctx.ellipse(cx,cy,w*.67,h*.63,.18+cos(t*.35)*.07,0,TAU);ctx.stroke();
  ctx.restore();
}
function lights(t,front){
  ctx.save();ctx.globalCompositeOperation='lighter';
  for(let i=0;i<44;i++){const g=i*2.4+t*.6,z=sin(g);if((z>0)!==front)continue;
    const x=W/2+cos(g)*box.w*(.72+.1*sin(i)),y=box.y+box.h*((i*.137)%1)+z*14;
    ctx.fillStyle=`hsl(${i*33+t*40},100%,70%)`;
    for(const [r,a] of [[2+2*(z+1),.16],[.8+(z+1)*.7,.9]]){ctx.globalAlpha=amount*a;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill()}}
  ctx.restore();
}
function quote(t){
  const y=max(46,box.y*.55);
  ctx.save();ctx.textAlign='center';ctx.shadowColor='#ff9d3c';ctx.shadowBlur=14;ctx.globalAlpha=ss(t/1.5)*(1-ss((t-25.5)/1.2));
  const line=(text,yy,size,font,col)=>{ctx.font=font.replace('#',size);const w=ctx.measureText(text).width;if(w>W*.92)ctx.font=font.replace('#',size*W*.92/w);ctx.fillStyle=col;ctx.fillText(text,W/2,yy)};
  line(QUOTE[0],y-14,min(34,W*.08),'700 #px Georgia,serif','#ffd97a');
  line(QUOTE[1],y+14,min(19,W*.045),'italic #px Georgia,serif','#fff');
  if(name&&amount>0){ctx.globalAlpha=amount;line('— '+name+' —',H-112,min(28,W*.065),'700 #px Georgia,serif','#ffd97a')}
  ctx.restore();
}
const baseDrawDrones=drawDrones;
drawDrones=(t,T)=>{
  if(!img||!face||!box){amount=0;return baseDrawDrones(t,T)}
  amount=ss((t-8.3)/1.2)*(1-ss((t-18.1)/1.2));
  if(amount>0){lights(t,false);draw3d(t)}
  baseDrawDrones(t,T);
  if(amount>0)lights(t,true);
  quote(t);
};

/* ---------- the name is compulsory ---------- */
function needName(){
  if(name)return false;
  const box=$('who');box.placeholder='Please enter your name first';box.style.borderColor='#ff6b6b';box.focus();return true;
}
const choose=()=>{if(!needName())$('file').click()};
$('pick').onclick=choose;ACT.photo[2]=choose;
const baseLoad=load;
load=src=>{if(needName()){$('hello').hidden=false;return}baseLoad(src)};
const baseSetName=setName;
setName=v=>{if(P&&!v.trim()){alert('A name is required.');return}baseSetName(v);if(name)$('who').style.borderColor=''};
