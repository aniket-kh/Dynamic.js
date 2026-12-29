'use strict';
const $=id=>document.getElementById(id), cv=$('c'), Q=new URLSearchParams(location.search);
const {min,max,sin,cos,sqrt,abs,round,floor,ceil,hypot,PI}=Math, TAU=PI*2, rnd=(a=0,b=1)=>a+Math.random()*(b-a);
const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v, ss=x=>{x=clamp(x);return x*x*x*(x*(6*x-15)+10)}, step=x=>{x=clamp(x);return x*x*(3-2*x)};
const store={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}}};
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const pct=(a,p)=>{if(!a.length)return 0;a=Float32Array.from(a).sort();return a[min(a.length-1,floor(a.length*p))]};
const lum=(r,g,b)=>(.299*r+.587*g+.114*b)/255;
let ctx=cv.getContext('2d'),W,H,DPR,hor,sky,city,img=null,P=null,drones=[],lids=[],box=null,face=null,skinCol='#c98';
let name=(Q.get('name')??store.get('droneName')??'').trim().slice(0,24), start=performance.now(), offset=0;

/* ---------- skyline, drawn once ---------- */
function buildCity(){
  city=canvas(W*DPR,H*DPR);const g=city.getContext('2d');g.scale(DPR,DPR);hor=H*.965;
  const glow=g.createLinearGradient(0,H*.8,0,hor);glow.addColorStop(0,'rgba(70,35,90,0)');glow.addColorStop(1,'rgba(90,45,80,.45)');
  g.fillStyle=glow;g.fillRect(0,H*.8,W,hor-H*.8);
  for(let x=0;x<W;){
    const w=(18+rnd()*55)*clamp(W/1100,.45,1),h=H*(.03+rnd()*rnd()*(W>H?.1:.07));
    g.fillStyle='#030306';g.fillRect(x,hor-h,w+.5,h);
    if(rnd()<.12)g.fillRect(x+w/2,hor-h-H*.025,2,H*.025);
    for(let wx=x+2;wx<x+w-3;wx+=6)for(let wy=hor-h+3;wy<hor-3;wy+=7)if(rnd()<.06){g.fillStyle=`rgba(255,${rnd(190,240)|0},120,${rnd(.25,.6)})`;g.fillRect(wx,wy,2,2)}
    x+=w;
  }
  g.fillStyle='#000';g.fillRect(0,hor,W,H-hor);
}

