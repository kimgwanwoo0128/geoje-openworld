'use strict';
// Original low-poly models based on the street reference photographs.
// All coordinates are public roads or building footprints from the existing map.
const SURVEY_ZONES=[
 {name:'1 · 옥포중앙로 교차로',ll:[128.690417,34.896163]},
 {name:'2 · 옥포국제시장',ll:[128.690829,34.894301]},
 {name:'3 · 옥포로 교차로',ll:[128.690967,34.89365]},
 {name:'4 · 옥포로12·13길',ll:[128.691371,34.891902],yellow:true},
 {name:'5 · 옥포대첩로',ll:[128.693891,34.894079]},
 {name:'6 · 국산1길',ll:[128.692592,34.896258],yellow:true},
 {name:'7 · 옥포중앙로·성산로',ll:[128.69576,34.896412]},
 {name:'8 · 진목로 언덕',ll:[128.68703,34.896476],quiet:true},
 {name:'9 · 서간도길 / 반도유보라',ll:[128.68899,34.88934],quiet:true}
];
// footprint source index (stable in the version 4 map data).
const PHOTO_BUILDINGS={
 1659:['shop',4,'#e6e4d8','#46634d','서점','#385241'],1660:['shop',6.4,'#ceccbe','#272d31','스마트샵','#243036'],
 1281:['tile',9.8,'#dad3bf','#b92e32','휴대폰','#b92e32'],1223:['tile',10.5,'#e6e5df','#348758','편의점','#23784f'],
 1401:['shop',7,'#d2cec3','#596369'],1658:['tile',10,'#d0cebe','#4a687a'],
 172:['glass',8.4,'#727b7a','#33834a','농협은행','#2d7546'],9:['shop',3.3,'#bdb3a2','#b64039','시장 상점','#a7493e'],
 10:['shop',3.3,'#ddd2b5','#3b795f'],3:['shop',3.4,'#cec2b1','#b28d40'],11:['shop',3.5,'#d7ccba','#3c7f88'],
 17:['tile',7.4,'#e2dfd6','#9f3835'],163:['tile',12.8,'#d8dad5','#5d8590'],
 197:['mart',4.4,'#d0c6ac','#302d29','금은방','#332c27'],
 159:['tile',13.3,'#e4e1d9','#b83238','카페','#a72b32'],
 266:['glass',10.2,'#d5c9a9','#dfdcd4','치과','#4b717d'],
 277:['glass',13.6,'#b7c8cb','#a84574','의원 · 안경','#b05281'],
 522:['tile',14,'#d3c2a4','#763b36','카페','#653d36'],
 523:['shop',10.3,'#dad6cb','#343633','햄버거','#333b3e'],
 680:['brick',11.1,'#a46a54','#397c9c','지오안경','#24658c'],
 693:['glass',13.5,'#bec6c1','#434b4d'],516:['school',13,'#e4dfd0','#bd8c77'],517:['school',13,'#e1ddce','#c19884'],
 131:['yellow',12.8,'#edcd24','#c19917'],300:['shop',4.3,'#d2d5d1','#23282a','골프 의류','#24292d'],
 299:['tile',22,'#dedfd8','#91a6a7'],309:['shop',3.8,'#d3d1c8','#4b4b43','통신 매장','#4e5047'],
 84:['mart',7.2,'#b9bfbd','#bd3c31','마트','#bb3830'],1081:['glass',7.6,'#d4c4a4','#398cb0','수협','#286c8e'],
 77:['school',16,'#e9e3d0','#c88972'],1679:['arch',7.5,'#f0eee4','#c94d35','라면클럽','#bd4531'],
 1678:['shop',3.9,'#e7e5d7','#337eae','케이크','#397b9e'],1219:['shop',3.7,'#d9d7cd','#6e6d66'],
 1180:['tile',10.5,'#d4d2c9','#41433e','옥포떡집','#b63a37'],
 1910:['arch',13.8,'#dfd3b0','#54775e','식당','#45684b'],
 1794:['glass',13.8,'#d0d6d3','#c92b36','부촌','#b72834'],
 1173:['brick',13.8,'#aa9290','#594539','커피','#5e4a3d'],
 1139:['mart',3.9,'#86503e','#224a80','논산 철물','#234c80'],
 1373:['church',13.5,'#9e594d','#e1dccc'],1437:['school',10,'#e4d9c4','#cda995'],
 1461:['apartment',24,'#af7761','#e0dfd6']
};
function detailColor(s){return [1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255)}
function configureSurvey(){
 // Preserve base map buildings unless a reviewed footprint is explicitly selected.
 for(const b of world.buildings){
  const d=PHOTO_BUILDINGS[b.sourceId];if(!d)continue;
  b.detail={style:d[0],wall:detailColor(d[2]),accent:detailColor(d[3]),sign:d[4],bg:d[5]};
  b.h=d[1];b.detail.ground=Math.max(...b.p.map(v=>height(...v)));
 }
 for(const z of SURVEY_ZONES)z.p=toXZ(z.ll);
 ARCH_SIGNS.length=0;addBandoComplex();
}
function surveyZoneAt(x,z,radius=85){
 let out=null,best=radius*radius;for(const s of SURVEY_ZONES){const d=(x-s.p[0])**2+(z-s.p[1])**2;if(d<best){best=d;out=s}}return out
}
function surveyFacade(m,b,a,c,y,side,area){
 const {style,accent}=b.detail,h=b.h,dx=c[0]-a[0],dz=c[1]-a[1],len=Math.hypot(dx,dz);
 if(len<.6)return;
 const sg=area>=0?1:-1,nx=dz/len*sg,nz=-dx/len*sg;
 const P=(u,v,o=.025)=>[a[0]+dx*u/len+nx*o,y+v,a[1]+dz*u/len+nz*o];
 const shade=color=>color.map(v=>v*side);
 const R=(l,r,bot,top,color,o=.028)=>{l=Math.max(.025,l);r=Math.min(len-.025,r);bot=Math.max(.08,bot);top=Math.min(h-.04,top);if(r-l>.045&&top-bot>.045)m.quad(P(l,bot,o),P(r,bot,o),P(r,top,o),P(l,top,o),shade(color))};
 const glass=rgb(39,92,117),light=rgb(72,137,159),dark=rgb(38,50,53),frame=rgb(204,216,210);
 const pane=(l,r,bot,top,arched=false)=>{
  if(!arched){R(l-.045,r+.045,bot-.045,top+.045,dark,.032);R(l,r,bot,top,glass,.045);R(l,r,bot+(top-bot)*.65,top,light,.047)}
  else{
   const cy=top-(r-l)*.52,center=(l+r)/2,rad=(r-l)/2;
   R(l,r,bot,cy,glass,.045);
   for(let j=0;j<8;j++){const t=j*Math.PI/8,t2=(j+1)*Math.PI/8;m.tri(P(center,cy,.045),P(center+Math.cos(t)*rad,cy+Math.sin(t)*(top-cy),.045),P(center+Math.cos(t2)*rad,cy+Math.sin(t2)*(top-cy),.045),shade(light))}
  }
  R((l+r)/2-.025,(l+r)/2+.035,bot,top,frame,.054);
  if(top-bot>2.5)R(l,r,bot+(top-bot)*.38,bot+(top-bot)*.38+.055,frame,.054)
 };
 const commercial=['shop','brick','tile','glass','arch','mart'].includes(style);
 const floors=Math.max(1,Math.round(h/3.3)),fh=h/floors;
 if(style==='yellow'){
  for(let k=1;k<floors;k++)R(.1,len-.1,k*fh-.06,k*fh+.13,rgb(199,167,25));
  let bays=Math.max(1,Math.floor(len/7));for(let j=0;j<bays;j++)for(let k=1;k<floors;k++){let mid=(j+.5)*len/bays;pane(mid-.45,mid+.45,k*fh+.8,k*fh+2.3)}
  R(.15,len-.15,h-.4,h-.09,rgb(249,222,66));return
 }
 if(style==='church'){
  R(.05,len-.05,.1,.55,frame);R(.05,len-.05,h-.5,h-.19,frame);
  const n=Math.max(1,Math.round(len/4.2)),w=len/n;
  for(let j=0;j<n;j++){const mid=(j+.5)*w,l=mid-w*.27,r=mid+w*.27;pane(l,r,1.15,h-1.6,true);for(let k=1;k<4;k++)R(l,r,1.2+(h-2.8)*k/4,1.27+(h-2.8)*k/4,frame,.06)}
  return
 }
 if(commercial){
  R(.04,len-.04,.1,.36,rgb(127,133,129));
  const n=Math.max(1,Math.floor(len/2.7));for(let j=0;j<n;j++){const l=j*len/n+.20,r=(j+1)*len/n-.20;R(l,r,.4,Math.min(2.55,fh-.5),dark,.035);R(l+.11,r-.11,.6,Math.min(2.4,fh-.6),glass,.05);R((l+r)/2-.04,(l+r)/2+.04,.42,Math.min(2.48,fh-.5),frame,.056)}
  R(.04,len-.04,Math.max(2.45,fh-.63),Math.min(h-.12,fh+.22),accent,.06);
  if(style==='mart'){R(.03,len-.03,h-.32,h-.08,accent,.062);return}
 }
 if(style==='arch'&&floors>2){
  const n=Math.max(1,Math.round(len/5.7));for(let j=0;j<n;j++){const l=(j+.12)*len/n,r=(j+.88)*len/n;pane(l,r,fh+.38,h-.8,true);for(let f=2;f<floors;f++)R(l,r,f*fh-.055,f*fh+.055,frame,.061)}
 }else for(let f=commercial?1:0;f<floors;f++){
  let bot=f*fh+.52,top=(f+1)*fh-.5;
  if(style==='glass'){
   R(.15,len-.15,bot,top,glass,.035);R(.15,len-.15,bot+(top-bot)*.63,top,light,.048);
   const n=Math.max(1,Math.round(len/2.25));for(let j=0;j<=n;j++){let c=j*len/n;R(c-.045,c+.045,bot,top,frame,.055)}R(.05,len-.05,(f+1)*fh-.24,(f+1)*fh-.10,accent,.05)
  }else{
   const n=Math.max(1,Math.round(len/(style==='school'?3.4:3.1))),w=len/n;
   for(let j=0;j<n;j++){let l=(j+.14)*w,r=(j+.86)*w;pane(l,r,bot+(style==='school'?.23:0),top,style==='arch');
    if(style==='school')R(j*w+.04,j*w+.28, f*fh+.1,(f+1)*fh-.12,accent,.032);
    if(style==='apartment'){R(l-.08,r+.08,bot-.18,bot+.25,frame,.07);for(let v=0;v<5;v++){let c=l+(r-l)*v/4;R(c-.017,c+.017,bot-.1,bot+.43,frame,.09)}}
   }
   if(style==='brick'||style==='school'||style==='apartment')R(.05,len-.05,(f+1)*fh-.15,(f+1)*fh-.05,style==='brick'?rgb(173,153,140):frame,.03);
  }
 }
 R(.05,len-.05,h-.24,h-.05,style==='glass'?frame:accent,.037)
}
function surveyRoof(m,b,y){
 const p=b.p,h=b.h,top=y+h;if(b.detail.style!=='church')return;
 const center=p.reduce((s,v)=>[s[0]+v[0]/p.length,s[1]+v[1]/p.length],[0,0]);
 const inset=p.map(v=>[mix(v[0],center[0],.30),mix(v[1],center[1],.30)]);
 for(let i=0;i<p.length;i++){const j=(i+1)%p.length;m.quad([p[i][0],top+.06,p[i][1]],[p[j][0],top+.06,p[j][1]],[inset[j][0],top+3,inset[j][1]],[inset[i][0],top+3,inset[i][1]],rgb(120,58,55))}
 for(const t of triangles(inset))m.tri(...t.map(v=>[v[0],top+3,v[1]]),rgb(145,71,64));
 // Original silhouette of a church tower, without reproducing architectural artwork.
 let c=center;for(const v of inset){if(v[1]<c[1]&&inside(v[0],v[1],p))c=v}c=[mix(c[0],center[0],.32),mix(c[1],center[1],.32)];
 box(m,c[0],top+1,c[1],4.5,6,4.5,rgb(216,215,204));
 for(let i=0;i<8;i++){let angle=i*Math.PI/4,next=(i+1)*Math.PI/4;m.tri([c[0]+2.4*Math.cos(angle),top+7,c[1]+2.4*Math.sin(angle)],[c[0]+2.4*Math.cos(next),top+7,c[1]+2.4*Math.sin(next)],[c[0],top+19,c[1]],i%2?rgb(58,73,78):rgb(76,88,90))}
 box(m,c[0],top+19,c[1],.12,2,.12,rgb(96,100,97));box(m,c[0],top+20.25,c[1],1.2,.12,.12,rgb(96,100,97))
}
function surveyCrossings(m){
 for(const s of SURVEY_ZONES){
  const [x,z]=s.p,arms=[];
  for(const r of world.roads){if(r.w<4||!r.name||['service','footway','track'].includes(r.type))continue;
   for(let i=1;i<r.p.length;i++){
    const a=r.p[i-1],b=r.p[i],q=segClosest(x,z,a,b);if(q[2]>9*9)continue;
    for(const v of [a,b]){
     const dx=v[0]-q[0],dz=v[1]-q[1],len=Math.hypot(dx,dz);
     if(len<6)continue;const u=[dx/len,dz/len];
     if(arms.some(a=>a.u[0]*u[0]+a.u[1]*u[1]>.88))continue;
     arms.push({u,w:r.w,q,len});
    }
   }
  }
  for(const a of arms){
   const [ux,uz]=a.u,nx=-uz,nz=ux,d=Math.min(a.len-2,Math.max(4.2,a.w*.55+2)),cx=a.q[0]+ux*d,cz=a.q[1]+uz*d;
   if(d<3||blocked(cx,cz))continue;
   const P=(along,lateral)=>{const X=cx+ux*along+nx*lateral,Z=cz+uz*along+nz*lateral;return [X,height(X,Z)+.205,Z]};
   const count=Math.max(4,Math.round(a.w/1.15)),sw=(a.w-.45)/count;
   for(let j=0;j<count;j++){const lo=-a.w/2+.23+j*sw,hi=lo+sw*.56;m.quad(P(-1.25,lo),P(1.25,lo),P(1.25,hi),P(-1.25,hi),s.yellow?rgb(243,203,65):rgb(226,226,215),MAT.mark)}
   // Sidewalk vegetation and poles are decorative and checked against building footprints.
   for(const sign of [-1,1]){
    let px=cx+ux*6+nx*(a.w/2+1.1)*sign,pz=cz+uz*6+nz*(a.w/2+1.1)*sign;
    if(blocked(px,pz)||nearRoad(px,pz,-1.35))continue;
    const py=height(px,pz);
    box(m,px,py,pz,.19,6.8,.19,rgb(142,137,122));box(m,px,py+6.55,pz,1.15,.13,.16,rgb(125,122,112));
    px+=ux*8;pz+=uz*8;if(!blocked(px,pz)&&!nearRoad(px,pz,-1.35))addTree(m,px,pz,s.yellow?.28:.65)
   }
  }
 }
}
function jumpSurvey(index){
 const s=SURVEY_ZONES[index];if(!s||!world)return false;
 const offsets={4:[0,17],5:[-16,1],6:[-4,17],8:[0,0]};
 const o=offsets[index]||[0,0],aim=[s.p[0]+o[0],s.p[1]+o[1]];
 let best=Infinity,target=null,heading=0;
 for(const r of world.roads){if(r.w<3.5||['service','track'].includes(r.type))continue;
  for(let i=1;i<r.p.length;i++){const a=r.p[i-1],b=r.p[i],q=segClosest(...aim,a,b);if(q[2]>best||Math.hypot(a[0]-b[0],a[1]-b[1])<.5||blocked(q[0],q[1]))continue;
   best=q[2];target=q;heading=Math.atan2(b[0]-a[0],a[1]-b[1])
  }
 }
 if(!target)return false;
 player.x=target[0];player.z=target[1];player.y=height(player.x,player.z);player.walk=0;player.jumpHeight=0;player.jumpVelocity=0;player.moving=false;
 vehicle.active=false;vehicle.speed=0;yaw=Math.hypot(...o)>1?Math.atan2(s.p[0]-player.x,player.z-s.p[1]):heading;pitch=.20;if(index===8){yaw=Math.PI;pitch=.02}player.heading=yaw;joy=[0,0];keys.clear();syncModeHUD();notice(s.name);return true
}
