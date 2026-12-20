/* ==========================================================================
   악보 서재 — 사진·PDF 악보 읽기(OMR)
   --------------------------------------------------------------------------
   오선(5줄)·타브(6줄) 찾기, 기울기 보정, 마디선 찾기, 오선보 음표머리 찾기.
   v1.1.0 의 기타 도구 엔진(gt-app.js)에서 이 부분만 그대로 옮겨 왔습니다.
   (기타 레슨·코드 사전·스트로크 등 나머지는 v1.2.0 에서 모두 걷어냈습니다.)

   바깥으로 내보내는 것: window.GTO
     GTO.analyze(imgs, progress, opt)  → { pages, systems, key }
     GTO.score(om)                     → 인식 품질(재생 가능한지)
     GTO.build(om, {num, den, tempo})  → 곡 데이터(마디·음표)
   ========================================================================== */
(function(){
"use strict";
const WN=1920; /* PDF·사진을 더 크게 읽어 가는 오선·작은 숫자(마디 번호)를 살린다 */
const OMR_VER=123;  /* 123 — 임시표 마디 내 유지·음자리표 실제 사용·붙임줄 마디 넘김/화음·박자표 확장 (122: 박자표·붙임줄·멀티마디쉼표·headHeightOk 0.30) */
const O={WN};
const DIA=[0,2,4,5,7,9,11];
function loadImg(blob){return new Promise((res,rej)=>{const u=URL.createObjectURL(blob);const im=new Image();im.onload=()=>res(im);im.onerror=()=>rej(new Error("이미지를 열 수 없어요"));im.src=u})}
O.loadImg=loadImg;
/* 양면(2쪽 합본) 판별 — 가로가 세로보다 15% 이상 넓으면 두 쪽이 한 장에 들어 있다고 봅니다.
   (뷰어의 양면 분리와 같은 기준) */
const SPLIT_RATIO=1.15;
function isWideSheet(src){const w=src.naturalWidth||src.width,h=src.naturalHeight||src.height;return !!w&&!!h&&w>h*SPLIT_RATIO}
/* 정말 ‘두 쪽이 한 장에’ 인지 — 가로로 넓기만 한 한 쪽짜리 악보(기타 타브 등)는 자르면 안 됩니다.
   가운데에 세로로 비어 있는 틈(책등)이 있어야 양면으로 봅니다. */
function isSpread(src){
 const w=src.naturalWidth||src.width,h=src.naturalHeight||src.height;
 if(!isWideSheet(src))return false;
 const W=Math.min(900,w),H=Math.max(24,Math.round(h*W/w));
 const c=document.createElement("canvas");c.width=W;c.height=H;
 const g=c.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,W,H);g.drawImage(src,0,0,W,H);
 const d=g.getImageData(0,0,W,H).data;const col=new Int32Array(W);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*W+x)*4;if(((d[i]*77+d[i+1]*150+d[i+2]*29)>>8)<170)col[x]++}
 const lo=Math.round(0.30*W),hi=Math.round(0.70*W),lim=Math.max(1,Math.round(H*0.01));
 let best=0,cur=0,bs=0;
 for(let x=lo;x<hi;x++){if(col[x]<=lim){if(!cur)bs=x;cur++;if(cur>best)best=cur}else cur=0}
 if(best<Math.max(4,W*0.008))return false;
 const mid=(bs+best/2)/W;
 return mid>0.38&&mid<0.62
}
function cropCanvas(src,x0,w,h){const c=document.createElement("canvas");c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));const g=c.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,c.width,c.height);try{g.imageSmoothingQuality="high"}catch(_){}g.drawImage(src,x0,0,w,h,0,0,c.width,c.height);return c}
function normCanvas(src){const w0=src.naturalWidth||src.width,h0=src.naturalHeight||src.height;const W=WN,H=Math.max(50,Math.round(h0*W/w0));const c=document.createElement("canvas");c.width=W;c.height=H;const g=c.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,W,H);g.imageSmoothingEnabled=true;try{g.imageSmoothingQuality="high"}catch(_){}g.drawImage(src,0,0,W,H);return c}
function gray(c){const W=c.width,H=c.height,d=c.getContext("2d").getImageData(0,0,W,H).data,g=new Uint8Array(W*H);for(let i=0,j=0;i<g.length;i++,j+=4)g[i]=(d[j]*77+d[j+1]*150+d[j+2]*29)>>8;return g}
function integral(a,W,H){const I=new Float64Array((W+1)*(H+1));for(let y=0;y<H;y++){let s=0;const o=y*W,r=(y+1)*(W+1),p=y*(W+1);for(let x=0;x<W;x++){s+=a[o+x];I[r+x+1]=I[p+x+1]+s}}return I}
function blur3(g,W,H){const o=new Uint8Array(g.length);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let s=0,n=0;for(let dy=-1;dy<=1;dy++){const yy=y+dy;if(yy<0||yy>=H)continue;for(let dx=-1;dx<=1;dx++){const xx=x+dx;if(xx<0||xx>=W)continue;s+=g[yy*W+xx]*(dx||dy?1:2);n+=(dx||dy?1:2)}}o[y*W+x]=s/n}return o}
function noiseLevel(g,W,H){let s=0,n=0;for(let y=1;y<H-1;y+=3)for(let x=1;x<W-1;x+=3){const i=y*W+x;const d=Math.abs(2*g[i]-g[i-1]-g[i+1]);if(d<60){s+=d;n++}}return n?s/n:0}
function binarize(g,W,H,K){K=K||0.84;
 // 배경 밝기(블록별 밝은 값) 추정 → 배경보다 충분히 어두우면 잉크 (사진 그림자·조명에 강함)
 const bs=24,bw=Math.ceil(W/bs),bh=Math.ceil(H/bs);const m=new Float32Array(bw*bh);const hist=new Uint32Array(256);
 for(let by=0;by<bh;by++)for(let bx=0;bx<bw;bx++){hist.fill(0);let n=0;for(let y=by*bs;y<Math.min(H,by*bs+bs);y++)for(let x=bx*bs;x<Math.min(W,bx*bs+bs);x++){hist[g[y*W+x]]++;n++}let c=0,t=n*0.1,v=255;for(;v>0;v--){c+=hist[v];if(c>=t)break}m[by*bw+bx]=v}
 const m2=new Float32Array(bw*bh);for(let by=0;by<bh;by++)for(let bx=0;bx<bw;bx++){let mx=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const yy=by+dy,xx=bx+dx;if(yy>=0&&yy<bh&&xx>=0&&xx<bw)mx=Math.max(mx,m[yy*bw+xx])}m2[by*bw+bx]=mx}
 const B=new Uint8Array(W*H);
 for(let y=0;y<H;y++){const fy=Math.min(bh-1.001,Math.max(0,(y+0.5)/bs-0.5)),y0=Math.floor(fy),ty=fy-y0;for(let x=0;x<W;x++){const fx=Math.min(bw-1.001,Math.max(0,(x+0.5)/bs-0.5)),x0=Math.floor(fx),tx=fx-x0;const i=y0*bw+x0;const y1=Math.min(bh-1,y0+1),x1=Math.min(bw-1,x0+1);
  const bg=(m2[i]*(1-tx)+m2[y0*bw+x1]*tx)*(1-ty)+(m2[y1*bw+x0]*(1-tx)+m2[y1*bw+x1]*tx)*ty;const v=g[y*W+x];if(v<bg*K&&bg-v>18)B[y*W+x]=1}}
 const C=new Uint8Array(B);for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;if(!B[i])continue;const n=B[i-1]+B[i+1]+B[i-W]+B[i+W]+B[i-W-1]+B[i-W+1]+B[i+W-1]+B[i+W+1];if(n===0)C[i]=0}
 return C}
/* 적응형 이진화 (Sauvola) — 손으로 찍은 사진처럼 한쪽은 볕이 들고 한쪽은 그림자인
   경우, 블록 최대값 방식(binarize)은 그늘 쪽 오선을 통째로 놓칩니다.
   국소 평균·표준편차로 문턱을 정하면 같은 잉크가 어느 쪽에 있든 잡힙니다. */
function binarizeSauvola(g,W,H,win,k,R){
 win=Math.max(9,Math.round(win||Math.min(45,Math.max(15,W/50))));k=(k==null?0.30:k);R=(R==null?128:R);
 const I=integral(g,W,H);const I2=(function(){const a=new Float64Array(W*H);for(let i=0;i<W*H;i++)a[i]=g[i]*g[i];return integral(a,W,H)})();
 const hw=win>>1;const B=new Uint8Array(W*H);
 for(let y=0;y<H;y++){const y0=Math.max(0,y-hw),y1=Math.min(H-1,y+hw);
  for(let x=0;x<W;x++){const x0=Math.max(0,x-hw),x1=Math.min(W-1,x+hw);
   const n=(x1-x0+1)*(y1-y0+1);
   const sum=I[(y1+1)*(W+1)+x1+1]-I[y0*(W+1)+x1+1]-I[(y1+1)*(W+1)+x0]+I[y0*(W+1)+x0];
   const sq=I2[(y1+1)*(W+1)+x1+1]-I2[y0*(W+1)+x1+1]-I2[(y1+1)*(W+1)+x0]+I2[y0*(W+1)+x0];
   const m=sum/n;const v=Math.max(0,sq/n-m*m);const sd=Math.sqrt(v);
   const T=m*(1+k*(sd/R-1));
   const p=g[y*W+x];
   if(p<T-3&&m-p>6)B[y*W+x]=1}}
 const C=new Uint8Array(B);for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;if(!B[i])continue;
  const n=B[i-1]+B[i+1]+B[i-W]+B[i+W]+B[i-W-1]+B[i-W+1]+B[i+W-1]+B[i+W+1];if(n===0)C[i]=0}
 return C}
/* 오선 줄의 기울기 — 회전 보정이 얕게 남았을 때(0.1~0.4도) 오선을 따라가 잰다.
   수평 투영 히스토그램은 이 정도 기울기를 못 잡아 흐린 사진에서 음이 한 칸씩
   어긋나는 원인이 됩니다. */
function staffSlope(B,W,H,sv){
 if(!sv||!sv.length)return 0;
 const slopes=[];
 sv.forEach(function(s){
  const xa=Math.round(s.x1+2*s.sp),xb=Math.round(s.x2-2*s.sp);
  if(xb-xa<8*s.sp)return;
  const band=Math.max(2,Math.round(s.sp*0.6));
  const step=Math.max(2,Math.round(s.sp));
  s.ys.forEach(function(yc){
   const ys=[];
   for(let x=xa;x<=xb;x+=step){
    let best=null,bv=-1;
    for(let dy=-band;dy<=band;dy++){
     const y=Math.round(yc)+dy;
     if(y<1||y>=H-1)continue;
     let run=0;
     for(let xx=x;xx<Math.min(W,x+Math.round(s.sp*1.6));xx++)if(B[y*W+xx])run++;
     if(run>bv){bv=run;best=y}
    }
    if(best!=null&&bv>=Math.round(s.sp*1.2))ys.push([x,best]);
   }
   if(ys.length<4)return;
   let n=0,sx=0,sy=0,sxx=0,sxy=0;
   ys.forEach(function(q){n++;sx+=q[0];sy+=q[1];sxx+=q[0]*q[0];sxy+=q[0]*q[1]});
   const den=n*sxx-sx*sx;
   if(!den)return;
   slopes.push((n*sxy-sx*sy)/den);
  });
 });
 if(slopes.length<2)return 0;
 slopes.sort(function(a,b){return a-b});
 const md=slopes[Math.floor(slopes.length/2)];
 return Math.atan(md)*180/Math.PI;
}
function skewAngle(B,W,H){const pts=[];const step=W>1000?2:1;for(let y=0;y<H;y+=step)for(let x=0;x<W;x+=step)if(B[y*W+x])pts.push(x-W/2,y);if(pts.length<200)return 0;
 const sc=a=>{const t=Math.tan(a*Math.PI/180);const n=H+W;const h=new Float64Array(n+2);const off=W/2+1;for(let i=0;i<pts.length;i+=2){const yy=Math.round(pts[i+1]-pts[i]*t+off);if(yy>=0&&yy<n)h[yy]++}let s=0;for(let i=0;i<n;i++)s+=h[i]*h[i];return s};
 let best=0,bs=-1;for(let a=-5;a<=5.001;a+=0.25){const s=sc(a);if(s>bs){bs=s;best=a}}
 let b2=best;for(let a=best-0.25;a<=best+0.25;a+=0.05){const s=sc(a);if(s>bs){bs=s;b2=a}}
 let b3=b2;for(let a=b2-0.06;a<=b2+0.06;a+=0.02){const s=sc(a);if(s>bs){bs=s;b3=a}}return b3}
function rotate(c,a){const W=c.width,H=c.height;const o=document.createElement("canvas");o.width=W;o.height=H;const g=o.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,W,H);g.translate(W/2,H/2);g.rotate(-a*Math.PI/180);g.drawImage(c,-W/2,-H/2);return o}
function findLines(B,W,H,thrF){const L=Math.max(24,Math.round(W*0.02));const prof=new Float32Array(H);
 for(let y=0;y<H-1;y++){let run=0,s=0;const o=y*W,o2=o+W;for(let x=0;x<=W;x++){if(x<W&&(B[o+x]||B[o2+x]))run++;else{if(run>=L)s+=run;run=0}}prof[y]=s}
 const thr=W*(thrF||0.09);const lines=[];let y=0;
 while(y<H){if(prof[y]>=thr){let y2=y,sw=0,sy=0,mx=0;while(y2<H&&prof[y2]>=thr){sw+=prof[y2];sy+=prof[y2]*y2;mx=Math.max(mx,prof[y2]);y2++}
   // OR(행,다음행) 때문에 1행 넓어짐 → 중심 보정
   lines.push({y:sy/sw+0.5,t:Math.max(1,y2-y-1),w:mx});y=y2}else y++}
 return lines}
function lineThick(B,W,H,sv){const ts=[];sv.forEach(s=>s.ys.forEach(yc=>{for(let k=1;k<40;k++){const x=Math.round(s.x1+(s.x2-s.x1)*k/40);let y=Math.round(yc);if(!B[y*W+x]){if(B[(y-1)*W+x])y--;else if(B[(y+1)*W+x])y++;else continue}let a=y,b=y;while(a>0&&B[(a-1)*W+x]&&y-a<20)a--;while(b<H-1&&B[(b+1)*W+x]&&b-y<20)b++;ts.push(b-a+1)}}));ts.sort((a,b)=>a-b);return ts.length?ts[Math.floor(ts.length/2)]:0}
/* --------------------------------------------------------------------------
   오선 되살리기(흐린 스캔·낮은 해상도용)
   findLines 는 한 줄씩 따로 잡아야 하는데, 스캔이 흐리면 오선 5줄이 음표·기둥·가사와
   엉겨 한 덩어리 띠(t 가 큼)로 잡혀 groupStaves 가 아무 오선도 만들지 못합니다.
   띠 안에서 ‘5줄(또는 6줄)이 같은 간격으로 놓였다’는 조건을 만족하는 위치를 찾아
   줄을 되살립니다. (alpha2k 워터마크가 있는 겨울비 스캔에서 실제로 이 문제였습니다) */
function bandProfile(B,W,H){
 const L=Math.max(10,Math.round(W*0.008));const prof=new Float32Array(H);
 for(let y=0;y<H-1;y++){let run=0,s=0;const o=y*W,o2=o+W;
  for(let x=0;x<=W;x++){if(x<W&&(B[o+x]||B[o2+x]))run++;else{if(run>=L)s+=run;run=0}}
  prof[y]=s}
 return prof}