/* ---------- reading the photo ---------- */
function read(src,cx=0,cy=0,cw=src.width,ch=src.height){
  const w=360,h=max(1,round(360*ch/cw)),g=canvas(w,h).getContext('2d');g.drawImage(src,cx,cy,cw,ch,0,0,w,h);
  return {w,h,d:g.getImageData(0,0,w,h).data};
}
// Remove the background: k-means on the border colours, then flood fill from the edges
function segment({w,h,d},oval){
  const S=[];for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;if(d[i+3]>=128&&(y<3||(y<h*.62&&(x<3||x>=w-3))))S.push([d[i],d[i+1],d[i+2]])}
  const dist=(a,b)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]),near=(p,C)=>{let k=0,m=1e9;C.forEach((c,j)=>{const v=dist(p,c);if(v<m){m=v;k=j}});return [k,m]};
  let C=S.length?[0,1,2,3].map(k=>S[floor((k+.5)*S.length/4)]):[],n=[];
  for(let it=0;it<10&&S.length;it++){const sum=C.map(()=>[0,0,0,0]);for(const p of S){const s=sum[near(p,C)[0]];s[0]+=p[0];s[1]+=p[1];s[2]+=p[2];s[3]++}
    n=sum.map(s=>s[3]);C=sum.map((s,k)=>s[3]?[s[0]/s[3],s[1]/s[3],s[2]/s[3]]:C[k])}
  C=C.filter((c,k)=>n[k]>=S.length*.1);
  const tol=clamp(pct(S.map(p=>near(p,C)[1]),.85)*1.6+16,24,72),bg=new Uint8Array(w*h),q=[];
  const visit=(x,y)=>{if(x<0||y<0||x>=w||y>=h)return;const p=y*w+x,i=p*4;if(bg[p])return;
    if(d[i+3]>=128){if(((x-oval.x)/oval.rx)**2+((y-oval.y)/oval.ry)**2<1)return;if(near([d[i],d[i+1],d[i+2]],C)[1]>=tol)return}
    bg[p]=1;q.push(p)};
  for(let x=0;x<w;x++){visit(x,0);visit(x,h-1)}for(let y=0;y<h;y++){visit(0,y);visit(w-1,y)}
  while(q.length){const p=q.pop(),x=p%w,y=p/w|0;visit(x+1,y);visit(x-1,y);visit(x,y+1);visit(x,y-1)}
  const m=new Uint8Array(w*h);for(let p=0;p<w*h;p++)m[p]=!bg[p]&&d[p*4+3]>=128;
  const big=blobs(m,w,h).sort((a,b)=>b.length-a.length)[0]||[],out=new Uint8Array(w*h);for(const p of big)out[p]=1;
  return {m:out,ok:big.length>w*h*.05&&big.length<w*h*.92};
}
function blobs(m,w,h){
  const seen=new Uint8Array(w*h),all=[];
  for(let s=0;s<w*h;s++){if(!m[s]||seen[s])continue;const b=[s];seen[s]=1;
    for(let k=0;k<b.length;k++){const p=b[k],x=p%w;for(const n of [x?p-1:-1,x<w-1?p+1:-1,p-w,p+w])if(n>=0&&n<w*h&&m[n]&&!seen[n]){seen[n]=1;b.push(n)}}
    all.push(b)}
  return all;
}
function findFace({w,h,d},m){
  const skin=new Uint8Array(w*h),L=[],sk=[];let chroma=0,cnt=0,top=h,bot=0;
  for(let p=0;p<w*h;p++){if(!m[p])continue;const r=d[p*4],g=d[p*4+1],b=d[p*4+2],Y=.299*r+.587*g+.114*b,cb=128-.1687*r-.3313*g+.5*b,cr=128+.5*r-.4187*g-.0813*b,y=p/w|0;
    chroma+=max(r,g,b)-min(r,g,b);cnt++;top=min(top,y);bot=max(bot,y);
    if(Y>30&&cr>136&&cr<178&&cb>80&&cb<132&&r>b){skin[p]=1;sk.push(Y/255)}}
  const grey=chroma/max(1,cnt)<16;
  for(let p=0;p<w*h;p++)if(grey&&m[p]&&(p/w|0)<top+(bot-top)*.7)L.push(lum(d[p*4],d[p*4+1],d[p*4+2]));
  const cut=grey?pct(L,.62):pct(sk,.9)*.55,c=new Uint8Array(w*h);
  for(let p=0;p<w*h;p++){const v=lum(d[p*4],d[p*4+1],d[p*4+2]);c[p]=grey?m[p]&&v>cut&&(p/w|0)<top+(bot-top)*.7:skin[p]&&v>cut}
  let best=null,score=0;
  for(const b of blobs(c,w,h)){if(b.length<max(30,w*h*.0004))continue;let x0=w,x1=0,y0=h,y1=0,sx=0;
    for(const p of b){const x=p%w,y=p/w|0;x0=min(x0,x);x1=max(x1,x);y0=min(y0,y);y1=max(y1,y);sx+=x}
    const bw=x1-x0+1,bh=y1-y0+1,a=bh/bw,f=b.length/(bw*bh),edge=!x0||!y0||x1==w-1||y1==h-1;
    const s=sqrt(b.length)*(a>=.7&&a<=3?1:.35)*(f>.4?1:f>.25?.6:.3)*(edge?.12:1)*(b.length>w*h*.25?.1:1)
      *(1-.7*clamp(abs(sx/b.length-w/2)/(w/2)))*(1-.7*clamp((y0-top)/max(1,bot-top)));
    if(s>score){score=s;best={b,y0,bh}}}
  if(!best)return {x:w/2,y:h*.42,w:w*.26,h:w*.34,rx:w*.138,ry:w*.18};
  const rows=new Map();for(const p of best.b){const y=p/w|0;if(y<best.y0+best.bh*.45){const r=rows.get(y)||[0,0];r[0]++;r[1]+=p%w;rows.set(y,r)}}
  const R=[...rows.values()],fw=pct(R.map(r=>r[0]),.7),fh=fw*1.32,x=R.reduce((s,r)=>s+r[1],0)/R.reduce((s,r)=>s+r[0],0);
  return {x,y:best.y0-fw*.08+fh/2,w:fw,h:fh,rx:fw/2*1.06,ry:fh/2*1.06};
}
function analyse(src){
  const run=ph=>{const {w,h}=ph;let s=segment(ph,{x:w*.5,y:h*.42,rx:w*.13,ry:h*.18}),f=findFace(ph,s.m);
    s=segment(ph,{x:f.x,y:f.y,rx:f.rx*1.2,ry:f.ry*1.2});f=findFace(ph,s.m);
    if(!s.ok){s.m=new Uint8Array(w*h);for(let p=0;p<w*h;p++){const x=p%w,y=p/w|0;s.m[p]=((x-f.x)/f.w)**2+((y-f.y)/(f.h*.75))**2<1||((x-f.x)/(f.w*1.7))**2+((y-f.y-f.h*1.25)/(f.h*.8))**2<1}}
    return {...ph,m:s.m,f}};
  let a=run(read(src));
  if(a.f.h<a.h*.24&&a.f.w<a.w*.26){const k=src.width/a.w,f=a.f,x=max(0,(f.x-1.8*f.w)*k),y=max(0,(f.y-f.h*1.25)*k);
    a=run(read(src,x,y,min(src.width-x,3.6*f.w*k),min(src.height-y,3.3*f.h*k)))}
  // Exposure fix, skin map and curved bust bottom
  const {w,h,d,m,f}=a,n=w*h,L=new Float32Array(n),all=[],fl=[];
  const inFace=(x,y,k=1)=>((x-f.x)/(f.rx*k))**2+((y-f.y)/(f.ry*k))**2<1;
  for(let p=0;p<n;p++){L[p]=lum(d[p*4],d[p*4+1],d[p*4+2]);if(m[p])all.push(L[p])}
  const lo=pct(all,.02),hi=max(lo+.05,pct(all,.985)),st=v=>clamp((v-lo)/(hi-lo));
  for(let p=0;p<n;p++)if(m[p]&&inFace(p%w,p/w|0))fl.push(st(L[p]));
  const gam=Math.log(.66)/Math.log(clamp(pct(fl,.6),.05,.95));
  for(let p=0;p<n;p++){const v=st(L[p])**gam,k=v/max(L[p],.004);for(let c=0;c<3;c++)d[p*4+c]=d[p*4+c]*k;L[p]=lum(d[p*4],d[p*4+1],d[p*4+2])}
  const av=[0,0,0];let c=0;for(let p=0;p<n;p++)if(m[p]&&inFace(p%w,p/w|0,.5)){for(let i=0;i<3;i++)av[i]+=d[p*4+i];c++}
  for(let i=0;i<3;i++)av[i]/=c||1;
  const FL=max(.3,lum(...av)),skin=new Uint8Array(n),bust=new Uint8Array(n);
  for(let p=0;p<n;p++){const x=p%w,y=p/w|0;skin[p]=hypot(d[p*4]-av[0],d[p*4+1]-av[1],d[p*4+2]-av[2])<62&&L[p]>.6*FL;
    bust[p]=m[p]&&y<h*.985-h*.06*((x-f.x)/(w/2))**2}
  return {w,h,d,m,f,L,FL,av,skin,bust,inFace};
}

