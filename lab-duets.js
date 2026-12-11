// Two actors share one clock and one coordinate system. All choreography is in
// metres relative to the training mat (x across, y up, z towards the viewer).
const pi=Math.PI, sin=Math.sin, cos=Math.cos, clamp=(x)=>Math.max(0,Math.min(1,x));
const sm=x=>{x=clamp(x);return x*x*(3-2*x);};
const at=(t,a,b)=>sm((t-a)/(b-a));
const pulse=(t,a,b,c,d)=>at(t,a,b)*(1-at(t,c,d));
const mix=(a,b,t)=>a+(b-a)*t;
const angle=(a,b,w)=>a+Math.atan2(sin(b-a),cos(b-a))*w;
export const duets=[
 ['five','ハイタッチ',8.4,'助走をつけずに一歩ずつ近づき、高い位置で二度タッチ。'],
 ['clap','ふたりで手拍子',11,'自分の手、相手の片手、相手の両手の順に。'],
 ['mirror','まねっこダンス',15.4,'レイラがお手本。途中でケモ子がリードを交代。'],
 ['turn','手を取ってターン',13.8,'片手を取って半周ずつ。今度は反対回り。'],
 ['squat','スクワット対決',13.6,'三回そろえて、最後はケモ子が一拍我慢。'],
 ['relay','光の玉リレー',12.4,'光の玉を両手で受け渡す。最後は小さく投げてキャッチ。'],
 ['pull','ふたりで綱引き',12.8,'互いに引いて踏ん張る。最後は譲った拍子によろける。'],
 ['paint','光で空中お絵描き',14,'片方ずつ弧を描いて、二人で光のハートを完成させる。'],
 ['look','背中合わせの見張り',12.4,'二方向を見張って、合図で右と左の持ち場を交代。'],
 ['jump','せーので大ジャンプ',10.8,'一度目はフライング。二度目は息をそろえてジャンプ。']
];
function actor(i,x,z,yaw){return {i,x,z,yaw,drop:.005,up:0,tilt:0,twist:0,roll:0,look:0,nod:0,width:.079,hands:{}};}
function hand(a,side,p,w=1){a.hands[side]={p,w:clamp(w)};}
function local(a,x,y,z){return [a.x+x*cos(a.yaw)+z*sin(a.yaw),y+a.up,a.z+z*cos(a.yaw)-x*sin(a.yaw)];}
function two(a,points,w){hand(a,'P',points[0],w);hand(a,'N',points[1],w);}
const flat=(x,y,z,dx,dz)=>[x+dx,y,z+dz];
function face(a,b){return Math.atan2(b.x-a.x,b.z-a.z);}
function jumpArc(t,start,d,height){const u=(t-start)/d; return u>0&&u<1?height*4*u*(1-u):0;}
export function duetFrame(id,t){
 const a=actor(0,-.53,0,.88),b=actor(1,.53,0,-.88),people=[a,b], props={};
 if(id==='five'||id==='clap'){
   const near=pulse(t,.52,2.12,id==='five'?6.6:9.0,id==='five'?7.8:10.3);
   for(const p of people){const s=p.i?1:-1;p.x=s*mix(.55,.325,near);p.yaw=-s*(id==='clap'?1.48:1.21);p.look=-s*(id==='clap'?.075:.26);}
   if(id==='five'){
     for(const [k,hit] of [3.08,5.87].entries()){
       const rise=pulse(t,hit-.78,hit-.12,hit+.11,hit+.63);
       if(rise<=0)continue;
       const meet=pulse(t,hit-.34,hit-.07,hit+.16,hit+.39);
       for(const p of people){
         const s=p.i?1:-1,side=p.i?'N':'P';
         p.x-=s*.065*meet;
         hand(p,side,[s*mix(.122,.002,meet),.77+.10*rise,(k?-.080:-.045)],rise);
         p.drop+=.025*pulse(t,hit-.65,hit-.31,hit-.26,hit-.03);
         p.nod-=.14*rise;p.roll=s*.10*rise;
       }
       if(Math.abs(t-hit)<.30)props.spark=[0,.88,k?-.080:-.045,1-Math.abs(t-hit)/.30];
     }
   }else{
     for(let k=0;k<12;k++){
       const hit=2.58+.54*k,w=pulse(t,hit-.27,hit-.10,hit+.06,hit+.29);
       if(w<=0)continue;
       const touch=pulse(t,hit-.13,hit-.028,hit+.032,hit+.14);
       for(const p of people){
         const s=p.i?1:-1;
         if(k%3===0){two(p,[local(p,.004+.095*(1-touch),.65,.19),local(p,-.004-.095*(1-touch),.65,.19)],w);p.hands.P.self=p.hands.N.self=true;}
         else{
           p.x-=s*.100*touch;
           const sides=k%3===1?[p.i?'N':'P']:['P','N'];
           sides.forEach(side=>{const z=(side==='P'?1:-1)*s*.087;hand(p,side,[s*mix(.20,.003,touch),.725,z],w);});
         }
         p.drop+=.031*(1-touch)*w;p.nod=.13*touch;
       }
     }
   }
 }else if(id==='mirror'){
   const block=Math.floor(clamp((t-1)/13.4)*4.99), lead=block<2?0:1;
   for(const p of people){
     const s=p.i?1:-1, tt=t-(p.i===lead?0:.22), groove=pulse(tt,.62,1.68,13.0,14.8), w=sin((tt-1.45)*pi*.97), q=cos((tt-1.45)*pi*.97);
     p.x=s*(.57+.19*w*groove);p.z=.10*q*groove;p.yaw=-s*.31;
     p.drop+=groove*(.035+.028*q);p.roll=-s*.24*w*groove;p.twist=s*.38*q*groove;
     const high=(block===0||block===3);
     two(p,[local(p,.20+.095*w,high?.76+.18*q:.54+.20*w,.14+.082*q),local(p,-.20+.095*w,high?.76-.18*q:.54-.20*w,.14-.082*q)],groove);
     p.look=-s*.27*groove;
   }
 }else if(id==='turn'){
   const phase=at(t,2.1,5.9)-at(t,7.0,11.8), spin=phase*pi;
   const near=pulse(t,.47,2,11.85,13.2), radius=mix(.65,.223,near);
   for(const p of people){const s=p.i?1:-1;p.x=s*radius*cos(spin);p.z=s*radius*sin(spin);p.yaw=angle(-s*.80,Math.atan2(-p.x,-p.z),near);p.drop+=.033*(sin(t*4.6)**2)*near;}
   for(const p of people){
     const turnAt=sin(spin), h=.69+.125*turnAt**2;
     hand(p,p.i?'P':'N',[p.x*.013-.107*sin(spin),h,p.z*.013+.107*cos(spin)],near);
     hand(p,p.i?'N':'P',local(p,p.i?-.24:.24,.59+.10*turnAt**2,-.03),near);
     p.nod=-.11*turnAt;
   }
 }else if(id==='squat'){
   for(const p of people){
     const s=p.i?1:-1, delay=p.i?.16:0;
     const bend=[2,4.2,6.4,8.8].reduce((n,x,i)=>Math.max(n,pulse(t,x+delay,x+.58+delay,x+(i===3&&p.i?2.08:.82),x+(i===3&&p.i?2.75:1.65))),0);
     p.x=s*.50;p.yaw=-s*.18;p.width=.112;p.drop+=.206*bend;p.tilt=.37*bend;
     two(p,[local(p,.107,.62-.12*bend,.32),local(p,-.107,.62-.12*bend,.32)],bend);
     p.look=-s*.3*pulse(t,10.4,10.85,11.8,12.5);
   }
 }else if(id==='relay'){
   const trail=[[2.0,-.29,.60],[3.0,-.29,.76],[4.05,0,.73],[4.9,.28,.62],[6.1,.28,.78],[7.25,0,.78],[8.08,-.28,.66],[9.1,-.28,.90],[9.9,.28,.67],[11.25,.28,.71]];
   let i=0;while(i<trail.length-2&&t>trail[i+1][0])i++;
   const [a0,x,y]=trail[i],[a1,x2,y2]=trail[i+1],w=at(t,a0,a1);
   const orb=[mix(x,x2,w),mix(y,y2,w)+(i===8?.29*sin(pi*w):0),.205];
   props.orb=[...orb,pulse(t,1.24,1.85,11.4,12.26)];
   for(const p of people){
     const s=p.i?1:-1;p.x=s*.455;p.yaw=-s*.85;
     const close=1-at(Math.abs(orb[0]-p.x),.23,.59),reach=pulse(t,.90,1.85,11.45,12.3)*close;
     two(p,[flat(...orb,s*.009,.065).map((v,j)=>j===1?v-.030:v),flat(...orb,s*.009,-.065).map((v,j)=>j===1?v-.030:v)],reach);
     p.nod=orb[1]>.83?-.30:.09;p.look=-s*.27;
   }
 }else if(id==='pull'){
   const ready=pulse(t,.72,2.1,10.05,11.65);
   const pull=ready*(.105*sin((t-2.2)*pi*.88)+.064*sin((t-2.0)*pi*1.8));
   for(const p of people){
     const s=p.i?1:-1, tug=(s*pull+.18)*ready;
     p.x=s*mix(.53,.495,ready)+pull*.88;p.yaw=-s*1.49;
     p.z=s*.025; p.width=.10;p.drop+=.45*tug;p.tilt=-1.62*tug;
     p.z+=s*.15*pulse(t,9.7,10.3,11,12);
     const edge=s*.183+pull;
     two(p,[[edge,.59-tug*.14,p.z-.039],[edge+s*.085,.57-tug*.14,p.z+.035]],ready);
   }
   props.rope=[-.27+pull,.569,a.z,.27+pull,.569,b.z,ready];
 }else if(id==='paint'){
   const air=pulse(t,.64,1.6,11.85,13.4);
   const heart=(u,s)=>{const v=u*pi;return [s*.32*sin(v)**3,.73+.019*(13*cos(v)-5*cos(2*v)-2*cos(3*v)-cos(4*v)),.235];};
   for(const p of people){
     const s=p.i?1:-1, draw=at(t,p.i?5.95:2.12,p.i?10.1:6.25), handPoint=heart(draw,s);
     handPoint[0]+=s*.026;
     p.x=s*(.402-.064*at(draw,.61,1));p.yaw=-s*.58;p.look=-s*.23;p.nod=-(handPoint[1]-.72)*1.48;
     p.drop+=.132*at(draw,.63,1)*air;p.tilt=.20*at(draw,.61,1)*air;
     hand(p,p.i?'N':'P',handPoint,air*(1-at(t,p.i?10.45:6.37,p.i?11.3:7.1)));
     props[p.i?'traceB':'traceA']={count:draw,alpha:air,point:u=>heart(u,s)};
   }
 }else if(id==='look'){
   const near=pulse(t,.64,2.23,10.4,11.81), scan=pulse(t,2.1,2.73,9.8,10.75);
   const turn=at(t,5.22,7.9)*pi;
   for(const p of people){
     const s=p.i?1:-1,r=mix(.58,.255,near);
     p.x=s*r*cos(turn);p.z=s*r*sin(turn);p.yaw=angle(-s*.50,Math.atan2(p.x,p.z),near);
     p.look=scan*.61*sin((t-2.6)*2.0+p.i*.90);p.twist=.32*p.look;
     hand(p,'P',local(p,.08,.832,.145),scan*pulse(t,2.7+p.i*.4,3.2+p.i*.4,4.1+p.i*.4,4.6+p.i*.4));
     const signal=pulse(t,4.37,4.7,5.26,5.80);
     hand(p,'N',local(p,-.17,.67,.19),signal);p.nod=.17*signal;
   }
 }else if(id==='jump'){
   for(const p of people){
     const s=p.i?1:-1; p.x=s*.49;p.yaw=-s*.29;
     const first=p.i?3.21:2.63, second=6.49;
     p.up=jumpArc(t,first,.52,p.i?.10:.19)+jumpArc(t,second,.60,.245);
     const prep=pulse(t,first-.68,first-.20,first-.12,first)+pulse(t,second-1.03,second-.27,second-.13,second);
     const land=pulse(t,first+.49,first+.61,first+.68,first+.98)+pulse(t,second+.57,second+.70,second+.77,second+1.07);
     p.drop+=.128*prep+.102*land;p.tilt=.24*prep+.22*land;
     const reach=pulse(t,first-.07,first+.18,first+.39,first+.58)+pulse(t,second-.11,second+.20,second+.46,second+.74);
     two(p,[local(p,.23,.81+.155*reach,.09),local(p,-.23,.81+.155*reach,.09)],reach);
     p.look=-s*.54*pulse(t,3.63,4.18,5.04,5.53);
     const finale=pulse(t,7.68,8.25,9.54,10.58);
     hand(p,p.i?'N':'P',local(p,s*.33,.72,.13),finale);
   }
   const spark=pulse(t,6.65,6.82,7.10,7.52);
   if(spark)props.spark=[0,1.20,.10,spark];
 }
 return {people,props};
}