function findBands(prof,W,H,thrF){
 const thr=W*(thrF||0.22);const out=[];let y=0;
 while(y<H){if(prof[y]>=thr){const a=y;let b=y;y++;
   for(;;){if(y>=H)break;if(prof[y]>=thr){b=y;y++;continue}
    let k=y;while(k<H&&k-y<5&&prof[k]<thr)k++;
    if(k<H&&prof[k]>=thr){y=k;continue}
    break}
   out.push({a,b})}else y++}
 return out}
function bandStaves(B,W,H,thrF){
 const prof=bandProfile(B,W,H);const bands=findBands(prof,W,H,thrF);const st=[];
 bands.forEach(bd=>{const h=bd.b-bd.a+1;if(h<8||h>W*0.12)return;
  const fit=n=>{const dMin=h/(n+1.9),dMax=h/(n-0.9);let best=null;
   for(let d=dMin;d<=dMax+1e-9;d+=0.1){const span=(n-1)*d;if(span>h-1)continue;
    for(let off=0;off+span<=h-1;off+=0.5){let s=0;
     for(let k=0;k<n;k++){const i=Math.round(bd.a+off+k*d);s+=Math.max(prof[i-1]||0,prof[i]||0,prof[i+1]||0)}
     if(!best||s>best.s)best={s,d,off}}}return best};
  const f5=fit(5),f6=fit(6);
  const s5=f5?f5.s/5:0,s6=f6?f6.s/6:0;
  const six=s6>s5*1.12;const use=six?f6:f5;if(!use)return;
  const ys=Array.from({length:six?6:5},(_,k)=>Math.round((bd.a+use.off+k*use.d)*2)/2);
  const gaps=ys.slice(1).map((y,i)=>y-ys[i]);const mg=gaps.reduce((a,b)=>a+b,0)/gaps.length;
  if(mg<7||mg>70)return;
  st.push({ys,t:Math.max(2,Math.round(mg*0.32)),sp:mg,top:ys[0],bot:ys[ys.length-1],tab:six,band:[bd.a,bd.b]})});
 return st}
function groupStaves(lines0){const lines=lines0.filter((l,i)=>{let mx=0;for(let j=Math.max(0,i-2);j<=Math.min(lines0.length-1,i+2);j++)if(j!==i&&Math.abs(lines0[j].y-l.y)<40)mx=Math.max(mx,lines0[j].w);return l.w>=0.35*mx});const st=[];let i=0;
 while(i<lines.length){let took=false;
  for(const n of [6,5]){if(i+n>lines.length)continue;const g=lines.slice(i,i+n);const gaps=g.slice(1).map((l,j)=>l.y-g[j].y);const mg=gaps.reduce((a,b)=>a+b,0)/gaps.length;if(mg<4||mg>70)continue;const tol=Math.max(1.6,mg*0.2);if(!gaps.every(d=>Math.abs(d-mg)<=tol))continue;
   const md=g.map(l=>l.w).sort((a,b)=>a-b)[Math.floor(n/2)];if(g.some(l=>l.w<md*0.55))continue;
   const nx=lines[i+n];if(nx&&Math.abs(nx.y-g[n-1].y-mg)<=tol&&nx.w>=md*0.55)continue;
   st.push({ys:g.map(l=>l.y),t:Math.max(...g.map(l=>l.t)),sp:mg,top:g[0].y,bot:g[n-1].y,tab:n===6});i+=n;took=true;break}
  if(!took)i++}
 return st}
/* 1.7.10 — 오선 비슷한 선(제목 밑 장식줄·표·밑줄 뭉치)을 악보로 착각하지 않게
   ‘진짜 음악 내용’이 있는 오선만 남깁니다(음자리표·마디선·음표머리). */
function staffHasMusic(B,R,W,H,s,rR){
 const sp=s.sp;if(sp<=0||s.x2-s.x1<sp*10)return false;
 let bc=0;try{bc=barCands(B,R,W,H,s,rR,false).length}catch(e){}
 if(s.tab)return bc>=1;
 if(bc>=2)return true;
 try{const cl=clefOf(R,W,H,s);if(cl&&cl.type)return true}catch(e){}
 /* 1.7.10 — 오선을 지우고 남은 잉크(음표·쉼표·기둥)가 오선 안에 있으면 악보.
    (장식 밑줄·표는 줄을 지우면 아무것도 남지 않습니다. 열린 음표머리도 여기서 살아납니다) */
 let ink=0;const xa=Math.max(0,Math.round(s.x1+1.2*sp)),xb=Math.min(W-1,Math.round(s.x2-1.0*sp));
 const ya=Math.max(0,Math.round(s.top-0.6*sp)),yb=Math.min(H-1,Math.round(s.bot+0.6*sp));
 for(let y=ya;y<=yb;y++){const o=y*W;for(let x=xa;x<=xb;x++)if(R[o+x])ink++}
 return ink>=Math.max(24,sp*sp*0.8)}
function staffExtent(B,W,H,s){const cnt=new Uint8Array(W);const tol=Math.max(3,Math.ceil(s.t/2)+1,Math.round(s.sp*0.42));
 for(const yc of s.ys){const y0=Math.max(0,Math.round(yc)-tol),y1=Math.min(H-1,Math.round(yc)+tol);for(let x=0;x<W;x++){for(let y=y0;y<=y1;y++)if(B[y*W+x]){cnt[x]++;break}}}
 const need=s.ys.length-1,gapMax=Math.max(6,s.sp*3.5);let best=null,cur=null,last=-1e9;
 for(let x=0;x<W;x++){if(cnt[x]>=need){if(cur&&x-last<=gapMax){cur.x2=x}else{cur={x1:x,x2:x};}last=x;if(!best||cur.x2-cur.x1>best.x2-best.x1)best=cur}}
 if(best){s.x1=best.x1;s.x2=best.x2}else{s.x1=0;s.x2=0}}
// 직사각형 안 검은 비율 (적분영상)
function mkRect(I,W,H){return(x0,y0,x1,y1)=>{x0=Math.max(0,Math.round(x0));y0=Math.max(0,Math.round(y0));x1=Math.min(W,Math.round(x1));y1=Math.min(H,Math.round(y1));if(x1<=x0||y1<=y0)return 0;const s=I[y1*(W+1)+x1]-I[y0*(W+1)+x1]-I[y1*(W+1)+x0]+I[y0*(W+1)+x0];return s/((x1-x0)*(y1-y0))}}
function removeLines(B,W,H,staves){const R=new Uint8Array(B);
 staves.forEach(s=>{const h=Math.max(1,Math.ceil(s.t/2));s.ys.forEach(yc=>{const a=Math.round(yc)-h,b=Math.round(yc)+h;if(a<1||b>=H-1)return;for(let x=Math.max(0,s.x1-2);x<=Math.min(W-1,s.x2+2);x++){if(!B[(a-1)*W+x]&&!B[(b+1)*W+x])for(let y=a;y<=b;y++)R[y*W+x]=0}})});return R}
function colDark(B,W,x,y0,y1){let c=0,n=0;for(let y=Math.round(y0);y<=Math.round(y1);y++){n++;const o=y*W+x;if(B[o]||B[o+1])c++}return n?c/n:0}
/* 1.7.10 — 오선 위·아래로 ‘끊김 없이 이어진’ 세로 잉크 길이(단위: sp).
   예전에는 오선 바로 위 띠(0.45~1.2sp)의 잉크 비율을 봤기 때문에, 마디선 바로 위에
   코드명(E·D·C…) 글자가 떠 있으면 진짜 마디선까지 거부되었습니다.
   글자는 오선과 맞닿지 않아 ‘이어진 길이’가 0 입니다 — 기둥·덧줄만 길게 이어집니다. */
function overRun(B,W,bx,H,from,dir,sp){let run=0,gap=0;let y=Math.round(from);const lim=Math.round(2.2*sp);
 for(let k=0;k<lim;k++){y+=dir;if(y<1||y>=H-1)break;const o=y*W+bx;if(B[o]||B[o-1]||B[o+1]){run+=1+gap;gap=0}else{gap++;if(gap>1)break}}
 return run/sp}
function barCands(B,R,W,H,s,rR,relax){const sp=s.sp,top=Math.round(s.top),bot=Math.round(s.bot);const res=[];let grp=null;
 const cov=new Float32Array(W);for(let x=Math.max(1,s.x1-3);x<=Math.min(W-2,s.x2+3);x++)cov[x]=colDark(B,W,x,top,bot);
 /* relax: 흐린 스캔에서는 마디선 위·아래에 코드·가사·음표가 붙어 있어 엄격한 조건이
    진짜 마디선까지 걸러 냅니다. 세로로 꽉 찬(0.94 이상) 열만 남기는 느슨한 판정 */
 const thr=relax?0.97:0.88;
 for(let x=Math.max(1,s.x1-3);x<=Math.min(W-2,s.x2+4);x++){if(cov[x]>=thr){if(grp&&x-grp.b<=1)grp.b=x;else{if(grp)res.push(grp);grp={a:x,b:x}}}}if(grp)res.push(grp);
 const out=[];
 res.forEach(g=>{const w=g.b-g.a+1;if(w>sp*(relax?0.75:0.9))return;let bx=g.a,bc=0;for(let x=g.a;x<=g.b;x++)if(cov[x]>bc){bc=cov[x];bx=x}
  {let mg=0,gp=0;for(let y=top;y<=bot;y++){const o=y*W+bx;if(B[o]||B[o+1]||B[o-1])gp=0;else{gp++;if(gp>mg)mg=gp}}if(mg>Math.max(2,0.15*sp))return}
  if(relax){if(cov[g.a-2]>0.94||cov[g.b+2]>0.94)return;
   out.push({x:(g.a+g.b)/2,w,cov:bc,up:0,dn:0,head:0});return}
  if(cov[g.a-2]>0.5||cov[g.b+2]>0.5)return;
  const up=overRun(B,W,bx,H,top,-1,sp),dn=overRun(B,W,bx,H,bot,1,sp);
  // 음표머리 옆이면 기둥(stem)
  /* 1.7.10 — ‘기둥 옆 음표머리’ 판정: 맨 윗줄·아랫줄 바로 옆(±0.27sp)만 보고,
     머리가 기둥에 맞닿아(사이 1~2px 도 검음) 있을 때만 기둥으로 봅니다.
     마디선 바로 옆에 음표가 놓이면 사이에 흰 틈이 있어 진짜 마디선이 살아납니다. */
  let head=0;
  for(const sd of [-1,1]){const edge=sd<0?g.a:g.b+1;
   const a0=sd<0?edge-1.0*sp:edge+0.15*sp,a1=sd<0?edge-0.15*sp:edge+1.0*sp;
   const t0=Math.round(edge),tx=sd<0?Math.max(0,t0-2):Math.min(W-2,t0+1);
   for(const yy of [s.top,s.bot]){
    if(rR(a0,yy-0.27*sp,a1,yy+0.27*sp)>0.6){
     /* 줄을 지운 그림(R)에서 맞닿았나 봅니다 — 줄 자체가 ‘맞닿음’으로 잡히지 않게 */
     let touch=false;for(let y=Math.round(yy-0.27*sp);y<=Math.round(yy+0.27*sp);y++){if(R[y*W+tx]||R[y*W+tx+1]){touch=true;break}}
     if(touch)head=Math.max(head,rR(a0,yy-0.27*sp,a1,yy+0.27*sp));
    }}}
  const sL=rR(g.a-0.7*sp,top+1,g.a-0.25*sp,bot-1),sR=rR(g.b+1+0.25*sp,top+1,g.b+1+0.7*sp,bot-1);if(Math.min(sL,sR)>0.2)return;
  out.push({x:(g.a+g.b)/2,w,up,dn,head,cov:bc})});
 return out}
/* 흐린 스캔에서는 세로로 꽉 찬 열이 기둥(stem)·음표까지 잔뜩 잡힙니다.
   진짜 마디선은 줄 안에서 같은 간격으로 놓이므로, 후보 중 ‘줄을 N등분한 자리’에
   가장 잘 맞는 2~6마디 짜리 집합을 골라 냅니다. */
function regularBars(xs,sy){
 if(xs.length<1)return xs;
 const x1=sy.x1,x2=sy.x2,sp=sy.sp;let best=null;
 for(let N=2;N<=6;N++){const k=N-1;let sum=0;const pick=[];
  for(let i=1;i<=k;i++){const e=x1+(x2-x1)*i/N;let bd=1e9,bx=null;
   xs.forEach(x=>{const d=Math.abs(x-e);if(d<bd){bd=d;bx=x}});
   sum+=Math.max(0,1-bd/(1.6*sp));pick.push(bx)}
  const sc=sum/k;
  /* 마디를 늘려 얻는 이득이 뚜렷할 때만(0.06 이상) 더 많은 마디를 고릅니다 */
  if(!best||sc>best.sc+0.06)best={sc,pick,N};
 }
 return best?best.pick:xs}
/* 한 마디 폭(약 27칸)을 기준으로 줄을 고르게 나누고 가까운 마디선 후보에 붙입니다.
   흐린 스캔에서 마디선이 놓치거나 기둥이 마디선으로 잡힐 때 쓰는 마지막 수단입니다. */
function gridBars(sy,cands){
 const sp=sy.sp,x1=sy.x1,x2=sy.x2,span=x2-x1;
 let N=Math.round(span/(27*sp));if(N<2)N=2;if(N>6)N=6;
 const bd=[x1];
 for(let i=1;i<N;i++){const e=x1+span*i/N;let bx=e,best=1.1*sp;
  cands.forEach(c=>{const d=Math.abs(c-e);if(d<best){best=d;bx=c}});
  bd.push(bx)}
 bd.push(x2);
 /* 너무 좁은 마디는 합칩니다(최소 2.2칸) */
 const out=[bd[0]];for(let i=1;i<bd.length;i++){if(bd[i]-out[out.length-1]>=2.2*sp)out.push(bd[i])}
 if(out[out.length-1]!==x2)out.push(x2);
 return out}
/* 후보 목록 → 실제 마디 경계(왼끝 · 마디선 · 오른끝) */
function barBounds(st,sy,per,relax){const near=(L,x)=>L.some(b=>Math.abs(b.x-x)<0.7*sy.sp);let xs;
 if(sy.hasTab){const ti=st.findIndex(s=>s.tab);xs=per[ti].map(b=>b.x)}
 else if(st.length===1)xs=per[0].map(b=>b.x);
 else xs=per[0].filter(b=>per.every(L=>near(L,b.x))).map(b=>b.x);
 xs=xs.filter(x=>x>sy.x1+1.5*sy.sp&&x<sy.x2-1.0*sy.sp).sort((a,b)=>a-b);
 if(relax)xs=regularBars(xs,sy);
 const bd=[sy.x1];xs.forEach(x=>{if(x-bd[bd.length-1]>=2.2*sy.sp)bd.push(x)});if(sy.x2-bd[bd.length-1]<2.2*sy.sp&&bd.length>1)bd.pop();bd.push(sy.x2);return bd}
/* 음자리표(clef) 읽기 — 오선 왼쪽 첫 글자.
   높은음자리표는 오선을 꿰뚫는 큰 글자(약 5~7.5칸 높이)이고, 낮은음자리표는 약 2.5~4칸으로 낮으면서
   오른쪽에 점 두 개가 붙습니다. 1.7.12: 세로 5.4칸 제한을 풀어(큰 높은음자리표가 잘리지 않게)
   높이 4.8칸 이상=높은음자리표, 2.2~4.6칸 또는 점 2개=낮은음자리표로 판단합니다. */