/* ---------- placing the drones ---------- */
const FONT={};
`A:062046,.743.34|B:0600304142330 3,33444536 06|C:4130100105163645|D:00062.5644.541.52.5000|E:40000646,0333|F:400006,0333|G:413010010516364543.52.53.5|H:0006,4046,0343|I:1030,2026,1636|J:4045361605|K:0006,4003.5,1.32.646|L:000646|M:0600234046|N:06004640|O:103041453616050110|P:0600304142330 3|Q:103041453616050110,2.54.546|R:0600304142330 3,2346|S:413010010213334445361605|T:0040,2026|U:000516364540|V:002640|W:0016233640|X:0046,4006|Y:002340,2326|Z:00400646|0:103041453616050110|1:112026,1636|2:01103041420646|3:0110304142331.53,3344453616 05|4:36300444|5:400003334445360 6|6:4 .53010010516364544330 3|7:00401.56|8:130201103041423313040516364544 33|9:431302011030414536 16|-:1333|!:2024.2,2626|.:2626|♥:260301102130414326`
.split('|').forEach(e=>{FONT[e[0]]=e.slice(2).split(',').map(s=>(s.match(/\.\d|\d(\.\d)?/g)||[]).map(Number))});
function hash(cell){const M=new Map();return {
  free(x,y,r){const n=ceil(r/cell),i=floor(x/cell),j=floor(y/cell);for(let a=i-n;a<=i+n;a++)for(let b=j-n;b<=j+n;b++)for(const p of M.get(a+','+b)||[])if(hypot(p[0]-x,p[1]-y)<r)return false;return true},
  add(x,y){const k=floor(x/cell)+','+floor(y/cell);(M.get(k)||M.set(k,[]).get(k)).push([x,y])}}}
const css=c=>`rgb(${c.map(v=>clamp(v,0,255)|0)})`, white=c=>css(c.map(v=>v*.3+255*.7));