// A walk is a sequence of landed footprints. Only the swing foot moves;
// hips may continue to travel while the planted foot stays in world space.
export function duetPose(id,t,i){
 const p=duetFrame(id,t).people[i], move=['five','clap','mirror','turn','pull','paint','look'].includes(id);
 const feet=[];
 for(let k=0;k<2;k++){
   const sign=k?-1:1;
   const footprint=q=>local(q,sign*q.width,0,k?-.035:.052);
   if(!move){feet.push({at:footprint(p),yaw:p.yaw});continue;}
   const interval=id==='turn'?.52:.62, offset=k*interval/2;
   const start=Math.floor((t-offset)/interval)*interval+offset, u=at(t,start+.31*interval,start+.97*interval);
   const q0=duetFrame(id,Math.max(0,start-.10)).people[i],q1=duetFrame(id,start+interval-.10).people[i];
   const f0=footprint(q0),f1=footprint(q1), dist=Math.hypot(f1[0]-f0[0],f1[2]-f0[2]);
   feet.push({at:[mix(f0[0],f1[0],u),sin(pi*u)*Math.min(.082,dist*.66),mix(f0[2],f1[2],u)],yaw:angle(q0.yaw,q1.yaw,u)});
 }
 return {...p,feet};
}

export function duetEffects(T){
 const root=new T.Group();root.name='ふたりのアクション：小道具';
 const glow=(color,opacity=1)=>new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false});
 const orb=new T.Mesh(new T.SphereGeometry(.067,20,14),glow(0xffdb88));
 const shell=new T.Mesh(new T.SphereGeometry(.095,20,14),glow(0xffbc56,.25));
 orb.add(shell);root.add(orb);
 const rope=new T.Mesh(new T.CylinderGeometry(.011,.011,1,10),new T.MeshStandardMaterial({color:0xc69a62,roughness:.81}));root.add(rope);
 const stars=Array.from({length:7},()=>new T.Mesh(new T.OctahedronGeometry(.032),glow(0xffd36a)));
 root.add(...stars);
 const traces=[0xff8dbc,0x88dcff].map(color=>{
   const dots=Array.from({length:28},()=>new T.Mesh(new T.SphereGeometry(.009,6,5),glow(color)));
   root.add(...dots);return dots;
 });
 function paint(props,t){
   const o=props.orb;orb.visible=!!o?.[3];
   if(orb.visible){orb.position.set(...o.slice(0,3));orb.material.opacity=o[3];shell.material.opacity=o[3]*(.16+.08*sin(t*6));}
   const r=props.rope;rope.visible=!!r?.[6];
   if(rope.visible){const a=new T.Vector3(...r.slice(0,3)),b=new T.Vector3(...r.slice(3,6)),dir=b.clone().sub(a);rope.position.copy(a).lerp(b,.5);rope.scale.set(r[6],dir.length(),r[6]);rope.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize());}
   stars.forEach((s,i)=>{const v=props.spark;s.visible=!!v?.[3];if(!s.visible)return;const q=i/7*2*pi,spread=.055+.19*(1-v[3]);s.position.set(v[0]+cos(q)*spread,v[1]+sin(q)*spread,v[2]+.10);s.scale.setScalar(.3+v[3]);s.material.opacity=v[3]*.85;});
   traces.forEach((trail,i)=>{const f=i?props.traceB:props.traceA;trail.forEach((d,j)=>{const u=(j+1)/trail.length;d.visible=!!f&&u<=f.count&&f.alpha>.015;if(d.visible){d.position.set(...f.point(u));d.material.opacity=f.alpha*(.61+.34*sin(t*5+j*.37)**2);}});});
 }
 paint({},0);
 return {root,paint};
}