function clefOf(R,W,H,s){
 const sp=s.sp,out={type:null,h:0,dots:0};
 const xa=Math.round(s.x1-0.6*sp),xb=Math.round(s.x1+3.6*sp);
 const comps=componentsIn(R,W,H,xa,s.top-2.4*sp,xb,s.bot+2.4*sp);
 let tall=null;
 comps.forEach(function(c){
  const h=c.h/sp,w=c.w/sp;
  if(w<0.28||w>3.4)return;
  if(h<0.9||h>8.5)return;
  if(!tall||c.h>tall.h)tall=c});
 if(!tall)return out;
 out.h=+(tall.h/sp).toFixed(2);
 let dots=0;
 comps.forEach(function(c){
  if(c===tall)return;
  const h=c.h/sp,w=c.w/sp;
  if(h>0.12&&h<0.9&&w>0.12&&w<0.55&&c.n>=3&&c.x0>=tall.x1-0.3*sp&&c.x0<=tall.x1+2.6*sp&&c.y0>tall.y0&&c.y1<tall.y1+0.6*sp)dots++});
 out.dots=dots;
 if(out.h>=4.8)out.type='treble';
 else if(dots>=2||(out.h>=2.2&&out.h<=4.6))out.type='bass';
 return out}
function enclosed(B,W,H,x0,y0,sp){x0=Math.round(x0);y0=Math.round(y0);if(B[y0*W+x0])return 0;const bx0=x0-Math.round(0.75*sp),bx1=x0+Math.round(0.75*sp),by0=y0-Math.round(0.6*sp),by1=y0+Math.round(0.6*sp);const seen=new Set();const st=[[x0,y0]];let n=0,minx=x0,maxx=x0;
 while(st.length){const[x,y]=st.pop();const i=y*W+x;if(seen.has(i))continue;seen.add(i);if(x<=bx0||x>=bx1||y<=by0||y>=by1)return 0;if(B[i])continue;n++;if(n>sp*sp)return 0;if(x<minx)minx=x;if(x>maxx)maxx=x;st.push([x+1,y],[x-1,y],[x,y+1],[x,y-1])}
 return(maxx-minx+1)>=0.3*sp?n:0}
function detectKey(R,W,H,s,xEnd){const sp=s.sp,y0=Math.max(0,Math.round(s.top-1.6*sp)),y1=Math.min(H-1,Math.round(s.bot+1.2*sp));const xa=Math.round(s.x1+0.3*sp),xb=Math.round(Math.min(xEnd,s.x1+14*sp));
 const col=x=>{let a=-1,b=-1;for(let y=y0;y<=y1;y++)if(R[y*W+x]){if(a<0)a=y;b=y}return[a,b]};const gl=[];let cur=null;
 for(let x=xa;x<=xb;x++){const[a,b]=col(x);if(a>=0){if(cur&&x-cur.x1<=1){cur.x1=x;cur.a=Math.min(cur.a,a);cur.b=Math.max(cur.b,b)}else{cur={x0:x,x1:x,a,b};gl.push(cur)}}}
 let i=0;while(i<gl.length&&(gl[i].b-gl[i].a)<5*sp)i++;i++;// 음자리표 다음부터
 let n=0,type=0;for(;i<gl.length;i++){const g=gl[i],h=g.b-g.a,w=g.x1-g.x0+1;if(h<1.9*sp||h>3.6*sp||w>1.3*sp||w<0.4*sp)break;
  const yy=Math.round(g.a+0.22*h);let runs=0,inr=false;for(let x=g.x0-1;x<=g.x1+1;x++){const d=R[yy*W+x];if(d&&!inr)runs++;inr=!!d}
  const wd=y=>{let a=-1,b=-1;for(let dy=-1;dy<=1;dy++){const r=Math.round(y)+dy;for(let x=g.x0;x<=g.x1;x++)if(R[r*W+x]){if(a<0||x<a)a=x;if(x>b)b=x}}return a<0?0:b-a+1};
  const wT=wd(g.a+0.2*h),wB=wd(g.a+0.78*h);
  const t=runs>=2||wT>=0.6*wB?1:-1;if(type&&t!==type)break;type=t;n++;if(n>=7)break}
 return n*type}
/* --------------------------------------------------------------------------
   마디 번호·글자 판단
   악보 줄 앞(오선 왼쪽 위)에 있는 숫자는 음표가 아니라 마디 번호 표시다.
   이걸 음표로 읽으면 첫 마디 음이 엉뚱하게 늘고 박자 격자까지 흔들린다.
   오선 위쪽에 따로 떨어진 작은 덩어리(글자·숫자·셈여림·리허설 표시)를 찾아
   ① 음표머리 후보에서 빼고 ② 숫자면 마디 번호로 읽어 마디 세기의 기준으로 쓴다.
   판단이 애매하면 음표로 확정하지 않고 버리는 쪽을 택한다. */
const DIGIT_T=[
 ["01110","10001","10011","10101","11001","10001","01110"],                 // 0
 ["00100","01100","00100","00100","00100","00100","01110"],                 // 1 (받침 있는 모양)
 ["00010","00110","01010","00010","00010","00010","00010"],                 // 1 (깃발만 있는 모양)
 ["01110","10001","00001","00010","00100","01000","11111"],                 // 2
 ["11111","00010","00100","00010","00001","10001","01110"],                 // 3
 ["01110","10001","00001","00110","00001","10001","01110"],                 // 3 (둥근 모양)
 ["00010","00110","01010","10010","11111","00010","00010"],                 // 4
 ["00010","00110","01010","10010","11111","00010","00010"],                 // 4
 ["11111","10000","11110","00001","00001","10001","01110"],                 // 5
 ["00110","01000","10000","11110","10001","10001","01110"],                 // 6
 ["11111","00001","00010","00100","01000","01000","01000"],                 // 7
 ["01110","10001","10001","01110","10001","10001","01110"],                 // 8
 ["01110","10001","10001","01111","00001","00010","01100"]];                // 9
const DIGIT_OF=[0,1,1,2,3,3,4,4,5,6,7,8,9];
/* 덩어리 비트맵(행 문자열 배열)을 10×14 격자 채움 비율로 바꿔 숫자 본보기와 견준다 */
function ocrDigit(rows){
 const h=rows.length,w=rows[0].length;if(h<5||w<2)return null;
 const GW=10,GH=14,grid=new Float32Array(GW*GH);
 for(let gy=0;gy<GH;gy++)for(let gx=0;gx<GW;gx++){
  const x0=gx*w/GW,x1=(gx+1)*w/GW,y0=gy*h/GH,y1=(gy+1)*h/GH;let s=0,n=0;
  for(let y=Math.floor(y0);y<Math.ceil(y1);y++)for(let x=Math.floor(x0);x<Math.ceil(x1);x++){
   if(y<0||y>=h||x<0||x>=w)continue;n++;if(rows[y][x]==="1")s++}
  grid[gy*GW+gx]=n?s/n:0}
 const aspect=w/h;
 /* 모양 특징: 왼쪽 위/오른쪽 위/왼쪽 아래 잉크 비율로 3·5·6·9처럼
    본보기 점수가 붙는 숫자를 가른다 (5는 왼쪽 위 기둥, 3은 오른쪽 위 곡선) */
 const feat=(x0,x1,y0,y1)=>{let s2=0,n=0;
  for(let y=Math.floor(y0*h);y<Math.ceil(y1*h);y++)for(let x=Math.floor(x0*w);x<Math.ceil(x1*w);x++){
   if(y<0||y>=h||x<0||x>=w)continue;n++;if(rows[y][x]==="1")s2++}
  return n?s2/n:0};
 const LU=feat(0,0.34,0.16,0.46),RU=feat(0.66,1,0.16,0.46),
       LL=feat(0,0.34,0.56,0.86),RL=feat(0.66,1,0.56,0.86),
       TOP=feat(0,1,0,0.14),BOT=feat(0,1,0.86,1);
 const featAdj=d=>{
  switch(d){
   case 3:return (RU-LU)*0.16+(RL-LL)*0.08;
   case 5:return (LU-RU)*0.16+TOP*0.05-LL*0.12;
   case 6:return LU*0.05+(LL-RL)*0.10+LL*0.08;
   case 9:return (RU-LU)*0.06+(RL-LL)*0.10;
   case 8:return Math.min(LU,RU,LL,RL)*0.10;
   case 0:return Math.min(LU,RU,LL,RL)*0.06;
   case 2:return (RU-LU)*0.08+BOT*0.06;
   case 7:return TOP*0.08-LL*0.08;
   default:return 0}};
 let best=null,second=0;
 DIGIT_T.forEach((t,ti)=>{
  let diff=0;
  for(let gy=0;gy<GH;gy++)for(let gx=0;gx<GW;gx++){
   const tv=t[gy>>1][gx>>1]==="1"?1:0;diff+=Math.abs(grid[gy*GW+gx]-tv)}
  let score=1-diff/(GW*GH);
  /* '1' 은 다른 숫자보다 좁다 — 폭 비율이 안 맞으면 감점 */
  const d=DIGIT_OF[ti];
  if(d===1&&aspect>0.62)score-=0.12;
  if(d!==1&&aspect<0.34)score-=0.12;
  score+=featAdj(d);
  if(!best||score>best.score){if(best&&best.digit!==d)second=Math.max(second,best.score);best={digit:d,score}}
  else if(d!==best.digit)second=Math.max(second,score)});
 if(!best)return null;
 best.margin=best.score-second;return best}
/* 직사각형 안의 연결 덩어리들 (8방향). 각 덩어리의 경계와 비트맵을 돌려준다 */
function componentsIn(B,W,H,x0,y0,x1,y1){
 x0=Math.max(0,Math.round(x0));y0=Math.max(0,Math.round(y0));
 x1=Math.min(W-1,Math.round(x1));y1=Math.min(H-1,Math.round(y1));
 const seen=new Uint8Array((x1-x0+1)*(y1-y0+1)),rw=x1-x0+1,out=[];
 const stack=[];
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
  const si=(y-y0)*rw+(x-x0);if(seen[si]||!B[y*W+x])continue;
  let minx=x,maxx=x,miny=y,maxy=y;const pts=[];stack.length=0;stack.push(x,y);seen[si]=1;
  while(stack.length){const cy=stack.pop(),cx=stack.pop();pts.push(cx,cy);
   if(cx<minx)minx=cx;if(cx>maxx)maxx=cx;if(cy<miny)miny=cy;if(cy>maxy)maxy=cy;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;
    const nx=cx+dx,ny=cy+dy;if(nx<x0||nx>x1||ny<y0||ny>y1)continue;
    const ni=(ny-y0)*rw+(nx-x0);if(seen[ni]||!B[ny*W+nx])continue;seen[ni]=1;stack.push(nx,ny)}}
  const w=maxx-minx+1,h=maxy-miny+1;
  const rows=[];for(let r=0;r<h;r++)rows.push(new Array(w).fill("0"));
  for(let i=0;i<pts.length;i+=2)rows[pts[i+1]-miny][pts[i]-minx]="1";
  out.push({x0:minx,y0:miny,x1:maxx,y1:maxy,w,h,n:pts.length/2,
   rows:rows.map(r=>r.join(""))})}
 return out}
/* --------------------------------------------------------------------------
   임시표(#·b·♮)·점음표 찾기 (1.7.5)
   음표머리 왼쪽에 붙은 작은 기호를 읽지 못하면 조표와 어긋나는 음이 한두 개씩
   틀리게 됩니다. 모양을 9×12 격자로 견주어 #(반음 올림) · b(반음 내림) ·
   ♮(제자리)만 가려냅니다. 확실하지 않으면 아무것도 적용하지 않습니다. */
const ACC_T=[
 [1,[".........","..#...#..","..#...#..",".#######.","..#...#..","..#...#..",".#######.","..#...#..","..#...#..",".........",".........","........."]],
 [-1,[".........","..#......","..#......","..#......","..###....","..#..##..","..#...#..","..#...#..","..#####..","..#......","..#......","........."]],
 [0,[".........",".....#...",".....#...",".#######.","..#..#...","..#..#...","..#..#...",".#######.",".....#...",".....#...",".........","........."]]];
function glyphScore(rows,t){
 const h=rows.length,w=rows[0].length;if(!h||!w)return 0;
 /* 템플릿 여백을 빼고 잉크 영역끼리 견줍니다. 컴포넌트 rows 는 잉크 경계로
    잘려 있어, 여백 포함 템플릿과 그대로 견주면 #와 ♮가 같은 점수가 됩니다. */
 let ty0=1e9,ty1=-1,tx0=1e9,tx1=-1;
 t.forEach((r,y)=>{for(let x=0;x<r.length;x++)if(r[x]==="#"||r[x]==="1"){if(y<ty0)ty0=y;if(y>ty1)ty1=y;if(x<tx0)tx0=x;if(x>tx1)tx1=x}});
 if(ty1<0)return 0;
 const GW=9,GH=12;let diff=0;
 for(let gy=0;gy<GH;gy++)for(let gx=0;gx<GW;gx++){
  const x0=gx*w/GW,x1=(gx+1)*w/GW,y0=gy*h/GH,y1=(gy+1)*h/GH;let s=0,n=0;
  for(let y=Math.floor(y0);y<Math.ceil(y1);y++)for(let x=Math.floor(x0);x<Math.ceil(x1);x++){
   if(y<0||y>=h||x<0||x>=w)continue;n++;if(rows[y][x]==="1")s++}
  const v=n?s/n:0;
  const tty=ty0+Math.floor((gy+0.5)/GH*(ty1-ty0+1)),ttx=tx0+Math.floor((gx+0.5)/GW*(tx1-tx0+1));
  const tv=(t[tty][ttx]==="#"||t[tty][ttx]==="1")?1:0;diff+=Math.abs(v-tv)}
 return 1-diff/(GW*GH)}
function glyphBest(rows){
 let best=null,second=0;
 ACC_T.forEach(([alt,t])=>{const sc=glyphScore(rows,t);
  if(!best||sc>best.score){if(best)second=Math.max(second,best.score);best={alt,score:sc}}
  else second=Math.max(second,sc)});
 if(!best)return null;best.margin=best.score-second;return best}
/* 국소 이진 그림 — 오선(가로로 긴 줄)만 지운 작은 판.
   임시표는 오선을 가로질러 그려져서, 통째로 연결 요소를 찾으면 오선과 붙어
   버립니다. 그래서 좁은 영역을 떠서 ‘가로로 긴 줄’만 지운 뒤 조각을 봅니다. */
function localBin(B,W,H,x0,y0,x1,y1,minRun){
 x0=Math.max(0,Math.floor(x0));y0=Math.max(0,Math.floor(y0));
 x1=Math.min(W-1,Math.ceil(x1));y1=Math.min(H-1,Math.ceil(y1));
 const w=Math.max(1,x1-x0+1),h=Math.max(1,y1-y0+1);
 const a=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)a[y*w+x]=B[(y0+y)*W+(x0+x)];
 for(let y=0;y<h;y++){let run=0;
  for(let x=0;x<=w;x++){const on=(x<w)&&a[y*w+x];
   if(on)run++;else{if(run>=minRun)for(let k=x-run;k<x;k++)a[y*w+k]=0;run=0}}}
 return {a,w,h,x0,y0}}
function unionComps(comps){
 if(!comps.length)return null;
 let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
 comps.forEach(c=>{x0=Math.min(x0,c.x0);y0=Math.min(y0,c.y0);x1=Math.max(x1,c.x1);y1=Math.max(y1,c.y1)});
 const w=x1-x0+1,h=y1-y0+1;if(w<2||h<2||w>200||h>300)return null;
 const rows=[];for(let r=0;r<h;r++)rows.push(new Array(w).fill("0"));
 comps.forEach(c=>{for(let r=0;r<c.h;r++){const sr=c.rows[r];for(let x=0;x<c.w;x++)if(sr[x]==="1")rows[c.y0-y0+r][c.x0-x0+x]="1"}});
 return {rows:rows.map(r=>r.join("")),w,h}}