function build(){
  drones=[];lids=[];face=box=null;if(!P)return;
  const {w:AW,h:AH,d,m,f,L,FL,av,skin,bust,inFace}=P;
  let textH=name?min(H*.06,W*.1):0;const gap=name?H*.02:0,room=hor-H*(W>H?.14:.11),sc=min(W*.9/AW,(room-textH-gap)/AH);
  const pw=AW*sc,ph=AH*sc,spare=room-ph-gap-textH,top=max(H*.025,W>H?spare-H*.04:spare*.45),left=(W-pw)/2;
  let area=0;for(let p=0;p<AW*AH;p++)if(bust[p]&&(skin[p]||inFace(p%AW,p/AW|0)))area++;
  const sp=max(5,sqrt(area*sc*sc/(2400*.62*clamp(pw/900,.6,1)))),rad=max(1,round(sp/sc*.4)),R=max(1.4,sp*.2),grid=hash(sp);
  const patch=(x,y)=>{let r=0,g=0,b=0,n=0,dk=0,sk=0,wh=0;for(let v=-rad;v<=rad;v++)for(let u=-rad;u<=rad;u++){const X=round(x)+u,Y=round(y)+v;if(X<0||Y<0||X>=AW||Y>=AH)continue;const p=Y*AW+X;if(!m[p])continue;
      const R0=d[p*4],G=d[p*4+1],B=d[p*4+2];r+=R0;g+=G;b+=B;n++;dk+=L[p]<FL*.38;sk+=skin[p];wh+=L[p]>FL*.85&&max(R0,G,B)-min(R0,G,B)<50}
    n=n||1;return {r:r/n,g:g/n,b:b/n,dk:dk/n,sk:sk/n,wh:wh/n,L:lum(r/n,g/n,b/n)}};
  const tone=(q,isSkin)=>{let c=[q.r*1.35+30,q.g*1.35+20,q.b*1.35+25];const mu=(c[0]+c[1]+c[2])/3;c=c.map(v=>max(0,mu+(v-mu)*1.45));const k=255/max(1,...c);
    return c.map(v=>isSkin?v*k*min(1,.5+.7*q.L**.9):v*k*.62+255*.3)};
  const put=(x,y,c,o={})=>{const o2={x,y,col:css(c),core:white(c),R,d:rnd(0,.22),a:1,sway:0,side:0,eye:0,...o};drones.push(o2);return o2};
  const add=(ax,ay,q,isSkin)=>{const x=left+ax*sc,y=top+ay*sc;grid.add(x,y);
    const fx=inFace(ax,ay),o={a:.12+.88*step((AH*.985-ay)/(AH*.2))};
    if(!fx&&q.L<FL*.8){o.sway=clamp((ay-(f.y-f.h/2))/(AH-(f.y-f.h/2)))*step((hypot((ax-f.x)/f.rx,(ay-f.y)/f.ry)-1)/.6);o.side=ax<f.x?-1:1}
    const up=(ay-(f.y-f.h/2))/f.h;if(fx&&up>.12&&up<.5&&q.dk>.08&&q.wh>.05)o.eye=1;
    put(x,y,tone(q,isSkin),o)};
  // 1) silhouette along the real edge
  for(let y=1;y<AH-1;y++)for(let x=1;x<AW-1;x++){const p=y*AW+x;if(!bust[p]||(m[p-1]&&m[p+1]&&m[p-AW]&&m[p+AW])||!grid.free(left+x*sc,top+y*sc,.92*sp))continue;
    let ix=0,iy=0;for(let v=-4;v<=4;v++)for(let u=-4;u<=4;u++)if(m[(y+v)*AW+x+u]){ix+=u;iy+=v}const l=hypot(ix,iy)||1;
    add(x,y,patch(x+ix/l*2.2*rad,y+iy/l*2.2*rad),inFace(x,y)||skin[p])}
  // integral image for the 17x17 local average
  const I=new Float64Array((AW+1)*(AH+1)),W1=AW+1;for(let y=0;y<AH;y++)for(let x=0,s=0;x<AW;x++){s+=L[y*AW+x];I[(y+1)*W1+x+1]=I[y*W1+x+1]+s}
  const local=(x,y)=>{const a=max(0,x-8),b=min(AW,x+9),c=max(0,y-8),e=min(AH,y+9);return (I[e*W1+b]-I[c*W1+b]-I[e*W1+a]+I[c*W1+a])/((b-a)*(e-c))};
  // 2) skin fill on a hex grid; dark features stay as gaps
  for(let j=0,y=top;y<top+ph;j++,y+=sp*.866)for(let x=left+(j%2)*sp/2;x<left+pw;x+=sp){
    const ax=(x-left)/sc,ay=(y-top)/sc,X=clamp(round(ax),0,AW-1),Y=clamp(round(ay),0,AH-1);if(!bust[Y*AW+X])continue;
    const q=patch(ax,ay),fx=inFace(ax,ay);if(!(fx||q.sk>.5))continue;
    if(fx){const mx=max(q.r,q.g,q.b),mn=min(q.r,q.g,q.b),hue=mx==q.r?(60*(q.g-q.b)/(mx-mn||1)+360)%360:100;
      const lips=(hue<15||hue>335)&&(mx-mn)/(mx||1)>.3;
      if(q.L<FL*.6||((q.dk>.3||q.L<.8*local(X,Y))&&!lips)){const up=(ay-(f.y-f.h/2))/f.h;
        if(up>.12&&up<.5&&q.dk>.08&&q.wh>.05)lids.push({x,y,col:css(av),core:white(av),R});continue}}
    if(grid.free(x,y,.62*sp))add(ax,ay,q,true)}
  // 3) hair and clothes as lines of strongest edges
  const B=new Float32Array(AW*AH);for(let y=1;y<AH-1;y++)for(let x=1;x<AW-1;x++){let s=0;for(let v=-1;v<2;v++)for(let u=-1;u<2;u++)s+=L[(y+v)*AW+x+u];B[y*AW+x]=s/9}
  const E=[];for(let y=2;y<AH-2;y++)for(let x=2;x<AW-2;x++){const p=y*AW+x;if(bust[p]&&!skin[p]&&!inFace(x,y))E.push([hypot(B[p+1]-B[p-1],B[p+AW]-B[p-AW]),x,y])}
  E.sort((a,b)=>b[0]-a[0]);for(let i=0;i<E.length*.38;i++){const [,x,y]=E[i];if(grid.free(left+x*sc,top+y*sc,.98*sp))add(x,y,patch(x,y),false)}
  skinCol=css(tone({r:av[0],g:av[1],b:av[2],L:lum(...av)},true));for(const l of lids){l.col=skinCol}
  // Name in single-stroke drone letters
  let bw=pw;
  if(name){const t=[...name.toUpperCase()].slice(0,24),units=t.length*5.6-1.6,u=min(textH/6,W*.82/units),g=hash(u),ty=top+ph+gap;textH=u*6;bw=max(pw,units*u);
    t.forEach((ch,i)=>{for(const line of FONT[ch]||[]){const x0=(W-units*u)/2+i*5.6*u;
      for(let k=0;k<max(2,line.length)-1&&line.length>1;k+=1){const s=k*2;if(s+3>=line.length)break;
        const [a,b,c,e]=line.slice(s,s+4),len=hypot(c-a,e-b),n=max(1,round(len/.78));
        for(let j=0;j<=n;j++){const x=x0+(a+(c-a)*j/n)*u,y=ty+(b+(e-b)*j/n)*u;if(g.free(x,y,.7*.78*u)){g.add(x,y);put(x,y,[255,196,140],{R:max(1.4,u*.22)})}}}}})}
  box={x:(W-bw)/2,y:top,w:bw,h:ph+gap+textH};
  face={x:left+f.x*sc,y:top+f.y*sc,rx:f.rx*sc,ry:f.ry*sc,h:f.h*sc,bottom:top+(f.y+f.h/2)*sc,ph,top0:(f.y-f.h/2)*sc+top};
  // Launch rows and globe points
  const N=drones.length,cols=ceil(N/10);
  [...drones].sort((a,b)=>a.x-b.x).forEach((o,i)=>{o.lx=W*.06+floor(i/10)/cols*W*.88;o.ly=H*(.975+(i%10)*.0016)});
  const pts=Array.from({length:N},(_,i)=>{const y=-1+2*(i+.5)/N,r=sqrt(1-y*y),a=i*2.39996;return {x:r*cos(a),y,z:r*sin(a)}});
  const byY=[...drones].sort((a,b)=>a.y-b.y),bands=max(1,round(sqrt(N)/1.4));
  for(let k=0;k<bands;k++){const i=floor(k*N/bands),j=floor((k+1)*N/bands),A=byY.slice(i,j).sort((a,b)=>a.x-b.x),S=pts.slice(i,j).sort((a,b)=>a.x-b.x);A.forEach((o,n)=>o.g=S[n])}
}

