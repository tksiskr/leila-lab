// Original pool choreography, authored for Leila's short rigid armor segments.
// Direction triples are in the swimmer's heading coordinates, not FBX frames.
const stroke = [
 // phase, upper arm, forearm, thigh, shin, body lean, buoyancy
 [0, [.28,-.01,1], [-.07,.06,1], [.04,-.28,-1], [-.03,.38,-1], 1.29,-.011],
 [.15,[.42,.07,.90], [.33,.04,.96], [.04,-.22,-1],[-.04,.31,-1],1.30,-.012],
 [.34,[.98,.01,.34], [.24,-.11,.98], [.10,-.38,-1],[.08,.56,-1],1.26,.001],
 [.53,[.94,-.37,-.32], [-.63,-.36,.60], [.30,-.86,-.64],[.02,.97,-.20],1.14,.027],
 [.68,[.54,-.57,-.38], [-.63,-.05,.77], [.60,-.66,-.85],[.41,.64,-.84],1.16,.026],
 [.82,[.39,-.40,.73], [-.23,.10,1], [.21,-.27,-1],[-.21,.31,-1],1.27,.006],
 [1, [.28,-.01,1], [-.07,.06,1], [.04,-.28,-1], [-.03,.38,-1], 1.29,-.011]
];
export const mix=(a,b,w)=>a+(b-a)*w;
export function ramp(t,a,b){const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);}
const blendArray=(a,b,w)=>a.map((n,i)=>mix(n,b[i],w));
export function poolStroke(t,side,swim,shore=0){
  const phase=((t/2.05+(side<0?.036:0))%1+1)%1;
  const i=stroke.findIndex(row=>row[0]>phase),a=stroke[i-1],b=stroke[i];
  const f=ramp(phase,a[0],b[0]);
  const egg=t*3.7+(side<0?Math.PI:0), scull=t*3.2+(side<0?.35:0);
  const tread=[
    [.82,-.37,.24],[-.30+.37*Math.sin(scull),-.20,.90],
    [.25+.17*Math.sin(egg),-.89,.51+.20*Math.cos(egg)],
    [.06+.33*Math.cos(egg),-.65,-.63+.23*Math.sin(egg)]
  ];
  const reach=[
    [.28,-.17,.98],[-.07,-.06,1],
    [.15,-.85,.50],[.03,-.98,-.30]
  ];
  const vectors=tread.map((v,j)=>{
    const p=blendArray(v,blendArray(a[j+1],b[j+1],f),swim);
    const q=blendArray(p,reach[j],shore);
    q[0]*=side;return q;
  });
  return {vectors,pitch:mix(mix(.40,mix(a[5],b[5],f),swim),.62,shore),
    heave:mix(.013*Math.sin(t*3.7),mix(a[6],b[6],f),swim),phase};
}
// Seat and pose share one set of dimensions so later set dressing cannot sink the rig.
export const lounge228={x:12.43,z:-5.65,entryZ:-4.91,seatTop:.272,
  hipZ:-5.650,hipY:.329,backAngle:.48,feetZ:-5.185};
export function poolLounge(t,duration){
  const age=Math.min(t,duration-t);
  const sit=ramp(age,0,1.35), raise=ramp(age,.55,1.36), slide=ramp(age,1.22,2.40), recline=ramp(age,1.56,2.78);
  return {sit,raise,slide,recline,hipZ:mix(mix(lounge228.entryZ-.024,-5.185,sit),lounge228.hipZ,slide),
    hipY:mix(.60,lounge228.hipY,sit)};
}