/* 음표머리 바로 왼쪽의 임시표(#·b·♮) */
function detectAcc(B,W,H,s,h){
 const sp=s.sp;if(!sp)return null;
 const lb=localBin(B,W,H,h.x-1.9*sp,h.y-1.7*sp,h.x-0.08*sp,h.y+1.7*sp,Math.round(1.7*sp));
 const comps=componentsIn(lb.a,lb.w,lb.h,0,0,lb.w-1,lb.h-1);
 const cand=comps.filter(c=>{
  const x0=c.x0+lb.x0,x1=c.x1+lb.x0;
  if(x1>h.x-0.02*sp)return false;
  if(x1-h.x<-2.0*sp)return false;
  const w=c.w/sp,hh=c.h/sp;
  if(w<0.12||w>1.6)return false;
  if(hh<0.35||hh>3.2)return false;
  /* 세로 정렬: 임시표 중심은 머리 높이 근처다(#·♮는 같은 높이, b는 위로 치우침).
     화음의 다른 음 임시표나 이웃 기호를 이 음 것으로 붙이지 않게 멀리 떨어진 조각은 뺀다. */
  const cy=(c.y0+c.y1)/2+lb.y0;
  if(cy<h.y-1.9*sp||cy>h.y+0.95*sp)return false;
  return true});
 if(!cand.length)return null;
 let best=null;
 cand.forEach(c=>{const g=glyphBest(c.rows);if(g&&(!best||g.score>best.score))best={alt:g.alt,score:g.score,margin:g.margin}});
 const u=unionComps(cand);
 if(u){const g=glyphBest(u.rows);if(g&&(!best||g.score>best.score))best={alt:g.alt,score:g.score,margin:g.margin}}
 if(!best||best.score<0.70||best.margin<0.04)return null;
 return best}
/* 음표머리 오른쪽의 점(점음표) */
function detectDot(R,W,H,s,h,rR){
 const sp=s.sp;if(!sp)return 0;
 for(const dx of [0.62,0.78,0.95,1.12]){
  const x=h.x+dx*sp;
  if(rR(x-0.14*sp,h.y-0.14*sp,x+0.14*sp,h.y+0.14*sp)>0.42){
   if(rR(x-0.34*sp,h.y-0.34*sp,x+0.34*sp,h.y+0.34*sp)<0.26)return 1}}
 return 0}
/* 오선 위에 따로 떨어진 글자 덩어리들.
   오선에 닿은 것(기둥·빔 조각)은 글자가 아니므로 뺀다. */
function aboveStaffText(B,W,H,sy){
 const sp=sy.sp,top=sy.top;
 const comps=componentsIn(B,W,H,sy.x1-2.2*sp,Math.max(0,top-3.6*sp),sy.x2+1.2*sp,top-0.05*sp);
 return comps.filter(c=>{
  if(c.y1>top-0.18*sp)return false;                 // 오선·기둥에 붙은 것
  if(c.h<0.5*sp||c.h>2.4*sp)return false;           // 너무 작거나 큰 것
  if(c.w<0.14*sp||c.w>1.7*sp)return false;
  const fill=c.n/(c.w*c.h);if(fill<0.1||fill>0.88)return false;
  return true})}
/* 글자 덩어리들에서 숫자 무리를 찾아 마디 번호 후보로 판단한다.
   bounds: 마디 경계 x 목록. firstSystem: 곡의 첫 줄인지(빠르기 표시와 구분) */
function measureNumbersFromText(comps,sy,firstSystem){
 const sp=sy.sp;
 const digits=[];
 comps.forEach(c=>{
  if(c.h<0.62*sp||c.h>1.95*sp||c.w>1.15*sp)return;
  const o=ocrDigit(c.rows);
  if(o&&o.score>=0.7&&o.margin>=0.025)digits.push({c,digit:o.digit,score:o.score})});
 digits.sort((a,b)=>a.c.x0-b.c.x0);
 /* 나란히 붙은 숫자끼리 한 무리로 (같은 밑줄·비슷한 크기) */
 const groups=[];
 digits.forEach(d=>{
  const g=groups[groups.length-1];
  if(g&&d.c.x0-g.x1<0.6*sp&&Math.abs(d.c.y1-g.y1)<0.3*sp&&
     Math.max(d.c.h,g.h)/Math.min(d.c.h,g.h)<1.45){
   g.parts.push(d);g.x1=d.c.x1;g.y0=Math.min(g.y0,d.c.y0);g.y1=Math.max(g.y1,d.c.y1);
   g.h=Math.max(g.h,d.c.h);g.score=Math.min(g.score,d.score)}
  else groups.push({parts:[d],x0:d.c.x0,x1:d.c.x1,y0:d.c.y0,y1:d.c.y1,h:d.c.h,score:d.score})});
 const out=[];
 groups.forEach(g=>{
  const value=parseInt(g.parts.map(p=>p.digit).join(""),10);
  if(!value||value>999)return;
  const cx=(g.x0+g.x1)/2;
  /* 자리 판단: 줄 앞(왼쪽 끝)이거나 마디선 위여야 마디 번호다.
     줄 한가운데 떠 있는 숫자(운지·잇단음표 숫자 등)는 마디 번호가 아니다. */
  let barIdx=-1,bestD=1e9;
  sy.bounds.forEach((bx,i)=>{const d=Math.abs(cx-bx);if(d<bestD){bestD=d;barIdx=i}});
  const atStart=g.x0<sy.x1+5.5*sp&&g.x1>sy.x1-2.2*sp;
  const atBar=bestD<2.3*sp;
  if(!atStart&&!atBar)return;
  /* 빠르기 표시(♩ = 120)의 숫자와 구분: 바로 왼쪽에 '=' 두 줄이나 음표 기호가 있으면 뺀다 */
  const eq=comps.filter(c=>c.x1<g.x0-0.1*sp&&c.x1>g.x0-2.4*sp&&
    c.w>0.45*sp&&c.h<0.32*sp&&c.y0>g.y0&&c.y1<g.y1+0.2*sp);
  if(eq.length>=2)return;
  if(firstSystem&&value>=40&&!atStart)return;
  out.push({value,x:cx,x0:g.x0,x1:g.x1,y0:g.y0,y1:g.y1,
   bar:atBar?barIdx:0,atStart,score:g.score,src:"ocr"})});
 return out}
/* 벡터 PDF 글자 정보에서 마디 번호 판단 (숫자 글자만, 자리는 같은 기준) */
function measureNumbersFromPdfText(texts,sy,W,H,firstSystem){
 if(!texts||!texts.length)return[];
 const sp=sy.sp,out=[];
 texts.forEach(t=>{
  const s=String(t.str||"").trim();
  if(!/^\d{1,3}$/.test(s))return;
  const x0=t.x*W,x1=(t.x+t.w)*W,y1=t.y*H,y0=y1-(t.h||0.02)*H;
  if(y1>sy.top+0.25*sp||y0<sy.top-4.2*sp)return;      // 오선 바로 위가 아니면 아님
  const cx=(x0+x1)/2;let barIdx=-1,bestD=1e9;
  sy.bounds.forEach((bx,i)=>{const d=Math.abs(cx-bx);if(d<bestD){bestD=d;barIdx=i}});
  const atStart=x0<sy.x1+5.5*sp&&x1>sy.x1-2.2*sp;
  if(!atStart&&bestD>=2.3*sp)return;
  const value=parseInt(s,10);if(!value)return;
  if(firstSystem&&value>=40&&!atStart)return;
  out.push({value,x:cx,x0,x1,y0,y1,bar:bestD<2.3*sp?barIdx:0,atStart,score:1,src:"pdf"})});
 return out}
/* 줄 앞 기호(음자리표·조표·박자표)가 끝나는 x.
   이 안쪽의 기호 조각을 음표로 읽지 않게 음표머리 탐색 시작점을 뒤로 민다. */
function staffSymbolEnd(R,W,H,s,key){
 const sp=s.sp,y0=Math.max(0,Math.round(s.top-1.9*sp)),y1=Math.min(H-1,Math.round(s.bot+1.5*sp));
 const xa=Math.round(s.x1-0.2*sp),xb=Math.round(Math.min(s.x2,s.x1+18*sp));
 const col=x=>{let a=-1,b=-1;for(let y=y0;y<=y1;y++)if(R[y*W+x]){if(a<0)a=y;b=y}return[a,b]};
 const gl=[];let cur=null;
 for(let x=xa;x<=xb;x++){const[a,b]=col(x);
  if(a>=0){if(cur&&x-cur.x1<=1){cur.x1=x;cur.a=Math.min(cur.a,a);cur.b=Math.max(cur.b,b)}
   else{cur={x0:x,x1:x,a,b};gl.push(cur)}}}
 let i=0;while(i<gl.length&&(gl[i].b-gl[i].a)<4.2*sp)i++;   // 음자리표(큰 기호)
 if(i>=gl.length)return s.x1+3.2*sp;
 let end=gl[i].x1;i++;
 const need=Math.abs(key||0);let got=0;
 while(i<gl.length&&got<need){const g=gl[i],h=g.b-g.a,w=g.x1-g.x0+1;
  if(g.x0-end>1.7*sp||h<1.8*sp||h>3.8*sp||w<0.35*sp||w>1.4*sp)break;
  end=g.x1;got++;i++}
 /* 박자표: 위아래 숫자 두 개가 한 덩어리로 잡히거나(높이 약 4칸) C 기호 */
 if(i<gl.length){const g=gl[i],h=g.b-g.a,w=g.x1-g.x0+1;
  if(g.x0-end<1.7*sp&&h>=3.3*sp&&h<=4.8*sp&&w>=0.75*sp&&w<=1.9*sp){end=g.x1;i++}}
 return Math.max(s.x1+3.2*sp,Math.min(end+0.5*sp,s.x1+18*sp))}

/* --------------------------------------------------------------------------
   1.7.11 (플루트 홈티처 1.1.12 OMR 122) — 박자표 · headHeightOk · 붙임줄 · 멀티마디 쉼표
   -------------------------------------------------------------------------- */
/* 박자표 허용값: 2/4 · 3/4 · 4/4 · 6/8 (홈티처 1.1.12 와 같은 네 가지) */
function validTs(nu,de){return (de===2&&(nu===2||nu===3))||(de===4&&(nu>=2&&nu<=5))||(de===8&&(nu===3||nu===6||nu===7||nu===9))} /* 12/8 등 두 자리 분자는 아직 못 읽음 */

/* PDF 글자 정보에서 박자표("4/4" 또는 위아래로 쌓인 한 자리 숫자 두 개) 찾기 */
function detectTimeSigTexts(texts,sy,W,H,xEnd){
 if(!texts||!texts.length)return null;
 const sp=sy.sp,ones=[];
 for(let ti=0;ti<texts.length;ti++){const t=texts[ti],s=String(t.str||"").trim();
  const x0=t.x*W,x1=(t.x+t.w)*W,y1=t.y*H,y0=y1-(t.h||0.02)*H;
  if(x1<sy.x1-1.5*sp||x0>xEnd+2.5*sp||y0>sy.bot+1.6*sp||y1<sy.top-2.8*sp)continue;
  const m=/^([0-9])\s*\/\s*([0-9])$/.exec(s);
  if(m){const nu=+m[1],de=+m[2];if(validTs(nu,de))return{num:nu,den:de,found:true,src:"pdf"};continue}
  if(/^[0-9]$/.test(s))ones.push({digit:+s,x0,x1,y0,y1,cx:(x0+x1)/2});
 }
 for(let i=0;i<ones.length;i++)for(let j=0;j<ones.length;j++){
  const a=ones[i],b=ones[j];if(a===b)continue;
  if(!validTs(a.digit,b.digit))continue;
  if(Math.abs(a.cx-b.cx)>1.1*sp||a.y1>b.y0+0.35*sp||b.y0-a.y1>1.3*sp)continue;
  return{num:a.digit,den:b.digit,found:true,src:"pdf"};
 }
 return null;
}
/* 1.7.11 — 글자 읽기용 국소 이진 그림(줄 지운 R 에서): 오선 줄을 지우면 그 줄을 지나는 숫자가
   위아래 조각으로 잘리므로(4 → 두 조각), 세로 방향으로 lineT 이하의 빈틈을 이어 붙여
   글자 획을 되살립니다. */
function glyphBinLocal(R,W,H,x0,y0,x1,y1,gapMax){
 x0=Math.max(0,Math.floor(x0));y0=Math.max(0,Math.floor(y0));
 x1=Math.min(W-1,Math.ceil(x1));y1=Math.min(H-1,Math.ceil(y1));
 const w=Math.max(1,x1-x0+1),h=Math.max(1,y1-y0+1);
 const a=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)a[y*w+x]=R[(y0+y)*W+(x0+x)]?1:0;
 for(let x=0;x<w;x++){let last=-1;
  for(let y=0;y<h;y++){if(a[y*w+x]){if(last>=0&&y-last-1>0&&y-last-1<=gapMax)for(let k=last+1;k<y;k++)a[k*w+x]=1;last=y}}
 }
 return {a,w,h,x0,y0};
}
/* 음자리표(높이 ≥4.2sp 인 첫 글자 덩어리)가 끝나는 x — 박자표 탐색은 이 뒤에서 시작합니다. */
function headerClefEnd(R,W,H,st){
 const sp=st.sp,y0=Math.max(0,Math.round(st.top-1.9*sp)),y1=Math.min(H-1,Math.round(st.bot+1.5*sp));
 const xa=Math.round(st.x1-0.2*sp),xb=Math.round(Math.min(W-1,st.x1+14*sp));
 const gl=[];let cur=null;
 for(let x=xa;x<=xb;x++){let a=-1,b=-1;for(let y=y0;y<=y1;y++)if(R[y*W+x]){if(a<0)a=y;b=y}
  if(a>=0){if(cur&&x-cur.x1<=1){cur.x1=x;cur.a=Math.min(cur.a,a);cur.b=Math.max(cur.b,b)}else{cur={x0:x,x1:x,a,b};gl.push(cur)}}}
 let i=0;while(i<gl.length&&(gl[i].b-gl[i].a)<4.2*sp)i++;
 if(i<gl.length)return gl[i].x1;
 return st.x1+3.0*sp;
}
/* 줄 머리부(음자리표·조표 뒤)에 위아래로 쌓인 숫자 두 개를 ocrDigit 으로 읽는다.
   확실한 쌍이 없으면 found=false(기본 4/4 유지). */