/* ---------- fireworks and sound ---------- */
let rockets=[],sparks=[],flashes=[],next=1,sound=false,AC,master,noise,wantSound=store.get('droneSound')==='1';
function node(type,opts){const n=AC[type]();for(const k in opts){if(n[k]&&n[k].value!==undefined)n[k].value=opts[k];else n[k]=opts[k]}return n}
function play(x,when,dur,gain,filter,f0,f1,osc){
  const t=AC.currentTime+when,s=osc?node('createOscillator',{type:'sine'}):node('createBufferSource',{buffer:noise,loop:true}),g=AC.createGain(),pan=node('createStereoPanner',{pan:clamp(x/W*2-1,-1,1)});
  let out=s,freq=s.frequency;if(!osc){const q=node('createBiquadFilter',{type:filter});s.connect(q);out=q;freq=q.frequency}
  freq.setValueAtTime(f0,t);freq.exponentialRampToValueAtTime(f1,t+dur);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(gain,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  out.connect(g).connect(pan).connect(master);s.start(t);s.stop(t+dur+.05);
}
function setSound(on){
  sound=on;wantSound=false;store.set('droneSound',on?'1':'0');
  if(on&&!AC){AC=new (window.AudioContext||window.webkitAudioContext)();master=node('createGain',{gain:.7});master.connect(node('createDynamicsCompressor',{threshold:-16,ratio:6})).connect(AC.destination);
    noise=AC.createBuffer(1,AC.sampleRate*2,AC.sampleRate);const a=noise.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=rnd(-1,1)}
  if(AC)on?AC.resume():AC.suspend();icons();
}
function launch(){
  let x,y;const pad=min(W,H)*.1;
  for(let i=0;i<30;i++){x=W*rnd(.04,.96);y=hor*rnd(.08,.8);if(!box||x<box.x-pad||x>box.x+box.w+pad||y<box.y-pad||y>box.y+box.h+pad)break}
  const T=rnd(.9,1.5);rockets.push({x0:x+rnd(-30,30),x,y,t:0,T});
  if(sound){if(rnd()<.55)play(x,0,T,.035,0,rnd(700,1000),rnd(1800,2700),true);play(x,0,T,.05,'bandpass',2500,5000)}
}
function burst(x,y,quiet){
  const ring=rnd()<.3,willow=rnd()<.18,hues=[[0,30],[45,55],[120,160],[190,210],[280,320],[330,350]][rnd(0,6)|0],v=min(W,H)*rnd(.2,.32);
  for(let i=rnd(110,190)|0;i--;){const a=rnd(0,TAU),s=ring?v:v*sqrt(rnd(.04,1));
    sparks.push({x,y,vx:cos(a)*s,vy:sin(a)*s,life:0,max:willow?rnd(2.6,3.6):rnd(1.3,2.2),drag:willow?1.6:1.1,col:willow?'rgb(255,200,120)':`hsl(${rnd(...hues)},100%,64%)`})}
  flashes.push({x,y,t:0});
  if(sound&&!quiet){const far=rnd(),w=.04+.18*far,k=1-.5*far;
    play(x,w,.45,.5*k,0,95,38,true);play(x,w,rnd(1.2,2),.3*k,'lowpass',1200,160);play(x,w,.12,.25*k,'highpass',2000,2000);
    if(willow||rnd()<.35)for(let i=rnd(26,56)|0;i--;)play(x,w+(willow?1.4:.8)+rnd(0,1.1),rnd(.012,.032),.1*k,'highpass',3000,3000)}
}
function stepFire(dt,t){
  if((next-=dt)<=0){launch();const busy=P&&t>=6&&t<=20;if(busy&&rnd()<.3)launch();next=busy?rnd(.3,.8):rnd(.9,2.2)}
  rockets=rockets.filter(r=>(r.t+=dt)<r.T||(burst(r.x,r.y),false));
  sparks=sparks.filter(s=>{const k=Math.exp(-s.drag*dt);s.vx*=k;s.vy=s.vy*k+H*.09*dt;s.x+=s.vx*dt;s.y+=s.vy*dt;return (s.life+=dt)<s.max});
  flashes=flashes.filter(f=>(f.t+=dt)<.6);
}
function drawFire(){
  ctx.save();if(face){ctx.beginPath();ctx.rect(0,0,W,H);ctx.ellipse(face.x,face.y,face.rx,face.ry,0,0,TAU);ctx.clip('evenodd')}
  ctx.globalCompositeOperation='lighter';ctx.lineCap='round';
  for(const f of flashes){const r=min(W,H)*.32,g=ctx.createRadialGradient(f.x,f.y,0,f.x,f.y,r);g.addColorStop(0,`rgba(255,210,170,${.22*(1-f.t/.6)})`);g.addColorStop(1,'rgba(255,210,170,0)');ctx.fillStyle=g;ctx.fillRect(f.x-r,f.y-r,r*2,r*2)}
  const line=(x,y,X,Y)=>{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke()};
  ctx.lineWidth=2;ctx.strokeStyle='rgba(255,220,180,.8)';
  for(const r of rockets){const at=u=>{const e=1-(1-clamp(u))**2;return [r.x0+(r.x-r.x0)*e,hor+(r.y-hor)*e]};line(...at(r.t/r.T-.06),...at(r.t/r.T))}
  ctx.lineWidth=1.8;
  for(const s of sparks){const k=s.life/s.max;ctx.globalAlpha=(1-k)**1.5*(k>.6?.6+.4*sin(40*s.life):1);ctx.strokeStyle=s.col;line(s.x-s.vx*.07,s.y-s.vy*.07,s.x,s.y)}
  ctx.restore();
}

/* ---------- the 27 s show ---------- */
function dot(o,x,y,a,col=o.col,core=o.core){
  if(a<=.01)return;ctx.globalAlpha=min(1,a);ctx.fillStyle=col;ctx.beginPath();ctx.arc(x,y,o.R,0,TAU);ctx.fill();
  ctx.fillStyle=core;ctx.beginPath();ctx.arc(x,y,o.R*.58,0,TAU);ctx.fill();
}
function drawDrones(t,T){
  if(!drones.length)return;
  const rot=TAU*(ss((t-1.5)/6.5)+ss((t-19.6)/6.5)),C=cos(rot),S=sin(rot),gx=box.x+box.w/2,gy=box.y+box.h*.47,GR=.4*min(box.w,box.h);
  const fade=1-ss(t-26),br=1+.007*sin(TAU*t/4.8),lift=-.003*face.ph*sin(TAU*t/4.8);
  let blink=0;for(const b of [1.2,5.1,5.45,9.6,13.4]){const u=(T%15.5-b)/.26;if(u>0&&u<1)blink=sin(PI*u)**.7}
  for(const o of drones){
    const q=(a,b)=>ss(((t-a)/(b-a)-o.d)/(1-o.d));
    const x1=o.g.x*C+o.g.z*S,z=o.g.z*C-o.g.x*S,k=1.25/(1.6-z*.5),Gx=gx+x1*GR*k,Gy=gy+o.g.y*GR*k,gb=.35+.65*(z+1)/2;
    let x,y,a,p=0;
    if(t<4.8){const u=q(1.2,4),on=.5*ss((t-o.d*2.5)/.5);x=o.lx+(Gx-o.lx)*u;y=o.ly+(Gy-o.ly)*u;a=on+(gb-on)*u}
    else{let tx=face.x+(o.x-face.x)*br,ty=face.bottom+(o.y-face.bottom)*br+lift;
      if(o.sway){const w=o.sway,Y=o.y;tx+=w*(3.4*sin(1.1*t-Y*.011)+sin(2.3*t+Y*.03))+w*o.side*1.1*sin(.55*t-Y*.0055);ty+=w*.6*sin(1.1*t-Y*.011+1.3)}
      if(t<19.3){p=q(4.8,8.3);x=Gx+(tx-Gx)*p;y=Gy+(ty-Gy)*p;a=gb+(o.a-gb)*p}
      else if(t<22.8){p=1-q(19.3,22.8);x=Gx+(tx-Gx)*p;y=Gy+(ty-Gy)*p;a=gb+(o.a-gb)*p}
      else{const u=q(22.8,26.2);x=Gx+(o.lx-Gx)*u;y=Gy+(o.ly-Gy)*u;a=gb+(.5-gb)*u}}
    dot(o,x,y,a*fade);
    if(o.eye&&blink*p>0)dot(o,x,y,blink*p*a,skinCol,skinCol);
  }
  if(blink&&t>=8.3&&t<19.3)for(const o of lids)dot(o,face.x+(o.x-face.x)*br,face.bottom+(o.y-face.bottom)*br+lift,blink);
  ctx.globalAlpha=1;
}
function render(t,T){
  ctx.setTransform(DPR,0,0,DPR,0,0);
  const g=ctx.createLinearGradient(0,0,W*.15,H);
  g.addColorStop(0,'#030516');g.addColorStop(.42,'#10103a');g.addColorStop(.76,'#170d2c');g.addColorStop(1,'#03040c');
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  // Lightweight ambient glow (kept deliberately subtle for smoother rendering).
  ctx.save();ctx.globalCompositeOperation='screen';
  const glow=ctx.createRadialGradient(W*.22,H*.2,0,W*.22,H*.2,Math.max(W,H)*.34);
  glow.addColorStop(0,'rgba(0,190,255,.10)');glow.addColorStop(1,'rgba(0,190,255,0)');
  ctx.fillStyle=glow;ctx.fillRect(0,0,W,H);
  ctx.restore();
  // A small set of stars; avoid per-star gradient and shadow effects.
  ctx.save();for(let i=0;i<42;i++){
    const x=(i*7919%997)/997*W,y=(i*3571%991)/991*hor;
    ctx.globalAlpha=.25+.45*(.5+.5*sin(t*1.2+i*2.1));
    ctx.fillStyle=i%7===0?'#9ceaff':'#ffffff';
    ctx.fillRect(x,y,1,1);
  }ctx.restore();
  drawFire();drawDrones(t,T);ctx.drawImage(city,0,0,W,H);
}
let last=performance.now(),lastPaint=0;
const now=()=>((performance.now()-start)/1000+offset)%27;
function frame(n){
  if(document.hidden){last=n;requestAnimationFrame(frame);return}
  if(n-lastPaint<25){requestAnimationFrame(frame);return}
  const dt=min(.05,max(0,(n-last)/1000));last=n;lastPaint=n;
  const t=now();stepFire(dt,t);render(t,n/1000);requestAnimationFrame(frame)
}
function jump(t){start=performance.now();offset=t}
function resize(){DPR=min(1.25,devicePixelRatio||1);W=innerWidth;H=innerHeight;cv.width=W*DPR;cv.height=H*DPR;rockets=[];sparks=[];flashes=[];buildCity();build()}

/* ---------- controls ---------- */
function load(src){
  const i=new Image();i.crossOrigin='anonymous';
  i.onload=()=>{try{img=i;P=analyse(i);build();$('hello').hidden=true;jump(0)}catch(e){console.warn(e);P=null;$('hello').hidden=false;alert('This photo cannot be read here. Use “Choose a photo” instead.')}};
  i.onerror=()=>{$('hello').hidden=false;alert('The photo could not be opened. Try a JPG or PNG.')};i.src=src;
}
const openFile=f=>{if(f&&f.type.startsWith('image/')){const r=new FileReader();r.onload=()=>load(r.result);r.readAsDataURL(f)}};
function setName(v){name=v.trim().slice(0,24);store.set('droneName',name);$('who').value=name;build()}
function save(){
  if(!P)return;const keep=[rockets,sparks,flashes,sound];rockets=[];sparks=[];flashes=[];sound=false;
  for(let i=0;i<6;i++){const a=i/6*TAU+.5;burst(clamp(W/2+cos(a)*(box.w/2+min(W,H)*.2),W*.08,W*.92),clamp(box.y+box.h/2+sin(a)*box.h*.5,H*.1,hor*.8),true)}
  for(let i=0;i<33;i++)stepFireOnly(1/60);
  render(14,0);const data=cv.toDataURL('image/png');[rockets,sparks,flashes,sound]=keep;render(now(),performance.now()/1000);
  const a=document.createElement('a');a.href=data;a.download=(name||'my')+'-drone-show.png';a.click();
}
function stepFireOnly(dt){const n=next;next=1e9;stepFire(dt,0);next=n}
const ICON={photo:'M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z',
name:'M2.5 4v3h5v12h3V7h5V4h-13zm19 5h-9v3h3v7h3v-7h3V9z',replay:'M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z',save:'M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z',
on:'M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z',
off:'M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z'};
const ACT={photo:['Photo (U)','u',()=>$('file').click()],name:['Name (N)','n',()=>{const v=prompt('Name to write in drones (empty for none)',name);if(v!==null)setName(v)}],
replay:['Replay (R)','r',()=>jump(0)],save:['Save picture (S)','s',save],sound:['Sound (M)','m',()=>setSound(!sound)]};
function icons(){$('bar').innerHTML=Object.entries(ACT).map(([k,[t]])=>`<button data-k="${k}" title="${t}" aria-label="${t}"><svg viewBox="0 0 24 24"><path d="${ICON[k=='sound'?(sound?'on':'off'):k]}"/></svg></button>`).join('')}
let hide;const wake=()=>{$('bar').classList.remove('off');clearTimeout(hide);hide=setTimeout(()=>$('bar').classList.add('off'),2800)};
['mousemove','pointerdown','keydown'].forEach(e=>addEventListener(e,wake));
addEventListener('click',e=>{if(wantSound&&!e.target.closest('[data-k=sound]'))setSound(true)},true);
$('bar').onclick=e=>{const b=e.target.closest('button');if(b)ACT[b.dataset.k][2]()};
addEventListener('keydown',e=>{if(e.target.tagName=='INPUT'||e.ctrlKey||e.metaKey)return;for(const a of Object.values(ACT))if(a[1]==e.key.toLowerCase())a[2]()});
cv.onclick=()=>{if(P)jump(4.8)};$('pick').onclick=()=>$('file').click();
$('file').onchange=e=>{openFile(e.target.files[0]);e.target.value=''};$('who').value=name;$('who').oninput=e=>setName(e.target.value);
addEventListener('dragover',e=>e.preventDefault());addEventListener('drop',e=>{e.preventDefault();openFile(e.dataTransfer.files[0])});
let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(resize,150)});
resize();icons();wake();requestAnimationFrame(frame);
const src=Q.get('photo')||window.PHOTO_SRC;if(src)load(src);else $('hello').hidden=false;