function detectTimeSig(B,R,W,H,st,xEnd,texts,sy){
 if(!st||!st.sp)return{num:4,den:4,found:false};
 const sp=st.sp;
 const txt=detectTimeSigTexts(texts,sy||{sp,x1:st.x1,top:st.top,bot:st.bot},W,H,xEnd);
 if(txt)return txt;
 const ce=(sy&&sy._clefEnd!=null)?sy._clefEnd:headerClefEnd(R,W,H,st);
 const xa=Math.max(0,Math.round(ce-0.15*sp)),xb=Math.min(W-1,Math.round(Math.min(xEnd,st.x1+18*sp)));
 const ya=Math.max(0,Math.round(st.top-1.1*sp)),yb=Math.min(H-1,Math.round(st.bot+1.1*sp));
 if(xb-xa<sp*0.8||yb-ya<sp*1.5)return{num:4,den:4,found:false};
 const lb=glyphBinLocal(R,W,H,xa,ya,xb,yb,Math.max(3,Math.round(0.115*sp)));
 const comps=componentsIn(lb.a,lb.w,lb.h,0,0,lb.w-1,lb.h-1);
 const digs=[];
 comps.forEach(c=>{
  const w=c.w/sp,h=c.h/sp;
  if(w<0.28||w>1.55||h<0.80||h>2.25)return;
  const fill=c.n/(c.w*c.h);if(fill<0.10||fill>0.90)return;
  const o=ocrDigit(c.rows);if(!o||o.score<0.60||o.margin<0.015)return;
  const y0=c.y0+lb.y0,y1=c.y1+lb.y0,x0=c.x0+lb.x0,x1=c.x1+lb.x0;
  digs.push({digit:o.digit,score:o.score,x0,x1,y0,y1,cx:(x0+x1)/2,cy:(y0+y1)/2});
 });
 let best=null;
 for(let i=0;i<digs.length;i++)for(let j=0;j<digs.length;j++){
  const a=digs[i],b=digs[j];if(a===b)continue;
  if(!validTs(a.digit,b.digit))continue;
  if(a.cy>=b.cy||Math.abs(a.cx-b.cx)>0.75*sp)continue;
  const gap=b.y0-a.y1;
  if(gap<-0.1*sp||gap>0.95*sp)continue;
  const totH=(b.y1-a.y0)/sp;if(totH<2.6||totH>4.9)continue;
  const sc=a.score+b.score;
  if(!best||sc>best.sc||(sc===best.sc&&a.x0<best.x0))best={num:a.digit,den:b.digit,found:true,src:"ocr",sc,x0:a.x0};
 }
 return best?{num:best.num,den:best.den,found:true,src:best.src}:{num:4,den:4,found:false};
}
/* 1.7.12 계열 — 속빈 머리(2분·온음표) 높이 확인(headHeightOk 0.30).
   머리 가운데 띠(x±0.50sp)에서 줄을 지운 잉크가 행 폭의 30% 이상인 행이 끊김 없이 이어진
   길이를 잽니다. 문턱을 0.42로 두면 속빈 머리 구멍 행에서 잉크가 고리 2개뿐이라
   높이가 0.2sp로 재져 2분·온음표가 통째로 버려집니다 → 0.30 으로 낮췄습니다. */
function headHeightOk(R,W,H,x,y,sp){
 const xa=Math.max(0,Math.round(x-0.50*sp)),xb=Math.min(W-1,Math.round(x+0.50*sp));
 const ya=Math.max(0,Math.round(y-1.05*sp)),yb=Math.min(H-1,Math.round(y+1.05*sp));
 const need=Math.max(2,Math.round((xb-xa+1)*0.30));
 let best=0,run=0,gap=0;
 for(let yy=ya;yy<=yb;yy++){
  let hit=0;for(let xx=xa;xx<=xb;xx++)if(R[yy*W+xx])hit++;
  if(hit>=need){run+=1+gap;gap=0;if(run>best)best=run}
  else if(run>0&&gap<1)gap++;else{run=0;gap=0}
 }
 const hS=best/sp;
 /* 이 앱의 음표머리(ScoreRender)는 높이 ≈0.35~0.5sp 로 그려집니다. 너무 낮으면(빔 조각·점) 0.20sp 미만,
    너무 높으면(음자리표·기둥 뭉치) 1.42sp 초과로 걸러 냅니다. */
 return hS>=0.20&&hS<=1.42;
}
/* 붙임줄(타이) 곡선: 같은 줄에서 바로 이어지는 같은 음높이 두 머리 사이에
   위(또는 아래)로 볼록한 가는 잉크 아치가 이어져 있으면 붙임줄로 봅니다.
   곧은 빔·기울어진 빔과 구별하려고 가운데가 양 끝보다 볼록한지(곡률)를 함께 봅니다. */
function detectTieArc(R,W,H,a,b,sp){
 const xa=Math.round(a.x+0.55*sp),xb=Math.round(b.x-0.55*sp);
 if(xb-xa<Math.max(2,Math.round(0.45*sp)))return false;
 for(const dir of [-1,1]){
  const ya=Math.round(dir<0?a.y-2.3*sp:a.y+0.62*sp),yb=Math.round(dir<0?a.y-0.62*sp:a.y+2.3*sp);
  if(ya<0||yb>=H)continue;
  const ys=[];let hit=0,tot=0;
  for(let x=xa;x<=xb;x++){let fy=-1;
   for(let y=ya;y<=yb;y++){if(R[y*W+x]){fy=y;break}}
   if(fy>=0)hit++;tot++;ys.push(fy)}
  if(!tot)continue;
  if(hit/tot<0.72)continue;
  const n=ys.length;
  const val=i=>{let c=0,k=0;const lo=Math.max(0,i-2),hi=Math.min(n-1,i+2);for(let j=lo;j<=hi;j++){if(ys[j]>=0){c+=ys[j];k++}}return k?c/k:NaN};
  const eA=val(0),eB=val(n-1),mid=val(Math.floor(n/2));
  if(!isFinite(eA)||!isFinite(eB)||!isFinite(mid))continue;
  const bulge=(eA+eB)/2-mid;
  if(dir<0&&bulge>=0.16*sp)return true;
  if(dir>0&&bulge<=-0.16*sp)return true;
 }
 return false;
}
/* 멀티마디 쉼표: 음이 하나도 없는 마디 가운데에 굵고 긴 가로 막대(쉼표 블록, 폭 ≥1.15sp)가 있고
   그 위에 숫자가 있으면 그 수만큼의 쉼표 마디로 셉니다. 숫자를 못 읽으면 null(보통 빈 마디). */
function restBlockOf(R,W,H,sy,x0,x1){
 const sp=sy.sp;
 const xa=Math.max(0,Math.round(x0+0.5*sp)),xb=Math.min(W-1,Math.round(x1-0.5*sp));
 const ya=Math.round(sy.top+1.45*sp),yb=Math.round(sy.top+3.45*sp);
 if(xb-xa<sp*1.15||yb>=H||ya<0)return null;
 const need=Math.max(2,Math.round(0.22*sp));
 let best=null,cur=null;
 for(let x=xa;x<=xb;x++){let c=0;for(let y=ya;y<=yb;y++)if(R[y*W+x])c++;
  if(c>=need){if(cur&&x-cur.x1<=1)cur.x1=x;else cur={x0:x,x1:x}}else cur=null;
  if(cur&&(!best||cur.x1-cur.x0>best.x1-best.x0))best={x0:cur.x0,x1:cur.x1};
 }
 if(!best||best.x1-best.x0<1.15*sp)return null;
 /* 막대의 세로 두께 확인 — 가사·음표머리·오선 잔여물과 구분 */
 const xm=Math.round((best.x0+best.x1)/2);let miny=1e9,maxy=-1;
 for(let y=Math.max(0,ya-3);y<=Math.min(H-1,yb+3);y++){if(R[y*W+xm]){if(y<miny)miny=y;if(y>maxy)maxy=y}}
 if(maxy<0)return null;
 const thick=(maxy-miny+1)/sp;if(thick<0.20||thick>1.15)return null;
 /* 위쪽(오선 바로 위)의 숫자 = 쉼표 마디 수 */
 let n=0;
 const ta=Math.max(0,Math.round(sy.top-3.1*sp)),tb=Math.round(sy.top+0.25*sp);
 const tx0=Math.max(0,Math.round(best.x0-2.2*sp)),tx1=Math.min(W-1,Math.round(best.x1+2.2*sp));
 const comps=componentsIn(R,W,H,tx0,ta,tx1,tb).filter(c=>{const w=c.w/sp,h=c.h/sp;return w>=0.25&&w<=1.2&&h>=0.75&&h<=2.2&&c.n/(c.w*c.h)>=0.1});
 if(comps.length){
  comps.sort((a,b)=>a.x0-b.x0);
  const digs=comps.map(c=>{const o=ocrDigit(c.rows);return(o&&o.score>=0.66&&o.margin>=0.02)?o.digit:null});
  if(digs.every(d=>d!=null)&&digs.length<=2){const v=parseInt(digs.join(""),10);if(v>=2&&v<=64)n=v}
 }
 return n>=2?{bar:0,n,x0:best.x0,x1:best.x1}:null;
}

function heads(B,R,W,H,s,rB,rR,xs,xe,clef,exclude,ylim){const sp=s.sp,out=[];const cands=[];
 const LD=0.30;   /* rB 는 0~1 비율 */
 /* 1.7.10 — 오선 검출 영역(bounding box + 상·하 여유폭) 바깥은 아예 읽지 않습니다.
    위: 덧줄 4칸(top-4sp)까지, 아래: 덧줄 3칸(bot+3sp)까지. 그 밖(여백·제목·가사·빈 곳)은 무시. */
 let yLo=Math.max(0,s.top-4.2*sp),yHi=Math.min(H-1,s.bot+3.2*sp);
 if(ylim){yLo=Math.max(yLo,ylim[0]);yHi=Math.min(yHi,ylim[1])}
 const xLo=Math.max(0,Math.round(xs)),xHi=Math.min(W-2,Math.round(Math.min(xe,s.x2+0.4*sp)));
 for(let k=-8;k<=16;k++){const y=s.top+k*sp/2;if(y<yLo||y>yHi)continue;
  for(let x=xLo;x<=xHi;x++){
   const f=rR(x-0.45*sp,y-0.28*sp,x+0.45*sp,y+0.28*sp);
   /* 덧줄 밖 음(오선 위·아래)은 덧줄이 실제로 있어야 음으로 인정합니다.
      가사·셈여림 글자는 덧줄이 없으므로 이 관문에서 걸립니다. */
   if(k<0||k>8){const lk=k<0?2*Math.floor(k/2):2*Math.ceil(k/2);const ly=s.top+lk*sp/2;
    if(rB(x-1.05*sp,ly-0.2*sp,x+1.05*sp,ly+0.2*sp)<LD&&rB(x-0.62*sp,y-0.2*sp,x+0.62*sp,y+0.2*sp)<LD)continue}
   if(f>=0.8){const sl=rR(x-1.2*sp,y-0.15*sp,x-0.75*sp,y+0.15*sp),sr=rR(x+0.75*sp,y-0.15*sp,x+1.2*sp,y+0.15*sp);if(sl>0.6&&sr>0.6)continue;
    // 위아래로 너무 길면(굵은 선/글자) 제외
    const tall=rR(x-0.25*sp,y-0.85*sp,x+0.25*sp,y+0.85*sp);if(tall>0.93)continue;
    if(rR(x-0.2*sp,y-0.45*sp,x+0.2*sp,y-0.3*sp)<0.45||rR(x-0.2*sp,y+0.3*sp,x+0.2*sp,y+0.45*sp)<0.45)continue;
    /* 1.7.10 — 기둥 끝의 깃발(꼬리) 곡선은 머리 한가운데가 비어 있습니다.
       음표머리는 중심 세로줄과 왼쪽 절반이 꽉 차 있어야 합니다. */
    if(rR(x-0.07*sp,y-0.24*sp,x+0.07*sp,y+0.24*sp)<0.72||rR(x-0.42*sp,y-0.1*sp,x-0.16*sp,y+0.1*sp)<0.72)continue;
    cands.push({x,y,k,f,open:false});continue}
   if(f<0.5&&f>0.12){const core=rR(x-0.2*sp,y-0.1*sp,x+0.2*sp,y+0.1*sp);if(core>0.22)continue;
    const L=rR(x-0.62*sp,y-0.18*sp,x-0.33*sp,y+0.18*sp),Rr=rR(x+0.33*sp,y-0.18*sp,x+0.62*sp,y+0.18*sp);if(L<0.45||Rr<0.45)continue;
    const T=rR(x-0.25*sp,y-0.55*sp,x+0.25*sp,y-0.3*sp),Bt=rR(x-0.25*sp,y+0.3*sp,x+0.25*sp,y+0.55*sp);if(T<0.25&&Bt<0.25)continue;
    const outer=rR(x-1.0*sp,y-0.7*sp,x+1.0*sp,y+0.7*sp);if(outer>0.55)continue;
    cands.push({x,y,k,f:0.6+(L+Rr)/10-core,open:true})}}}
 cands.sort((a,b)=>b.f-a.f);const acc=[];
 for(const c of cands){if(acc.some(a=>Math.abs(a.x-c.x)<0.95*sp&&Math.abs(a.y-c.y)<0.8*sp))continue;
  /* 마디 번호·글자 자리와 겹치는 후보는 음표가 아니다 — 버린다 */
  if(exclude&&exclude.some(r=>c.x>r.x0-0.35*sp&&c.x<r.x1+0.35*sp&&c.y>r.y0-0.35*sp&&c.y<r.y1+0.35*sp))continue;
  acc.push(c)}
 // 기둥 확인
 acc.forEach(c=>{let best=0;for(const sd of[1,-1]){for(let dx=0.3;dx<=0.9;dx+=0.1){const x=Math.round(c.x+sd*dx*sp);if(x<1||x>=W-1)continue;let run=0,gap=0,y=Math.round(c.y),dir=sd>0?-1:1;
   while(y>1&&y<H-2){if(B[y*W+x]||B[y*W+x+1]){run+=1+gap;gap=0}else{gap++;if(gap>2)break}y+=dir}best=Math.max(best,run)}
   // 반대 방향 기둥도 허용(겹음)
   for(let dx=0.3;dx<=0.9;dx+=0.1){const x=Math.round(c.x+sd*dx*sp);if(x<1||x>=W-1)continue;let run=0,gap=0,y=Math.round(c.y),dir=sd>0?1:-1;while(y>1&&y<H-2){if(B[y*W+x]||B[y*W+x+1]){run+=1+gap;gap=0}else{gap++;if(gap>2)break}y+=dir}best=Math.max(best,run)}}
  c.stem=best/sp});
 s._acc=acc;const filled=acc.filter(c=>!c.open&&c.stem>=2.2);acc.forEach(c=>{if(c.open&&filled.some(f=>Math.abs(f.x-c.x)<=1.4*sp&&Math.abs(f.y-c.y)<=3.5*sp))return;if(c.open){if(!headHeightOk(R,W,H,c.x,c.y,sp))return;const onLine=c.k%2===0;const e=onLine?Math.max(enclosed(B,W,H,c.x,c.y-0.22*sp,sp),enclosed(B,W,H,c.x,c.y+0.22*sp,sp)):enclosed(B,W,H,c.x,c.y,sp);if(!e)return}if(c.stem>=2.2)out.push(c);else if(c.open&&c.f>=0.66&&c.k>=-3&&c.k<=11)out.push(Object.assign(c,{whole:true}))/* 1.7.11 — headHeightOk 0.30: 속빈 머리(L/R 0.45~0.6)의 f≈0.70 도 온음표로 인정 */});
 return out}
async function analyzePagePass(src,pi,opt,P,texts){
 P=P||{};const KK=P.K||0.84,THR=P.thr||0.09;
 const SAU=P.method==='sauvola';
 const bina=()=>SAU?binarizeSauvola(prep(g),W,H,P.win,P.sk):binarize(prep(g),W,H,KK);
 let c=normCanvas(src);let W=c.width,H=c.height;let g=gray(c);const nz=noiseLevel(g,W,H);const prep=a=>nz>4?blur3(a,W,H):a;let B=bina();
 const ang=skewAngle(B,W,H);if(Math.abs(ang)>=0.1){c=rotate(c,ang);g=gray(c);B=bina()}
 const lines=findLines(B,W,H,THR);let staves=groupStaves(lines);
 /* 오선이 뭉쳐 굵은 띠로 잡혔으면(흐린 스캔) 띠 안에서 5·6줄을 되살려 봅니다 */
 if(!P.noBands&&(staves.length<2||lines.some(l=>l.t>6))){
  const bs=bandStaves(B,W,H,THR);if(bs.length>staves.length)staves=bs}
 staves.forEach(s=>staffExtent(B,W,H,s));
 const sv=staves.filter(s=>s.x2-s.x1>s.sp*12);
 // 사진처럼 선이 굵게 잡히면 더 엄격하게 다시 이진화(음표·조표용)
 let Bs=B,K=KK;if(sv.length&&!P.noStrict&&!SAU){const spm=sv.map(s=>s.sp).sort((a,b)=>a-b)[Math.floor(sv.length/2)];const lim=Math.max(2.5,0.16*spm);let t=lineThick(B,W,H,sv);
  const minK=P.minK||0.78;
  while(t>lim&&K>minK){K-=0.06;if(K<minK)K=minK;const b2=binarize(prep(g),W,H,K);const t2=lineThick(b2,W,H,sv);if(!t2)break;Bs=b2;t=t2}}
 const B0=B;B=Bs;
 const R0=removeLines(B,W,H,sv);const rR0=mkRect(integral(R0,W,H),W,H);
 /* 1.7.10 — 악보가 아닌 선 뭉치(장식 밑줄·표 등)는 여기서 완전히 버립니다 */
 const kept=staves.filter(s=>staffHasMusic(B,R0,W,H,s,rR0));
 if(kept.length!==staves.length)staves=kept;
 const sv2=staves.filter(s=>s.x2-s.x1>s.sp*12);
 const R=removeLines(B,W,H,sv2);const rB=mkRect(integral(B,W,H),W,H),rR=mkRect(integral(R,W,H),W,H);
 // 줄(시스템) 묶기
 const sys=[];const stdList=sv2.filter(s=>!s.tab);sv2.forEach((s,i)=>{const prev=sv2[i-1];let link=false;
  if(prev){const gap=s.top-prev.bot,spm=Math.max(s.sp,prev.sp);const cur=sys[sys.length-1];const curStd=cur?cur.staves.filter(q=>!q.tab).length:0;const curTab=cur?cur.staves.some(q=>q.tab):false;
   const aligned=Math.abs(s.x1-prev.x1)<3.2*spm&&Math.abs(s.x2-prev.x2)<5*spm&&Math.abs(s.sp-prev.sp)<0.28*spm;
   if(gap>-2*spm&&gap<20*spm&&aligned){let mx=0;const xa=Math.max(1,Math.round(Math.min(s.x1,prev.x1)-0.45*spm)),xb=Math.round(Math.max(s.x1,prev.x1)+0.55*spm);
    for(let x=xa;x<=xb;x++)mx=Math.max(mx,colDark(B,W,x,prev.top,s.bot));
    if(typeof window!=='undefined'&&window.__OMRDBG)window.__OMRDBG.push({pi:pi,top:Math.round(s.top),prevTop:Math.round(prev.top),gap:+gap.toFixed(1),spm:+spm.toFixed(1),mx:+mx.toFixed(2),aligned:aligned});
    if(!prev.tab&&s.tab)link=!curTab&&gap<7*spm;
    else if(!prev.tab&&!s.tab&&!curTab&&curStd<8){
     /* 피아노 위·아래 두 줄은 한 세트다. 왼쪽 세로선이 흐리거나 끊겨도
        두 줄 간격이 다음 시스템과의 간격보다 좁은 반복 패턴이면 묶는다.
        (예전에는 간격 8sp 이상 + 세로선 0.92 미만이면 갈라져 왼손이 뒤에 붙었다) */
     const pi2=stdList.indexOf(prev),nextStd=stdList[pi2+2];
     const gapAfter=nextStd?nextStd.top-s.bot:null,gapBefore=pi2>0?prev.top-stdList[pi2-1].bot:null;
     /* 1.7.10 — 두 오선이 위·아래 이웃보다 서로 가깝고(2.2~4.5칸) 좌우 끝이 맞으면 한 세트로 묶습니다(짝수 순번 가정 제거) */
     const pairPattern=stdList.length===2||(gap>=2.2*spm&&gap<4.5*spm&&(gapAfter==null||gap<gapAfter*0.86)&&(gapBefore==null||gap<gapBefore*0.86));
     /* 3줄 이상(현악 4중주·색소폰 4중주 등)은 왼쪽 세로선이 전 줄을 잇는
        경우에만 한 시스템으로 묶는다. 줄마다 따로 있는 단선율 시스템이
        잘못 합쳐져 차례로 울려야 할 마디가 겹치는 일을 막기 위해서다. */
     /* 1.7.5 — 마디선이 두 줄을 꿰뚫는(mx>=0.82) 경우만 한 세트로 봅니다.
        왼쪽 세로선이 흐릴 때의 대비책도 ‘두 줄 간격이 한 세트답게 좁고(4.5칸 미만)
        어느 정도 세로 잉크가 있을 때’로 좁혔습니다 — 예전에는 같은 파트의 다음
        줄(시스템)까지 붙어 마디가 겹쳤습니다(1.7.4 의 사진 인식 손실 원인). */
     link=curStd>=2 ? (mx>=0.82&&gap<15*spm)
        : (mx>=0.82||(pairPattern&&mx>=0.35&&gap>=2.2*spm&&gap<4.5*spm))}}}
  if(link)sys[sys.length-1].staves.push(s);else sys.push({p:pi,staves:[s]})});
 sys.forEach((sy,si)=>{const st=sy.staves;sy.x1=Math.min(...st.map(s=>s.x1));sy.x2=Math.max(...st.map(s=>s.x2));const std=st.find(s=>!s.tab)||st[0];sy.sp=std.sp;sy.top=st[0].top;sy.bot=st[st.length-1].bot;sy.hasTab=st.some(s=>s.tab);sy.hasStd=st.some(s=>!s.tab);
  // 마디선
  const per=st.map((s,j)=>barCands(B,R,W,H,s,rR).filter(b=>{const upOk=b.up<1.35||(j>0&&colDark(B,W,Math.round(b.x),st[j-1].bot,s.top)>0.85);const dnOk=b.dn<1.35||(j<st.length-1&&colDark(B,W,Math.round(b.x),s.bot,st[j+1].top)>0.85);const ok=upOk&&dnOk&&(s.tab||b.head<0.6);return ok}));
  let bd=barBounds(st,sy,per);
  /* 흐린 스캔: 마디선을 거의 못 찾았거나(2마디 이하) 기둥까지 잡혀 너무 많으면
     ‘한 마디 폭(약 27칸)’을 바탕으로 줄을 고르게 나누고, 근처의 진짜 마디선에 붙입니다 */
  if(!st.some(s=>s.tab)&&(sy.x2-sy.x1)>sy.sp*40&&(bd.length<=2||bd.length>7)){
   const cands=[];st.forEach(s=>barCands(B,R,W,H,s,rR,true).forEach(b=>{if(b.x>sy.x1+1.5*sy.sp&&b.x<sy.x2-1.0*sy.sp)cands.push(b.x)}));
   bd=gridBars(sy,cands)}
  sy.bounds=bd;sy.auto=bd.slice();
  /* 조표 먼저 판단 — 줄 앞 기호 구간을 정해 그 안쪽을 음표로 읽지 않기 위해서다 */
  const fs=st.find(q=>!q.tab);
  sy.key=fs?detectKey(R,W,H,fs,Math.min(bd[1]||fs.x1+14*fs.sp,fs.x1+14*fs.sp)):0;
  /* 1.7.11 — 박자표 읽기(2/4·3/4·4/4·6/8). 못 찾으면 found=false → 기본 4/4 */
  sy.timeSig=(function(){if(!fs)return{num:4,den:4,found:false};sy._clefEnd=headerClefEnd(R,W,H,fs);const hx=Math.max(fs.x1+3.2*fs.sp,Math.min(staffSymbolEnd(R,W,H,fs,sy.key),(bd[1]||fs.x2)-1.6*fs.sp));return detectTimeSig(B,R,W,H,fs,hx+1.6*fs.sp,texts,sy)})();
  /* 마디 번호·글자 판단: 오선 위 글자 덩어리와 벡터 PDF 글자 정보를 함께 본다.
     숫자는 마디 번호로 기록하고, 글자 자리는 음표머리 후보에서 뺀다. */
  const firstSystem=(pi===0&&si===0);
  const textComps=sy.hasStd?aboveStaffText(B,W,H,sy):[];
  let mNos=measureNumbersFromText(textComps,sy,firstSystem);
  const pdfNos=measureNumbersFromPdfText(texts,sy,W,H,firstSystem);
  if(pdfNos.length)mNos=pdfNos.concat(mNos.filter(m=>!pdfNos.some(p=>p.bar===m.bar)));
  sy.measureNos=mNos;
  const startNo=mNos.filter(m=>m.bar===0).sort((a,b)=>b.score-a.score)[0];
  sy.measureStart=startNo?startNo.value:null;
  const exclude=textComps.map(c=>({x0:c.x0,y0:c.y0,x1:c.x1,y1:c.y1}));
  (texts||[]).forEach(t=>{const s2=String(t.str||"").trim();
   if(/^\d+$/.test(s2)||/^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’.-]{1,}$/.test(s2))
    exclude.push({x0:t.x*W,y0:(t.y-(t.h||0.02))*H,x1:(t.x+t.w)*W,y1:t.y*H})});
  sy.exclude=exclude;
  // 음표머리 (오선보)
  sy.heads=[];const stdN=st.filter(q=>!q.tab).length;st.forEach((s,j)=>{if(s.tab)return;
   let clefX=staffSymbolEnd(R,W,H,s,sy.key);
   clefX=Math.max(s.x1+3.2*s.sp,Math.min(clefX,(bd[1]||s.x2)-1.6*s.sp));
   /* 1.7.10 — 큰보표(피아노 두 줄)에서 한 오선의 탐색 높이가 이웃 오선을 침범하지 않게
      두 오선 사이의 가운데에서 자릅니다(검출 영역 bounding box 바깥 무시). */
   let ylim=null;if(st.length>1){const sp0=s.sp;let lo2=s.top-4.2*sp0,hi2=s.bot+3.2*sp0;
    if(j>0)lo2=Math.max(lo2,(st[j-1].bot+s.top)/2);if(j<st.length-1)hi2=Math.min(hi2,(s.bot+st[j+1].top)/2);ylim=[lo2,hi2]}
   const hs=heads(B,R,W,H,s,rB,rR,clefX,s.x2-0.6*s.sp,null,exclude,ylim);
   /* 자리표를 실제로 음높이 기준에 씁니다. 읽힌 자리표가 우선이고,
      못 읽었을 때는 예전 규칙으로 떨어집니다.
      1.7.12 보강: 큰보표(피아노 두 줄)는 왼쪽 큰 묶음줄(브레이스)이 아래 줄의 낮은음자리표와
      이어져 자리표 높이를 방해하므로 예전 규칙(위=높은음자리표, 아래=낮은음자리표)을 씁니다.
      단선 낮은음자리표(첼로·베이스)와 총보(3줄 이상)의 낮은음자리표 파트는 읽힌 자리표를 씁니다.
      알토·테너(C자리표)는 아직 구분 못 합니다. */
   sy.clefs=sy.clefs||[];const clefT=clefOf(R,W,H,s).type;const stdIx=st.filter(q=>!q.tab).indexOf(s);
   const effClef=stdN===2?(stdIx===1?'bass':'treble'):(clefT||(stdN>2?'treble':null));
   sy.clefs[stdIx]=effClef;
   const bass=effClef==='bass'||(effClef==null&&stdN===2&&stdIx===1);
   /* 1.7.5 — 임시표(#·b·♮)와 점음표를 음표머리마다 확인해 음높이·길이에 반영 */
   hs.forEach(h=>{const a=detectAcc(B,W,H,s,h);if(a){h.acc=1;h.alt=a.alt}h.dot=detectDot(R,W,H,s,h,rR)?1:0;
    const d=(bass?26:38)-h.k;const oc=Math.floor(d/7),stp=((d%7)+7)%7;h.step=stp;h.midi=DIA[stp]+12*(oc+1)+(h.alt||0);h.staff=j;h.staffNo=(st.filter(q=>!q.tab).indexOf(s)+1)||1;sy.heads.push(h)})});
  sy.heads.sort((a,b)=>a.x-b.x);
  /* 1.7.11 — 붙임줄(타이) 곡선: 같은 줄에서 바로 이어지는 같은 음높이 두 머리 사이에 볼록한 아치가 있으면 tieNext */
  (function(){const byS={};sy.heads.forEach(h=>{const k=h.staffNo||1;(byS[k]=byS[k]||[]).push(h)});
   Object.keys(byS).forEach(k=>{const arr=byS[k].slice().sort((a,b)=>a.x-b.x);
    /* 화음 붙임줄·온음표 붙임줄도 잡도록, 바로 다음 머리가 아니라
       같은 음높이로 가장 먼저 이어지는 머리와 짝짓습니다. */
    arr.forEach(a=>{
     const b=arr.find(q=>q.x>a.x+1.0*sy.sp&&q.x-a.x<=12*sy.sp&&q.midi===a.midi&&Math.abs(q.y-a.y)<=0.55*sy.sp);
     if(b&&detectTieArc(R,W,H,a,b,sy.sp))a.tieNext=1})});
  })();
  /* 1.7.11 — 멀티마디 쉼표(음이 없고 가운데 굵은 막대 + 숫자) 찾기 */
  sy.multiRests=[];
  if(sy.hasStd&&sy.bounds&&sy.bounds.length>1){
   for(let j=0;j<sy.bounds.length-1;j++){
    const x0=sy.bounds[j],x1=sy.bounds[j+1];
    if(sy.heads.some(h=>h.x>x0+0.2*sy.sp&&h.x<x1-0.2*sy.sp))continue;
    const rb=restBlockOf(R,W,H,sy,x0,x1);
    if(rb){rb.bar=j;sy.multiRests.push(rb)}
   }
  }
  // 첫 마디 음표 시작 위치(음자리표·조표 건너뛰기)
  const fh=sy.heads.find(h=>h.x<bd[1]);sy.cstart=fh?Math.max(sy.x1+2*sy.sp,fh.x-0.9*sy.sp):Math.min(sy.x1+(sy.hasStd?6:4)*sy.sp,(bd[0]+bd[1])/2)});
 // 화면용 세로 범위
 sys.forEach((sy,i)=>{sy.y0=Math.max(0,sy.top-5*sy.sp);sy.y1=Math.min(H,sy.bot+5*sy.sp);const nx=sys[i+1];if(nx){const m=(sy.bot+nx.top)/2;if(sy.y1>m)sy.y1=m;if(nx.top-5*nx.sp<m)nx._y0=m}if(sy._y0!=null)sy.y0=Math.max(sy.y0,sy._y0)});
 const img=c.toDataURL("image/jpeg",0.86);
 /* 이 쪽에서 오선이 차지한 세로 범위 — 쪽 전체에서 어디까지 읽었는지 재는 데 씁니다 */
 const ink=inkExtent(B,W,H);
 const top0=sys.length?Math.min(...sys.map(s=>s.top)):0;
 const bot0=sys.length?Math.max(...sys.map(s=>s.bot)):0;
 const span=Math.max(1,ink.last-ink.first+1);
 const cover=sys.length?Math.max(0,Math.min(1,(bot0-top0+1)/span)):0;
 const barsOf=sys.reduce((a,s)=>a+Math.max(0,(s.bounds?s.bounds.length-1:0)),0);
 const headsN=sys.reduce((a,s)=>a+(s.heads?s.heads.length:0),0);
 const page={dbgLines:lines.map(l=>[Math.round(l.y),l.t,Math.round(l.w)]),w:W,h:H,img,angle:ang,noise:nz,K:KK,thr:THR,lines:lines.length,staves:sv2.length,
  systems:sys.length,coverage:cover,bars:barsOf,ink:{first:ink.first,last:ink.last}};
 if(opt&&opt.debug){const bc=document.createElement('canvas');bc.width=W;bc.height=H;const bx=bc.getContext('2d'),id=bx.createImageData(W,H);for(let i=0;i<W*H;i++){const v=B[i]?0:255;id.data[i*4]=id.data[i*4+1]=id.data[i*4+2]=v;id.data[i*4+3]=255}bx.putImageData(id,0,0);page.bin=bc.toDataURL('image/png');page.rR=rR;page.rB=rB;page.sv2=sv2;page.BB=B}
 return{page,systems:sys,bars:barsOf,coverage:cover,heads:headsN,mNos:sys.reduce((a,sy)=>a+(sy.measureNos?sy.measureNos.length:0),0)}}
/* 오선다발이 있는 행의 세로 범위(쪽의 위·아래 끝) */
function inkExtent(B,W,H){let first=-1,last=-1;const lim=Math.max(6,W*0.05);
 for(let y=0;y<H;y++){let c2=0;const o=y*W;for(let x=0;x<W;x++)if(B[o+x]){if(++c2>=lim)break}
  if(c2>=lim){if(first<0)first=y;last=y}}
 return{first:first<0?0:first,last:last<0?H-1:last}}
/* 한 쪽 분석 — 기본 설정으로 읽고, 줄을 놓쳤거나 마디선이 빠졌으면
   문턱·이진화를 바꿔 두 번 더 읽은 뒤 가장 많이 읽힌 결과를 씁니다.
   (사진처럼 위·아래 노출이 다른 쪽은 이 두 번째 읽기에서 살아납니다) */
/* 1.7.10 — 빈 마디(음이 하나도 없는 마디)를 크게 깎아, 오선을 잘못 붙여 ‘마디 수’만
   부풀린 패스가 이기지 않게 했습니다. */
function omrScore(R){const eb=R&&R.systems?emptyBars(R).n:0;return (R.bars||0)*200+(R.heads||0)*100+(R.coverage||0)*40+(R.mNos||0)*5-eb*500}
/* 빈 마디(음이 하나도 안 읽힌 마디) 수 — 문턱이 안 맞아 통째로 놓친 곳 */
function emptyBars(A){
 let n=0,tot=0;
 (A.systems||[]).forEach(sy=>{
  if(!sy.hasStd||!sy.bounds)return;
  for(let j=0;j<sy.bounds.length-1;j++){
   /* 1.7.11 — 멀티마디 쉼표 마디는 ‘빈 마디(못 읽음)’가 아닙니다 */
   if((sy.multiRests||[]).some(m=>m.bar===j))continue;
   tot++;
   if(!sy.heads.some(h=>h.x>sy.bounds[j]&&h.x<sy.bounds[j+1]))n++}});
 return {n,tot}}
/* 다른 패스에서 읽힌 음을 ‘비어 있던 마디’에만 옮겨 와 채웁니다.
   문턱이 다른 두 패스는 서로 다른 음을 놓치므로, 비어 있는 자리만 메우면
   놓친 음이 살아나고 엉뚱한 음이 늘어나는 위험은 작습니다. */
function fillEmptyBars(best,others){
 let added=0;
 (best.systems||[]).forEach((sy,si)=>{
  if(!sy.hasStd||!sy.bounds||sy.bounds.length<2)return;
  others.forEach(o=>{
   const os=o.systems&&o.systems[si];
   if(!os||!os.bounds||os.bounds.length!==sy.bounds.length)return;
   if(Math.abs((os.top||0)-(sy.top||0))>os.sp*1.2)return;
   for(let j=0;j<sy.bounds.length-1;j++){
    const x0=sy.bounds[j],x1=sy.bounds[j+1];
    if(sy.heads.some(h=>h.x>x0&&h.x<x1))continue;
    const cand=os.heads.filter(h=>h.x>x0+0.2*sy.sp&&h.x<x1-0.2*sy.sp);
    if(!cand.length||cand.length>8)continue;
    cand.forEach(h=>{if(!sy.heads.some(q=>Math.abs(q.x-h.x)<0.55*sy.sp&&Math.abs(q.y-h.y)<0.5*sy.sp)){sy.heads.push(h);added++}})
   }});
  sy.heads.sort((a,b)=>a.x-b.x)});
 return added}
async function analyzePage(src,pi,opt,texts){
 let A=await analyzePagePass(src,pi,opt,(opt&&opt.pass0)||{K:0.84,thr:0.09},texts);A.page.pass='A';if(opt&&opt.pass0)return A;
 const thin=A.systems.filter(s=>s.bounds&&s.bounds.length<=2).length;
 const eb=emptyBars(A);
 const bad=A.systems.length===0||A.coverage<0.62||thin>0||(A.systems.length>1&&A.bars<A.systems.length*2)||(eb.tot>0&&eb.n/eb.tot>0.18);
 const tried=[];
 if(bad){
  let best=A;
  const cands=[{K:0.92,thr:0.06,pass:'B'},{K:0.76,thr:0.10,pass:'C'},{method:'sauvola',pass:'D'}];
  for(const P of cands){
   let R2;try{await new Promise(r=>setTimeout(r,0));R2=await analyzePagePass(src,pi,opt,P,texts)}catch(e){continue}
   if(R2.systems.length)R2.page.pass=P.pass;
   tried.push(R2);
   if(omrScore(R2)>omrScore(best))best=R2;
   if(best.coverage>=0.85&&best.bars>=best.systems.length*3&&best.heads>0&&emptyBars(best).n===0)break;
  }
  A=best;
 }
 /* 비어 있던 마디를 다른 패스의 읽기로 메우고 점수를 다시 매깁니다 */
 if(tried.length){
  const add=fillEmptyBars(A,tried);
  if(add){A.heads=A.systems.reduce((a,s)=>a+(s.heads?s.heads.length:0),0);A.page.filled=add}
 }
 return A}
O.analyze=async function(srcs,prog,opt){opt=opt||{};const om={pages:[],systems:[],key:0,coverage:1,pagesRead:0,sheets:srcs.length};
 /* 양면(2쪽 합본) 한 장은 왼쪽·오른쪽을 잘라 각각 독립된 쪽으로 읽습니다.
    (통째로 읽으면 두 쪽이 한 오선으로 엉키고 워터마크·좁은 폭 때문에 일부만 읽힙니다) */
 const vp=[];const allTexts=opt.texts||[];
 for(let i=0;i<srcs.length;i++){const s=srcs[i];const w=s.naturalWidth||s.width,h=s.naturalHeight||s.height;
  const tx=allTexts[i]||null;
  if(opt.split!=='off'&&isSpread(s)){const cw=Math.floor(w/2);
   const adj=(lo,hi)=>tx?tx.filter(t=>t.x>=lo&&t.x+t.w<=hi).map(t=>Object.assign({},t,{x:(t.x-lo)*2,w:t.w*2})):null;
   vp.push({c:cropCanvas(s,0,cw,h),pp:i,half:'L',texts:adj(0,0.5)});
   vp.push({c:cropCanvas(s,cw,w-cw,h),pp:i,half:'R',texts:adj(0.5,1)});}
  else vp.push({c:s,pp:i,half:null,texts:tx})}
 for(let i=0;i<vp.length;i++){if(prog)prog(i+1,vp.length);await new Promise(r=>setTimeout(r,10));const r=await analyzePage(vp[i].c,i,opt,vp[i].texts);
  r.page.src=vp[i].pp;r.page.half=vp[i].half;r.systems.forEach(s=>{s.half=vp[i].half});
  om.pages.push(r.page);r.systems.forEach(s=>om.systems.push(s))}
 om.pagesRead=om.pages.filter(p=>p.systems>0).length;
 om.coverage=om.pages.length?om.pages.reduce((a,p)=>a+(p.coverage||0),0)/om.pages.length:0;
 om.barsRead=om.pages.reduce((a,p)=>a+(p.bars||0),0);
 const ks={};om.systems.forEach(s=>{if(s.hasStd)ks[s.key]=(ks[s.key]||0)+1});const kb=Object.keys(ks).sort((a,b)=>ks[b]-ks[a])[0];om.key=kb!=null?+kb:0;
 /* 1.7.11 — 박자표: 판독된 시스템 중 가장 많이 나온 값(2/4·3/4·4/4·6/8), 없으면 4/4 */
 const tsc={};let tsBest=null,tsN=0;om.systems.forEach(s=>{if(s.timeSig&&s.timeSig.found){const k2=s.timeSig.num+'/'+s.timeSig.den;tsc[k2]=(tsc[k2]||0)+1;if(tsc[k2]>tsN){tsN=tsc[k2];tsBest=s.timeSig}}});
 om.num=tsBest?tsBest.num:4;om.den=tsBest?tsBest.den:4;om.tsFound=!!tsBest;om.omrV=OMR_VER;
 om.measureNos=[];om.systems.forEach((sy,si2)=>{(sy.measureNos||[]).forEach(m=>om.measureNos.push({system:si2,bar:m.bar,value:m.value,src:m.src}))});
 O.score(om);return om};
O.score=function(om){let bars=0,withH=0,tooMany=0,n=0,inRange=0;
 om.systems.forEach(sy=>{if(!sy.hasStd)return;for(let j=0;j<sy.bounds.length-1;j++){bars++;const hs=sy.heads.filter(h=>h.x>sy.bounds[j]&&h.x<sy.bounds[j+1]);if(hs.length||(sy.multiRests||[]).some(m=>m.bar===j))withH++;if(hs.length>28)tooMany++;n+=hs.length;hs.forEach(h=>{if(h.midi>=28&&h.midi<=108)inRange++})}});
 om.stdBars=bars;om.nHeads=n;om.conf=bars?withH/bars:0;om.play=bars>0&&om.conf>=0.65&&tooMany<=bars*0.1&&(n?inRange/n:0)>=0.85;om.tabOnly=bars===0&&om.systems.length>0;return om};
// 조표: 0 없음, +n 샵 n개, -n 플랫 n개
const SH_ORDER=[3,0,4,1,5,2,6],FL_ORDER=[6,2,5,1,4,0,3];// F C G D A E B / B E A D G C F (step index C=0)
function keyAdj(step,key){if(key>0)return SH_ORDER.slice(0,key).includes(step)?1:0;if(key<0)return FL_ORDER.slice(0,-key).includes(step)?-1:0;return 0}
O.toggleBar=function(om,si,x){const sy=om.systems[si];if(!sy)return;const b=sy.bounds;let k=-1,bd=1e9;for(let i=1;i<b.length-1;i++){const d=Math.abs(b[i]-x);if(d<bd){bd=d;k=i}}
 if(k>0&&bd<1.2*sy.sp){b.splice(k,1);return"del"}if(x<=b[0]+sy.sp||x>=b[b.length-1]-sy.sp)return null;b.push(x);b.sort((p,q)=>p-q);return"add"};
O.build=function(om,o){const num=o.num||om.num||4,den=o.den||om.den||4,barQ=num*4/den,pick=o.pickup||0,key=o.key||0;const bars=[];
 const SHt={pages:om.pages.map(p=>({w:p.w,h:p.h})),systems:[],bars:[],cx0:1e9,cx1:-1e9,imgs:om.pages.map(p=>p.img)};
 const usePitch=om.play&&o.notes!==false;let nNotes=0;
 /* 안전망: 분석 단계에서 피아노 위·아래 줄이 별도 시스템으로 갈라졌으면 여기서 다시 묶는다.
    갈라진 채 두면 왼손 마디가 오른손 마디 뒤에 이어 붙어 동시에 울리지 않는다.
    아래 줄 음은 높은음자리로 읽힌 상태이므로 낮은음자리 기준으로 음높이를 다시 계산한다. */
 const systems=[];const isSingle=sy=>sy.hasStd&&!sy.hasTab&&sy.staves.filter(q=>!q.tab).length===1;
 /* 안전망 일반화: 갈라진 단선 시스템이 2~8개 연속이면 한 시스템의 여러 줄로
    다시 묶는다(2줄=피아노, 3·4줄 이상=합주 총보). 내부 간격이 바깥 간격보다
    뚜렷이 좁을 때만 묶어, 차례로 이어지는 단선율 시스템은 건드리지 않는다. */
 for(let i=0;i<om.systems.length;){
  const sy=om.systems[i];let merged=null,runLen=0;
  if(isSingle(sy)){
   const run=[sy];
   while(run.length<8&&i+run.length<om.systems.length){
    const nx=om.systems[i+run.length],pv=run[run.length-1];
    if(!isSingle(nx)||nx.p!==sy.p)break;
    const spm=Math.max(pv.sp,nx.sp),gap=nx.top-pv.bot;
    const aligned=Math.abs(pv.x1-nx.x1)<3.2*spm&&Math.abs(pv.x2-nx.x2)<5*spm&&Math.abs(pv.sp-nx.sp)<0.28*spm;
    if(!aligned||gap<2.2*spm||gap>=5.5*spm)break;   /* 1.7.5 — 한 세트(피아노 두 줄) 간격만 */

    run.push(nx)}
   if(run.length>=2){
    const gaps=[];for(let k=1;k<run.length;k++)gaps.push(run[k].top-run[k-1].bot);
    const maxIn=Math.max.apply(null,gaps);
    const before=om.systems[i-1],after=om.systems[i+run.length];
    const gapBefore=before&&before.p===sy.p?sy.top-before.bot:null;
    const gapAfter=after&&after.p===sy.p?after.top-run[run.length-1].bot:null;
    const wholePage=om.systems.length===run.length;
    const pattern=wholePage||(gapAfter!=null&&maxIn<gapAfter*0.86)||(gapBefore!=null&&maxIn<gapBefore*0.86);
    if(pattern){
     runLen=run.length;
     const heads=[];
     run.forEach((rs,ri)=>{rs.heads.forEach(h=>{
      /* 아래 줄이 높은음자리표로 읽혔으면 낮은음자리표로 강제하지 않습니다.
         임시표(alt)도 다시 계산할 때 빠뜨리지 않습니다(예전에는 자연음으로 돌아갔음). */
      if(run.length===2&&ri===1&&!(rs.clefs&&rs.clefs[0]==='treble')){const d=26-h.k,oc=Math.floor(d/7),stp=((d%7)+7)%7;
       heads.push(Object.assign({},h,{staff:1,staffNo:2,step:stp,midi:DIA[stp]+12*(oc+1)+(h.alt||0)}))}
      else heads.push(Object.assign({},h,{staff:ri,staffNo:ri+1}))})});
     const boundsSys=run.find(rs=>rs.bounds&&rs.bounds.length>1)||sy;
     merged=Object.assign({},sy,{
      staves:run.reduce((a,rs)=>a.concat(rs.staves),[]),
      heads:heads.sort((a,b)=>a.x-b.x),
      bounds:boundsSys.bounds,
      cstart:Math.min.apply(null,run.map(rs=>rs.cstart||rs.x1)),
      top:sy.top,bot:run[run.length-1].bot,
      y0:Math.min.apply(null,run.map(rs=>rs.y0!=null?rs.y0:rs.top)),
      y1:Math.max.apply(null,run.map(rs=>rs.y1!=null?rs.y1:rs.bot)),
      hasStd:true,hasTab:false})}}}
  if(merged){systems.push(merged);i+=runLen}else{systems.push(sy);i++}}
 /* 마디 번호 기준: 줄 앞 숫자를 읽었으면 그 숫자가 그 줄 첫 마디 번호다.
    다음 줄 숫자와 어긋나면(마디를 놓쳤거나 더 읽었으면) 숫자 쪽을 믿고
    번호를 다시 맞추되, 어긋난 사실은 measureCheck 에 남긴다.
    거꾸로 가는 숫자(오인식)는 버리고 세던 대로 센다. */
 let nextNo=null,prevStartNo=null;const measureCheck=[];
 const anchors=systems.map(sy=>sy.measureStart!=null?sy.measureStart:null);
 systems.forEach((sy,si)=>{const pg0=om.pages[sy.p]||{w:1,h:1};const PW=pg0.w||1,PH=pg0.h||1;
  let sysStartNo;
  if(sy.measureStart!=null&&(prevStartNo==null||sy.measureStart>prevStartNo)){
   const later=anchors.slice(si+1).find(a=>a!=null);
   if(si===0&&nextNo==null&&sy.measureStart>40&&!(later!=null&&later>sy.measureStart)){
    sysStartNo=1; /* 첫 줄 큰 숫자는 빠르기 표시일 가능성이 커서 기준으로 쓰지 않는다 */
   }else{
    sysStartNo=sy.measureStart;
    if(nextNo!=null&&sysStartNo!==nextNo)measureCheck.push({system:si,expected:nextNo,found:sysStartNo});
   }
  }else sysStartNo=nextNo==null?1:nextNo;
  prevStartNo=sysStartNo;let curNo=sysStartNo;
  const barAnchors={};(sy.measureNos||[]).forEach(m=>{if(m.bar>0)barAnchors[m.bar]=m.value});
  SHt.systems.push({p:sy.p,y0:sy.y0,y1:sy.y1,half:sy.half||null,pp:(pg0.src!=null)?pg0.src:sy.p});SHt.cx0=Math.min(SHt.cx0,sy.x1-2.2*sy.sp);SHt.cx1=Math.max(SHt.cx1,sy.x2+1.2*sy.sp);const sp=sy.sp,b=sy.bounds;
  /* 재생선(1.4.3) — 이 줄의 세로 범위를 쪽 높이에 대한 비율로. 오선 위·아래로 조금 넉넉히 잡습니다 */
  const by0=Math.max(0,(sy.top-1.5*sp)/PH),by1=Math.min(1,(sy.bot+1.5*sp)/PH);
  for(let j=0;j<b.length-1;j++){const x0=b[j],x1=b[j+1];
   if(j>0&&barAnchors[j]!=null&&barAnchors[j]>curNo-1){
    if(barAnchors[j]!==curNo)measureCheck.push({system:si,bar:j,expected:curNo,found:barAnchors[j]});
    curNo=barAnchors[j]}
   const thisNo=curNo;curNo++;const isP=bars.length===0&&pick>0;const q=isP?pick*4/den:barQ;const slots=isP?pick:num;
   const start=j===0?Math.max(x0+0.5*sp,sy.cstart):x0+0.6*sp,end=Math.max(start+sp,x1-0.6*sp);
   const evs=[];const hs=usePitch?sy.heads.filter(h=>h.x>x0+0.2*sp&&h.x<x1-0.2*sp):[];
    /* 임시표 마디 내 유지: 같은 줄·같은 음자리(k)의 뒤 음은 임시표가 없어도
       마디 끝까지 그 임시표를 이어받습니다. 마디가 바뀌면 조표로 돌아갑니다. */
    (function(){const state={};
     hs.slice().sort((a,b)=>a.x-b.x||a.k-b.k).forEach(h=>{
      const sn=h.staffNo||((h.staff||0)+1),dk=sn+':'+h.k,nat=h.midi-(h.alt||0);
      if(h.acc){state[dk]=h.alt||0;h._midiEff=nat+(h.alt||0)}
      else if(dk in state)h._midiEff=nat+state[dk];
      else h._midiEff=nat+keyAdj(h.step,key)})})();
   /* 1.7.11 — 멀티마디 쉼표: 이 마디가 N마디 쉼표 블록이면 N개의 빈 마디로 펼칩니다 */
   const mmR=(sy.multiRests||[]).filter(m=>m.bar===j)[0];const mm=(mmR&&hs.length===0)?Math.max(1,Math.min(64,mmR.n|0)):1;
   if(hs.length){
    /* 박자 양자화: 줄마다 따로 열을 만들고, 마디 전체에 하나의 박자 격자를 맞춰
       위·아래 줄 열을 같은 격자에 올린다. 음표머리 x가 줄마다 조금 어긋나도
       같은 박자면 같은 위치로 합쳐 양손이 동시에 울린다.
       격자 칸 수는 양쪽 줄 열 수 합이 아니라 한 줄 최대 열 수로 정한다
       (합으로 정하면 왼손 음이 오른손 음 사이로 끼어들어 번갈아 울린다). */
    hs.forEach(h=>{if(sy.staves.length>=2&&h.staff>=0)h.staffNo=h.staff+1});
    const rawCols=[];const byStaff={};
    hs.slice().sort((a,b)=>a.x-b.x).forEach(h=>{const sn=h.staffNo||((h.staff||0)+1);const arr=byStaff[sn]||(byStaff[sn]=[]);const c=arr[arr.length-1];
     if(c&&h.x-c.x0<1.0*sp)c.h.push(h);else{const nc={x0:h.x,h:[h],staff:sn};arr.push(nc);rawCols.push(nc)}});
    rawCols.forEach(c=>c.x=c.h.reduce((a,h)=>a+h.x,0)/c.h.length);
    let S=slots;const maxPer=Math.max.apply(null,Object.keys(byStaff).map(k=>byStaff[k].length));while(S<maxPer)S*=2;
    let cols=null,unit=q/S;
    for(let attempt=0;attempt<5;attempt++){
     unit=q/S;let best=null;const baseSlotW=Math.max(sp,(x1-x0)/S);
     for(let slotW=baseSlotW*0.62;slotW<=baseSlotW*1.08;slotW+=Math.max(1,sp*0.05)){
     const ph0=start-slotW*0.3,ph1=start+slotW*1.05,phStep=Math.max(1,sp*0.08);
     for(let phase=ph0;phase<=ph1;phase+=phStep){let score=Math.pow((phase-start)/slotW,2)*0.01+Math.pow((slotW-baseSlotW)/baseSlotW,2)*0.02;const seen={};
      const cand=rawCols.map(c=>{let pos=Math.round((c.x-phase)/slotW);pos=Math.max(0,Math.min(S-1,pos));
       const dx=c.x-(phase+pos*slotW);score+=Math.pow(dx/slotW,2);
       const kk=c.staff+":"+pos;if(seen[kk])score+=4;seen[kk]=1;
       return{x:c.x,h:c.h,staff:c.staff,pos:pos}});
      if(!best||score<best.score)best={score:score,cols:cand}}}
     cols=best.cols;
     const seen2={};let collide=false;
     cols.forEach(c=>{const kk=c.staff+":"+c.pos;if(seen2[kk])collide=true;seen2[kk]=1});
     if(!collide)break;S*=2}
    /* 음 길이는 같은 줄의 다음 열까지로 잡는다. 오른손이 잘게 움직여도
       왼손 긴 음이 중간에 끊기지 않는다. */
    Object.keys(byStaff).forEach(k=>{const arr=cols.filter(c=>String(c.staff)===k).sort((a,b)=>a.pos-b.pos);
     arr.forEach((c,i)=>{const nextPos=i+1<arr.length?arr[i+1].pos:S;c.noteDur=Math.max(unit,(nextPos-c.pos)*unit)})});
    const grouped=[];cols.slice().sort((a,b)=>a.pos-b.pos||a.x-b.x).forEach(c=>{const g=grouped[grouped.length-1];
     if(g&&g.pos===c.pos){g.cols.push(c);g.x=(g.x*g.n+c.x)/(g.n+1);g.n++}else grouped.push({pos:c.pos,x:c.x,n:1,cols:[c]})});
    if(grouped[0].pos>0)evs.push({d:grouped[0].pos*unit,notes:[],rest:true,h:false,pos:{s:si,x:start}});
    grouped.forEach((g,i)=>{const d=((i+1<grouped.length?grouped[i+1].pos:S)-g.pos)*unit;const ns=[];
     g.cols.forEach(c=>{c.h.forEach(h=>{const m=(h._midiEff!=null?h._midiEff:h.midi+(h.acc?0:keyAdj(h.step,key)));const sn=h.staffNo||((h.staff||0)+1);
      /* 점음표는 길이를 1.5배로 — 점을 읽었을 때만 */
      const nd=h.dot?Math.min(unit*6,c.noteDur*1.5):c.noteDur;
      const ex=ns.find(n=>n[0]===m-40&&n[2]===sn);
      if(ex){if(nd>ex[1])ex[1]=nd;if(h.tieNext)ex[3]=1}else{ns.push([m-40,nd,sn,h.tieNext?1:0]);nNotes++}})});
     evs.push({d:Math.max(unit,d),notes:ns,rest:false,h:false,pos:{s:si,x:g.x}})})}
   else{for(let i=0;i<slots;i++)evs.push({d:q/slots,notes:[],rest:true,h:false,pos:{s:si,x:start+(end-start)*i/slots}})}
   bars.push(evs);SHt.bars.push({s:si,x0,x1,n:thisNo,v:sy.p,
    bx0:x0/PW,bx1:x1/PW,sx0:start/PW,sx1:end/PW,by0:by0,by1:by1});
   /* 1.7.11 — 멀티마디 쉼표의 나머지 N-1 마디: 같은 좌표를 가진 빈(쉼표) 마디 */
   for(let ek=1;ek<mm;ek++){
    const re=[];for(let k2=0;k2<slots;k2++)re.push({d:q/slots,notes:[],rest:true,h:false,pos:{s:si,x:(x0+x1)/2}});
    bars.push(re);SHt.bars.push({s:si,x0,x1,n:curNo,v:sy.p,bx0:x0/PW,bx1:x1/PW,sx0:start/PW,sx1:end/PW,by0:by0,by1:by1});curNo++;
   }}
  nextNo=curNo});
 /* 1.7.4 — 인식한 마디를 다시 다듬습니다.
    ① 음이 다음 박까지 늘어나 있는데 실제로는 중간에 끊긴 경우(오선 위 쉼표를 놓쳤을 때)
      음 길이 뒤에 쉼을 살려 리듬이 밀리지 않게 합니다.
    ② 마디 합이 박자표와 어긍나면 마지막 사건을 늘리거나 줄여 마디를 꽉 채웁니다. */
 const fix={rests:0,fills:0};
 bars.forEach((evs,bi)=>{
  const target=(bi===0&&pick>0)?pick*4/den:barQ;
  const out=[];
  evs.forEach(ev=>{
   /* 1.7.11 — 길이 없는 쓰레기 사건은 버립니다(플루트 1.1.12 'if(!kind) continue' 복원과 같은 취지) */
   if(!(ev.d>0))return;
   if(ev.rest||!ev.notes||!ev.notes.length){out.push(ev);return}
   let maxD=0;ev.notes.forEach(n=>{if(n[1]>maxD)maxD=n[1]});
   const gap=ev.d-maxD;
   if(gap>=0.26&&maxD>1e-6){
    out.push(Object.assign({},ev,{d:maxD,notes:ev.notes.map(n=>[n[0],Math.min(n[1],maxD),n[2]])}));
    out.push({d:gap,notes:[],rest:true,h:false,pos:ev.pos});fix.rests++;
   }else out.push(ev)});
  const sum=out.reduce((a,e)=>a+(e.d||0),0);
  if(Math.abs(sum-target)>1e-6){
   if(!out.length)out.push({d:target,notes:[],rest:true,h:false,pos:{s:0,x:0}});
   else out[out.length-1].d=Math.max(0.0625,out[out.length-1].d+(target-sum));
   fix.fills++
  }
  bars[bi]=out});
 /* 1.7.11 — 붙임줄(타이) 병합: tieNext 표시가 있는 음이 바로 다음에 같은 음높이·같은 줄로 이어지면
    다시 치지 않고 두 길이를 하나로 잇습니다(플루트 1.1.12 붙임줄 병합). */
 let tiesMerged=0;
 /* 마디를 넘는 붙임줄까지 잇습니다. 이어진 음을 지운 자리는 쉼표 사건으로 남겨
    뒤 음 시작박과 마디 총길이가 밀리지 않게 합니다(예전에는 사건을 지워 밀렸음). */
 (function(){
  const flat=[];bars.forEach((evs,bi)=>evs.forEach(ev=>flat.push({ev,bi})));
  flat.forEach((slot,idx)=>{
   const ev=slot.ev;if(ev.rest||!ev.notes)return;
   ev.notes.slice().forEach(n=>{
    if(!n[3])return;
    for(let j=idx+1;j<flat.length;j++){
     const nx=flat[j].ev;
     if(nx.rest||!nx.notes||!nx.notes.length)break;   /* 쉼표·빈 사건 뒤로는 잇지 않음 */
     const m2=nx.notes.find(q=>q[0]===n[0]&&(q[2]||1)===(n[2]||1));
     if(!m2)break;
     const ext=m2[1]||nx.d;
     n[1]+=ext;n[3]=m2[3]?1:0;tiesMerged++;
     nx.notes=nx.notes.filter(q=>q!==m2);
     if(!nx.notes.length)nx.rest=true;   /* d 는 그대로 — 시작박 유지 */
     if(n[3])continue;
     break;
    }
   });
  });
 })();
 /* 1.7.11 — 앞 쉼표 건너뛰기: 맨 앞의 쉼표·빈 마디(멀티마디 쉼표 포함)는 재생 시작에서 건너뜁니다 */
 let leadSkipQ=0;
 for(const evs of bars){let found=false;
  for(const ev of evs){if(!ev.rest&&ev.notes&&ev.notes.length){found=true;break}leadSkipQ+=ev.d||0}
  if(found)break;
 }
 SHt.cx0=Math.max(0,SHt.cx0);SHt.cx1=Math.min(Math.max(...SHt.pages.map(p=>p.w)),SHt.cx1);
 const pc={title:o.title||"내 악보",tempo:o.tempo||72,num,den,bars,fromPdf:true,assumed:true,sheet:SHt,omr:true,omrPlay:usePitch&&nNotes>0,nNotes,measureNos:SHt.bars.map(b=>b.n),measureCheck,
  rhythmFix:fix,leadSkipQ,tiesMerged,omrV:OMR_VER,
  multiRest:bars.reduce((a,e)=>{if(e.length&&e.every(x=>x.rest)&&e[0].d>0)a++;return a},0)};
 return o.layout?o.layout(pc):pc};
// 테스트용 그림
O.debugDraw=function(om,pi){const p=om.pages[pi];const c=document.createElement("canvas");c.width=p.w;c.height=p.h;const g=c.getContext("2d");return new Promise(res=>{const im=new Image();im.onload=()=>{g.drawImage(im,0,0);
 om.systems.filter(s=>s.p===pi).forEach(sy=>{g.strokeStyle="rgba(0,120,255,.5)";g.lineWidth=1;sy.staves.forEach(s=>s.ys.forEach(y=>{g.beginPath();g.moveTo(s.x1,y);g.lineTo(s.x2,y);g.stroke()}));
  g.strokeStyle="rgba(255,0,0,.8)";g.lineWidth=3;sy.bounds.forEach(x=>{g.beginPath();g.moveTo(x,sy.top-10);g.lineTo(x,sy.bot+10);g.stroke()});
  g.strokeStyle="rgba(0,170,0,.9)";g.lineWidth=2;sy.heads.forEach(h=>{g.beginPath();g.ellipse(h.x,h.y,sy.sp*0.6,sy.sp*0.45,0,0,7);g.stroke()});
  g.fillStyle="rgba(255,150,0,.9)";g.fillRect(sy.cstart-2,sy.top-14,4,10)});res(c)};im.src=p.img})};
window.GTO=O;
O.OMR_VER=OMR_VER;
O._pass=analyzePagePass;   // 테스트·진단용(쪽 한 번 분석)
O._clefOf=clefOf;O._detectAcc=detectAcc;O._glyphBest=glyphBest;O._componentsIn2=componentsIn;O._detectTimeSig=detectTimeSig;O._validTs=validTs;O._barCands=barCands;O._regularBars=regularBars;O._ocrDigit=ocrDigit;O._componentsIn=componentsIn;O._measureNumbersFromText=measureNumbersFromText;O._aboveStaffText=aboveStaffText;   // 테스트·진단용
})();
