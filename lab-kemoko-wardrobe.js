import {rearPanel} from './lab-kemoko-rear-panel.js?v=253';
import {kemokoSurfaceOff} from './lab-kemoko-surface-off.js?v=250';
import {kemokoRootOff} from './lab-kemoko-root-off.js?v=248';
import {teeFit,teePattern} from './lab-kemoko-fit.js?v=238';

// The corrected tee and its catalogue derivatives share these seams.
const reversedTeeFaces=new Set([1637283433,1637349985,1639289906,1639356458,1641296379,1641362931,1643369404,1645375877,1647382350,1723561772,1725568245,1725634797,1727574718,1727641270,1729581191,1729647743,1637348568,1731587663,1169775601,1170375985,1171782074,1172382458,1173788547,1174388931,1175795020,1176395404,1177801493,1178401877,1179807966,1180408350,1181814439,1182414823,1183820912,1184421296,1185827385,1186427769,1187833858,1188434242,1190440715,1286684820,1382928925,1266152837,1362901037,1169842152,1266618701,1217931109,1218752389,1219937582,1220758862,1221944055,1222765335,1223950528,1224771808,1225957001,1226778281,1227963474,1228784754,1229969947,1230791227,1231976420,1232797700,1233982893,1234804173,1236810646,1238817119,1335061224,1603240310,1506929655,1410619000,1314308345,1411277441,1217997660,1314995105]);
const slots=['top','bottom','set'];
const storageKey='leila.wardrobe.kemoko.v1';
const none=()=>({top:'',bottom:'',set:''});
const catalogGroups={street:'普段着・ストリート',sport:'スポーツ・アウトドア',work:'フォーマル・仕事着',trad:'和・クラシック',future:'SF・コスチューム',sweet:'リボンと淡い色',night:'夜のおめかし'};
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const smooth=(x,a,b)=>{const q=clamp((x-a)/(b-a));return q*q*(3-2*q);};
const lerp=(a,b,t)=>a+(b-a)*t;
const names={
  pelvis:'Hips',abdomen:'Spine',chest:'Spine2',neck:'Neck',head:'Head',
  upperP:'LeftArm',shoulderP:'LeftArm',elbowP:'LeftForeArm',foreP:'LeftForeArm',handP:'LeftHand',
  upperN:'RightArm',shoulderN:'RightArm',elbowN:'RightForeArm',foreN:'RightForeArm',handN:'RightHand',
  thighP:'LeftUpLeg',kneeP:'LeftLeg',shinP:'LeftLeg',footP:'LeftFoot',
  thighN:'RightUpLeg',kneeN:'RightLeg',shinN:'RightLeg',footN:'RightFoot'
};
const bindSource={
 pelvis:[0,.6,.02],abdomen:[0,.64,.025],chest:[0,.72,.025],neck:[0,.785,.009],head:[0,.83,.009],
 upperP:[.058,.766,.012],elbowP:[.121,.677,.010],handP:[.196,.554,.015],
 upperN:[-.058,.766,.012],elbowN:[-.121,.677,.010],handN:[-.196,.554,.015],
 thighP:[.049,.589,.025],thighN:[-.049,.589,.025],kneeP:[.043,.367,.037],kneeN:[-.043,.367,.037],
 footP:[.049,.082,.015],footN:[-.049,.082,.015]
};
const isArm=k=>/^(upper|shoulder|elbow|fore|hand)[PN]$/.test(k);
const byId=(registry,id)=>Object.hasOwn(registry,id)?registry[id]:null;
function bracketY(y){
  const h=[.082,.367,.50,.563,.589,.601,.625,.651,.733,.766,.797,.83];
  const next=[.067,.306,.441,.501,.546,.557,.585,.618,.718,.766,.802,.845];
  let n=1;
  while(n<h.length-1&&y>h[n])n++;
  return lerp(next[n-1],next[n],(y-h[n-1])/(h[n]-h[n-1]));
}
function nearestShirt(x,y,z){
  // Local inverse-distance warp from the actual approved tee. Increase the
  // regularization away from the fit cage so details and loose hems stay smooth.
  const near=Array(8).fill(Infinity),loc=Array(8).fill(0);
  for(let i=0;i<teeFit.length;i+=6){
    const d=(x-teeFit[i])**2+1.25*(y-teeFit[i+1])**2+1.15*(z-teeFit[i+2])**2;
    if(d>=near[7])continue;
    let j=7;
    while(j>0&&near[j-1]>d){near[j]=near[j-1];loc[j]=loc[j-1];j--;}
    near[j]=d;loc[j]=i;
  }
  const q=[0,0,0];let sum=0;
  for(let i=0;i<near.length;i++){
    const a=1/(near[i]+.000011)**1.55;sum+=a;
    for(let k=0;k<3;k++)q[k]+=a*teeFit[loc[i]+3+k];
  }
  return q.map(v=>v/sum);
}
function remapBone(b,groups){
  for(let p=b;p;p=p.parent)for(const [k,v] of Object.entries(groups))if(p===v&&names[k])return k;
  const key=Object.keys(names).find(k=>b.name.toLowerCase().endsWith(' '+k.toLowerCase()));
  return key||'chest';
}
// Trace the cleaned body in horizontal sections. Give each leg its own
// center and contour, and use a shared pelvis contour for the sewn waistband.
function lowerProfile(T,meshes,bindToActor,bones,fitGeometry){
  const lo=.068,step=.008,count=72,A=48,cx=bones.Hips.x;
  const dir=Array.from({length:A},(_,i)=>[Math.sin(i*2*Math.PI/A),Math.cos(i*2*Math.PI/A)]);
  const cloud=Array.from({length:count},()=>[]),Q=new T.Vector3();
  for(const m of meshes){
    const a=fitGeometry.get(m).attributes,p=a.position,w=a.skinWeight,j=a.skinIndex;
    const exclude=m.skeleton.bones.map(b=>/Tail|Arm|Hand|Head|Neck|Shoulder/.test(b.name));
    const mx=bindToActor.get(m);
    for(let k=0;k<p.count;k++){
      Q.fromBufferAttribute(p,k).applyMatrix4(mx);
      if(Q.y<lo-.012||Q.y>lo+step*(count-1)+.012)continue;
      let unwanted=0;for(let z=0;z<4;z++)if(exclude[j.getComponent(k,z)])unwanted+=w.getComponent(k,z);
      if(unwanted>.14)continue;
      const row=Math.round((Q.y-lo)/step);
      for(let i=Math.max(0,row-1);i<=Math.min(count-1,row+1);i++){
        if(Math.abs(Q.y-(lo+i*step))<.012)cloud[i].push([Q.x,Q.z]);
      }
    }
  }
  const pct=(a,k,q)=>a.map(p=>p[k]).sort((x,y)=>x-y)[Math.floor((a.length-1)*q)];
  const table=cloud.map((row,i)=>{
    const y=lo+i*step, joint=(side,k)=>bones[side+k];
    return [-1,1,0].map(hand=>{
      let centerX=cx, centerZ=bones.Hips.z-.013, set=row;
      if(hand){
        const key=hand>0?'Left':'Right';
        const knee=joint(key,'Leg'), above=y>=knee.y;
        const a=above?knee:joint(key,'Foot'), b=above?joint(key,'UpLeg'):knee;
        const t=clamp((y-a.y)/Math.max(.001,b.y-a.y));
        centerX=lerp(a.x,b.x,t); centerZ=lerp(a.z,b.z,t);
        const side=row.filter(p=>(p[0]-cx)*hand>0);
        // Close around the leg rather than allowing the tail or opposite leg
        // to enter the back of a thigh section.
        const near=side.filter(p=>Math.abs(p[0]-centerX)<.080&&p[1]>centerZ-.082);
        if(near.length>6){
          centerX=lerp(centerX,(pct(near,0,.015)+pct(near,0,.985))/2,.76);
          centerZ=lerp(centerZ,(pct(near,1,.025)+pct(near,1,.985))/2,.88);
          set=near;
        }else set=side;
      }else if(row.length>6){
        set=row.filter(p=>Math.abs(p[0]-cx)<.110&&p[1]>-.023);
        if(set.length>6)centerZ=(pct(set,1,.035)+pct(set,1,.98))/2;
      }
      const cut=dir.map(([u,v])=>{
        const distances=set.map(([x,z])=>(x-centerX)*u+(z-centerZ)*v).sort((a,b)=>a-b);
        return Math.max(.009,distances[Math.floor((distances.length-1)*.985)]??.025);
      });
      return {x:centerX,z:centerZ,rad:dir.map(([u,v])=>{
        let r=.13;
        for(let j=0;j<dir.length;j++){
          const dot=u*dir[j][0]+v*dir[j][1];
          if(dot>.05)r=Math.min(r,cut[j]/dot);
        }
        return r;
      })};
    });
  });
  const softened=table.map((row,i)=>row.map((r,k)=>{
    const smoothH=(read,a)=>[1,3,5,3,1].reduce((sum,w,h)=>sum+w*read(table[clamp(i+h-2,0,count-1)][k],a),0)/13;
    return {x:smoothH(v=>v.x),z:smoothH(v=>v.z),rad:r.rad.map((_,a)=>(
      smoothH((v,b)=>v.rad[(b+A-1)%A],a)+2*smoothH((v,b)=>v.rad[b],a)+smoothH((v,b)=>v.rad[(b+1)%A],a)
    )*.25)};
  }));
  return (y,side,angle)=>{
    const f=clamp((y-lo)/step,0,count-1),i=Math.min(Math.floor(f),count-2);
    const a=((angle*A/(2*Math.PI))%A+A)%A,k=Math.floor(a);
    const hand=side===0?2:side>0?1:0;
    const L=softened[i][hand],H=softened[i+1][hand];
    const radial=o=>lerp(o.rad[k],o.rad[(k+1)%A],a-k);
    return {x:lerp(L.x,H.x,f-i),z:lerp(L.z,H.z,f-i),r:lerp(radial(L),radial(H),f-i)};
  };
}
// Radial sections of the real bind-pose torso, with the arms, head and tail
// excluded. Reused by each pattern regardless of current pose or tail display.
function torsoProfile(T,meshes,toActor,hips){
  const lo=.558,step=.003,rows=82,angles=96,cx=hips.x,cz=hips.z+.017;
  const ring=Array.from({length:rows},()=>new Float32Array(angles));
  const dx=ring[0].map((_,i)=>Math.sin(i*2*Math.PI/angles)),dz=ring[0].map((_,i)=>Math.cos(i*2*Math.PI/angles));
  const q=new T.Vector3();
  const edge=(a,b,y)=>{const u=(y-a[1])/(b[1]-a[1]);return [lerp(a[0],b[0],u),lerp(a[2],b[2],u)];};
  for(const m of meshes){
    const ps=m.geometry.attributes.position, ids=m.geometry.attributes.skinIndex, ws=m.geometry.attributes.skinWeight;
    const palette=m.skeleton.bones.map(b=>/Tail|Head|Hand|ForeArm|Arm$/.test(b.name));
    const matrix=new T.Matrix4().multiplyMatrices(toActor,m.matrixWorld);
    const verts=Array.from({length:ps.count},(_,i)=>{
      q.fromBufferAttribute(ps,i).applyMatrix4(matrix);
      if(q.y<lo-.015||q.y>lo+rows*step+.02)return null;
      let other=0;for(let j=0;j<4;j++)if(palette[ids.getComponent(i,j)])other+=ws.getComponent(i,j);
      if(other>.64 || Math.abs(q.x-cx)>.118)return null;
      return [q.x-cx,q.y,q.z-cz];
    });
    const ix=m.geometry.index,n=ix?.count??ps.count;
    for(let i=0;i<n;i+=3){
      const a=verts[ix?ix.getX(i):i],b=verts[ix?ix.getX(i+1):i+1],c=verts[ix?ix.getX(i+2):i+2];
      if(!a||!b||!c)continue;
      const sorted=[a,b,c].sort((u,v)=>u[1]-v[1]),[l,k,h]=sorted;
      for(let j=Math.max(0,Math.ceil((l[1]-lo)/step)); j<rows&&lo+j*step<h[1];j++){
        const y=lo+j*step, m=edge(l,h,y), n=y<k[1]?edge(l,k,y):edge(k,h,y);
        const ex=n[0]-m[0],ez=n[1]-m[1],cross=m[0]*ez-m[1]*ex;
        for(let f=0;f<angles;f++){
          const angle=dx[f]*ez-dz[f]*ex;
          if(Math.abs(angle)<1e-9)continue;
          const t=(m[0]*dz[f]-m[1]*dx[f])/angle;
          if(t<0||t>1)continue;
          const r=cross/angle;
          if(r>ring[j][f])ring[j][f]=r;
        }
      }
    }
  }
  // Coarse clothing triangles should follow the form, not every individual
  // tuft or a single outlier. Soften the continuous 2-D shell in both axes.
  const soft=ring.map((row,j)=>row.map((r,i)=>{
    let total=0,weight=0;
    for(let h=-2;h<=2;h++)for(let a=-3;a<=3;a++){
      const sample=ring[clamp(j+h,0,rows-1)][(i+a+angles)%angles];
      const w=(3-Math.abs(h))*(4-Math.abs(a));
      if(sample>.020){total+=sample*w;weight+=w;}
    }
    return weight>=22?total/weight:r;
  }));
  return (q,allowance,influence)=>{
    if(influence<.001)return q;
    const x=q.x-cx,z=q.z-cz,r=Math.hypot(x,z);
    if(r<.018||q.y<lo||q.y>lo+step*(rows-1))return q;
    const h=(q.y-lo)/step,i=Math.floor(h),a=(Math.atan2(x,z)*angles/(2*Math.PI)+angles)%angles,b=Math.floor(a);
    const surface=j=>lerp(soft[j][b],soft[j][(b+1)%angles],a-b);
    const bound=lerp(surface(i),surface(Math.min(rows-1,i+1)),h-i);
    if(bound<.022)return q; // the pattern can extend past an open body section
    const ease=allowance+clamp((r-bound-allowance)*.16,-.001,.0045);
    const f=lerp(1,(bound+ease)/r,influence);
    q.x=cx+x*f;q.z=cz+z*f;return q;
  };
}
// Project the sewn upper edge onto the real pelvic surface. The broad cage
// used to keep a moving leg inside a skirt is deliberately NOT a waistband.
function waistSurface(T,meshes,bindToActor,hips,fitGeometry){
  const lo=.525,hi=.652,step=.004,cx=hips.x,cz=hips.z+.012;
  const bins=Array.from({length:Math.ceil((hi-lo)/step)+1},()=>[]);
  const tmp=new T.Vector3();
  const ray=new T.Ray(),hit=new T.Vector3(),bary=new T.Vector3();
  for(const mesh of meshes){
    const g=fitGeometry.get(mesh),p=g.attributes.position,j=g.attributes.skinIndex,w=g.attributes.skinWeight;
    const excluded=mesh.skeleton.bones.map(b=>/Tail|Arm|Hand|Head|Neck/.test(b.name));
    const bind=bindToActor.get(mesh);
    const verts=Array.from({length:p.count},(_,i)=>{
      tmp.fromBufferAttribute(p,i).applyMatrix4(bind);
      if(tmp.y<lo-.013||tmp.y>hi+.018||Math.abs(tmp.x-cx)>.124)return null;
      let x=0;for(let a=0;a<4;a++)if(excluded[j.getComponent(i,a)])x+=w.getComponent(i,a);
      return x>.13?null:tmp.clone();
    });
    const ix=g.index;
    for(let i=0; i<(ix?.count??p.count);i+=3){
      const id=[0,1,2].map(k=>ix?ix.getX(i+k):i+k),v=id.map(k=>verts[k]);
      if(v.some(x=>!x))continue;
      const low=Math.max(0,Math.floor((Math.min(...v.map(x=>x.y))-lo)/step));
      const high=Math.min(bins.length-1,Math.floor((Math.max(...v.map(x=>x.y))-lo)/step));
      const triangle={v,id,mesh};
      for(let row=low;row<=high;row++)bins[row].push(triangle);
    }
  }
  const cache=new Map();
  return (y,dx,dz)=>{
    if(y<lo||y>hi)return null;
    if(Math.abs(dx)<1e-8)dx=0;
    const key=[y.toFixed(6),dx.toFixed(6),dz.toFixed(6)].join(',');
    if(cache.has(key))return cache.get(key);
    ray.origin.set(cx,y,cz);ray.direction.set(dx,0,dz);
    let furthest=.017,answer=null;
    for(const tri of bins[Math.floor((y-lo)/step)]){
      const [a,b,c]=tri.v;
      if(!ray.intersectTriangle(a,b,c,false,hit))continue;
      const d=(hit.x-cx)*dx+(hit.z-cz)*dz;
      if(d<=furthest||d>.122)continue;
      T.Triangle.getBarycoord(hit,a,b,c,bary);
      furthest=d;answer={...tri,w:bary.toArray(),at:hit.clone(),dx,dz};
    }
    cache.set(key,answer);
    return answer;
  };
}
function makeShield(T,mesh){
  const originalGeometry=mesh.geometry;
  const p=mesh.geometry.getAttribute('position'), j=mesh.geometry.getAttribute('skinIndex'), w=mesh.geometry.getAttribute('skinWeight'), info=new Float32Array(p.count*4);
  for(let n=0;n<p.count;n++){
    let tail=0,arms=0,hair=0;
    for(let k=0;k<4;k++){
      const bone=mesh.skeleton.bones[j.getComponent(n,k)]?.name||'', f=w.getComponent(n,k);
      if(bone.startsWith('KemokoTail'))tail+=f;
      if(/(?:Left|Right)(?:Arm|ForeArm|Shoulder|Hand)$/.test(bone))arms+=f;
      if(/Head$/.test(bone))hair+=f;
    }
    info.set([p.getY(n),tail,arms,hair],n*4);
  }
  mesh.geometry.setAttribute('kemokoRestCloth',new T.BufferAttribute(info,4));
  // The distal tail is a disconnected island in the indexed body mesh.
  // Swap triangle indices rather than depending on fragment clipping in Safari.
  const whole=mesh.geometry.index, limit=whole?.count??p.count, surface=[];
  for(let i=0;i<limit;i+=3){
    const a=whole?whole.getX(i):i,b=whole?whole.getX(i+1):i+1,c=whole?whole.getX(i+2):i+2;
    if(info[a*4+1]>.49&&info[b*4+1]>.49&&info[c*4+1]>.49)continue;
    surface.push(a,b,c);
  }
  const withoutTail=surface.length===limit?whole:new T.BufferAttribute(new (p.count<=65536?Uint16Array:Uint32Array)(surface),1);
  const repairSurface=mesh.material.name==='Kemoko | original body'&&p.count===50295;
  const noTail={value:0};
  let repairedSurfaceBytes;
  function installSurface(){
    const rgba=new Float32Array(p.count*4), rm=new Uint8Array(p.count*2);
    const bytes=repairedSurfaceBytes=Uint8Array.from(atob(kemokoSurfaceOff),c=>c.charCodeAt(0));
    const srgb=c=>c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);
    for(let i=0;i<bytes.length;i+=20){
      const n=bytes[i]+256*bytes[i+1], k=4*n;
      rgba[k]=srgb(bytes[i+2]/255);rgba[k+1]=srgb(bytes[i+3]/255);rgba[k+2]=srgb(bytes[i+4]/255);
      rgba[k+3]=bytes[i+5]/255;
      rm[2*n]=bytes[i+6];rm[2*n+1]=bytes[i+7];
    }
    mesh.geometry.setAttribute('kemokoRootColor',new T.BufferAttribute(rgba,4));
    mesh.geometry.setAttribute('kemokoRootRM',new T.BufferAttribute(rm,2,true));
  }
  // ON remains pixel-identical at the material level: blend is zero there.
  if(repairSurface)installSurface();
  const relax={value:new T.Vector2(0,0)}, uniform={value:new T.Vector4(2,0,2,0)}, top={value:new T.Vector4()}, origin={value:new T.Vector3()};
  const patch=shader=>{
    shader.uniforms.kemokoCoverRelax=relax;shader.uniforms.kemokoClothBounds=uniform;shader.uniforms.kemokoClothTop=top;shader.uniforms.kemokoClothOrigin=origin;
    shader.vertexShader='uniform vec2 kemokoCoverRelax; attribute vec4 kemokoRestCloth; varying vec4 vKemokoCloth; varying vec3 vKemokoPoint;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvKemokoCloth=kemokoRestCloth; vKemokoPoint=position;');
    shader.vertexShader=shader.vertexShader.replace('#include <morphtarget_vertex>',`#include <morphtarget_vertex>
      // Reuse the tee's validated compression only below another covered
      // shoulder; keep exposed torso, arms, and tail in their original shape.
      if(kemokoCoverRelax.x>0.5) {
        float covered = smoothstep(kemokoCoverRelax.y, kemokoCoverRelax.y + .020, position.y);
        transformed=mix(position,transformed,covered);
      }`);
    shader.fragmentShader='uniform vec4 kemokoClothBounds; uniform vec4 kemokoClothTop; uniform vec3 kemokoClothOrigin; varying vec4 vKemokoCloth; varying vec3 vKemokoPoint;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      float y=vKemokoCloth.x, arm=vKemokoCloth.z;
      float x=abs(vKemokoPoint.x-kemokoClothOrigin.x);
      // Preserve the face, loose hair, exposed arms and biological tail.
      if(vKemokoCloth.y<.22 && vKemokoCloth.w<.31) {
        if(y>kemokoClothBounds.x && y<kemokoClothBounds.y && arm<.22) discard;
        bool onChest = y>kemokoClothBounds.z && y<kemokoClothBounds.w && x<kemokoClothTop.x && arm<.55;
        bool inSleeve = y>kemokoClothTop.y && y<kemokoClothTop.z && arm>.29 && x>.048 && x<kemokoClothTop.w;
        if(onChest||inSleeve) discard;
      }`);
  };
  const mat=mesh.material.clone(), original=mesh.material.onBeforeCompile, key=mesh.material.customProgramCacheKey();
  mat.onBeforeCompile=function(shader,renderer){
    original.call(this,shader,renderer);patch(shader);
    if(!repairSurface)return;
    shader.uniforms.kemokoTailSurfaceOff=noTail;
    shader.vertexShader='attribute vec4 kemokoRootColor; attribute vec2 kemokoRootRM; varying vec4 vKemokoRootColor; varying vec2 vKemokoRootRM;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvKemokoRootColor=kemokoRootColor; vKemokoRootRM=kemokoRootRM;');
    shader.fragmentShader='uniform float kemokoTailSurfaceOff; varying vec4 vKemokoRootColor; varying vec2 vKemokoRootRM;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float rootMix=kemokoTailSurfaceOff*vKemokoRootColor.a;
      diffuseColor.rgb=mix(diffuseColor.rgb,vKemokoRootColor.rgb,rootMix);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,roughness*vKemokoRootRM.x,rootMix);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      metalnessFactor=mix(metalnessFactor,metalness*vKemokoRootRM.y,rootMix);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      vec3 rootBaseNormal=normal;
      #include <normal_fragment_maps>
      normal=rootMix>=0.9999 ? rootBaseNormal : normalize(mix(normal,rootBaseNormal,rootMix));`);
  };
  mat.customProgramCacheKey=()=>key+(repairSurface?'-kemoko-wear-252-surface':'-kemoko-wear-3');
  mesh.material=mat;
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
  depth.onBeforeCompile=patch;depth.customProgramCacheKey=()=> 'kemoko-wardrobe-depth-3';mesh.customDepthMaterial=depth;
  const normal=mesh.geometry.getAttribute('normal');
  const leftLeg=mesh.skeleton.bones.findIndex(b=>b.name.endsWith('LeftUpLeg'));
  const hip=mesh.skeleton.bones.findIndex(b=>b.name.endsWith('Hips'));
  let rootOff;
  function smoothRump(){
    const position=p.clone(), normals=normal.clone(), joints=j.clone(), weights=w.clone();
    const bytes=Uint8Array.from(atob(kemokoRootOff),x=>x.charCodeAt(0));
    const d=new DataView(bytes.buffer);
    for(let i=0;i<d.byteLength;i+=16){
      const id=d.getUint16(i,true);
      const q=k=>d.getInt16(i+k,true);
      position.setXYZ(id,p.getX(id)+q(2)*.000004,p.getY(id)+q(4)*.000004,p.getZ(id)+q(6)*.000004);
      const x=normal.getX(id)+q(8)/9000,y=normal.getY(id)+q(10)/9000,z=normal.getZ(id)+q(12)/9000;
      const scale=1/(Math.hypot(x,y,z)||1);
      normals.setXYZ(id,x*scale,y*scale,z*scale);
      // The old graft is partially weighted to the opposite leg, which
      // pulls a crease back out when the legs separate. Blend into the
      // near leg/buttock only on the repaired strip.
      const blend=q(14)/10000;
      if(blend>0&&leftLeg>=0&&hip>=0){
        const values=new Map();
        for(let k=0;k<4;k++){
          const key=j.getComponent(id,k);
          values.set(key,(values.get(key)??0)+w.getComponent(id,k)*(1-blend));
        }
        const h=T.MathUtils.smoothstep(p.getY(id),.458,.520);
        values.set(leftLeg,(values.get(leftLeg)??0)+blend*(1-h));
        values.set(hip,(values.get(hip)??0)+blend*h);
        const top=[...values].sort((a,b)=>b[1]-a[1]).slice(0,4);
        const sum=top.reduce((s,part)=>s+part[1],0)||1;
        for(let k=0;k<4;k++){ joints.setComponent(id,k,top[k]?.[0]??0);weights.setComponent(id,k,(top[k]?.[1]??0)/sum); }
      }
    }
    const surface=new DataView(repairedSurfaceBytes.buffer);
    for(let i=0;i<surface.byteLength;i+=20){
      const id=surface.getUint16(i,true), t=surface.getUint8(i+5)/255;
      const bump=k=>surface.getInt16(i+k,true)*.000002;
      position.setXYZ(id,position.getX(id)+bump(12),position.getY(id)+bump(14),position.getZ(id)+bump(16));
      const x=T.MathUtils.lerp(normals.getX(id),surface.getInt8(i+8)/127,t);
      const y=T.MathUtils.lerp(normals.getY(id),surface.getInt8(i+9)/127,t);
      const z=T.MathUtils.lerp(normals.getZ(id),surface.getInt8(i+10)/127,t);
      const inv=1/(Math.hypot(x,y,z)||1);
      normals.setXYZ(id,x*inv,y*inv,z*inv);
    }
    return {position,normals,joints,weights};
  }
  function offGeometry(){
    const g=new T.BufferGeometry(), attrs=smoothRump();
    const read=x=>new DataView(Uint8Array.from(atob(x),c=>c.charCodeAt(0)).buffer);
    const omit=read(rearPanel.removed), verts=read(rearPanel.vertices), faces=read(rearPanel.triangles);
    const added=verts.byteLength/20, count=p.count+added;
    function expand(attr){
      const a=new attr.array.constructor(count*attr.itemSize);
      a.set(attr.array);
      return new T.BufferAttribute(a,attr.itemSize,attr.normalized);
    }
    for(const [key,attr] of Object.entries(originalGeometry.attributes))g.setAttribute(key,expand(attr));
    for(const [key,attr] of Object.entries({position:attrs.position,normal:attrs.normals,skinIndex:attrs.joints,skinWeight:attrs.weights}))g.setAttribute(key,expand(attr));
    for(const [key,v] of Object.entries(originalGeometry.morphAttributes))g.morphAttributes[key]=v.map(expand);
    g.morphTargetsRelative=originalGeometry.morphTargetsRelative;
    const a=g.attributes;
    const rim=read(rearPanel.rim);
    for(let i=0;i<rim.byteLength;i+=10){
      const n=rim.getUint16(i,true), t=rim.getUint8(i+7)/255;
      a.position.setZ(n,a.position.getZ(n)+rim.getInt16(i+2,true)*.000002);
      const x=T.MathUtils.lerp(a.normal.getX(n),rim.getInt8(i+4)/120,t);
      const y=T.MathUtils.lerp(a.normal.getY(n),rim.getInt8(i+5)/120,t);
      const z=T.MathUtils.lerp(a.normal.getZ(n),rim.getInt8(i+6)/120,t);
      const d=1/(Math.hypot(x,y,z)||1);a.normal.setXYZ(n,x*d,y*d,z*d);
    }
    const sRGB=c=>c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);
    // Feather the surrounding fur onto the new panel. The joining edge
    // has full coverage so the deleted UV island cannot show through.
    const fur=read(rearPanel.fur);
    for(let i=0;i<fur.byteLength;i+=6){
      const n=fur.getUint16(i,true), t=fur.getUint8(i+5)/255;
      const rgba=a.kemokoRootColor, rm=a.kemokoRootRM.array;
      const old=rgba.getW(n)*(1-t), cov=t+old;
      rgba.setXYZW(n,
        (rgba.getX(n)*old+sRGB(fur.getUint8(i+2)/255)*t)/cov,
        (rgba.getY(n)*old+sRGB(fur.getUint8(i+3)/255)*t)/cov,
        (rgba.getZ(n)*old+sRGB(fur.getUint8(i+4)/255)*t)/cov,cov);
      rm[2*n]=Math.round((rm[2*n]*old+209*t)/cov);
      rm[2*n+1]=Math.round((rm[2*n+1]*old+10*t)/cov);
    }
    for(let i=0;i<added;i++){
      const k=20*i,n=p.count+i;
      a.position.setXYZ(n,verts.getInt16(k,true)*.000025,verts.getInt16(k+2,true)*.000025,verts.getInt16(k+4,true)*.000025);
      a.normal.setXYZ(n,verts.getInt8(k+6)/120,verts.getInt8(k+7)/120,verts.getInt8(k+8)/120);
      // Nondegenerate fallback UVs keep normal-map derivatives defined.
      // The rendered fur on these vertices is always the reconstructed color.
      a.uv.setXY(n,.50+a.position.getX(n)*2,.50+(a.position.getY(n)-.539)*2);
      const sum=Math.max(1,[13,14,15,16].reduce((s,j)=>s+verts.getUint8(k+j),0));
      for(let j=0;j<4;j++){
        a.skinIndex.setComponent(n,j,verts.getUint8(k+9+j));
        a.skinWeight.setComponent(n,j,verts.getUint8(k+13+j)/sum);
      }
      a.kemokoRestCloth.setXYZW(n,a.position.getY(n),0,0,0);
      a.kemokoRootColor.setXYZW(n,sRGB(verts.getUint8(k+17)/255),sRGB(verts.getUint8(k+18)/255),sRGB(verts.getUint8(k+19)/255),1);
      a.kemokoRootRM.array[2*n]=209;a.kemokoRootRM.array[2*n+1]=10;
    }
    const index=new Uint16Array(withoutTail.count-omit.byteLength/2*3+faces.byteLength/2);
    let k=0,skip=0;
    for(let i=0;i<withoutTail.count;i+=3){
      if(skip<omit.byteLength&&i/3===omit.getUint16(skip,true)){skip+=2;continue;}
      index[k++]=withoutTail.getX(i);index[k++]=withoutTail.getX(i+1);index[k++]=withoutTail.getX(i+2);
    }
    for(let i=0;i<faces.byteLength;i+=2)index[k++]=faces.getUint16(i,true);
    if(k!==index.length)throw Error('Kemoko replacement panel indices do not fit the model');
    g.setIndex(new T.BufferAttribute(index,1));
    g.computeBoundingBox();g.computeBoundingSphere();
    return g;
  }
  return {uniform,top,origin,relax,setTail(on){
    if(!repairSurface||!normal){ originalGeometry.setIndex(on?whole:withoutTail);return; }
    noTail.value=on?0:1;
    if(!on)rootOff??=offGeometry();
    mesh.geometry=on?originalGeometry:rootOff;
  }};

}
export function installKemokoWardrobe({T,actor,registry,laylaGroups,accessories=[],selects={},customTail=null,storage=globalThis.localStorage}){
  const V=(...a)=>new T.Vector3(...a);
  const all=[];actor.traverse(o=>all.push(o));
  const body=all.filter(o=>o.isSkinnedMesh&&o.morphTargetDictionary?.coverage_white_tee!==undefined);
  const tee=all.filter(o=>o.userData?.wardrobeId==='white_tee');
  if(!body.length||!tee.length)throw new Error('Kemoko wardrobe requires the approved rig, coverage morph and white tee');
  const skeleton=body[0].skeleton, index={}, world={}, toActor=actor.matrixWorld.clone();
  actor.updateWorldMatrix(true,true);toActor.copy(actor.matrixWorld).invert();
  for(const [i,bone] of skeleton.bones.entries()){
    const name=bone.name.replace(/^mixamorig:?/,'');
    index[name]=i;
    world[name]=V().setFromMatrixPosition(skeleton.boneInverses[i].clone().invert());

  }
  for(const n of ['Hips','Spine','Spine2','LeftArm','LeftForeArm','RightArm','RightForeArm','LeftUpLeg','LeftLeg','RightUpLeg','RightLeg'])if(index[n]===undefined)throw new Error('Missing Kemoko joint: '+n);
  const origin=world.Hips;
  // Snapshot rest-space transforms for the lazily opened wardrobe. An item
  // first worn across the room uses the same pattern as at startup.
  const bindToActor=new Map(body.map(mesh=>[mesh,new T.Matrix4().multiplyMatrices(toActor,mesh.matrixWorld)]));
  const sourceMatrices={}, fitCache=new Map();
  const sourceRoot=laylaGroups.pelvis.parent;
  // Cloth fit probes must have stable vertex IDs across the visibility toggle.
  const fitGeometry=new Map(body.map(mesh=>[mesh,mesh.geometry]));
  const bodies=body.map(mesh=>makeShield(T,mesh));

  let pantsProfile;
  const traceLower=(...args)=>(pantsProfile??=lowerProfile(T,body,bindToActor,world,fitGeometry))(...args);
  const fitTorso=torsoProfile(T,body,toActor,origin);
  let waist;
  const sampleWaist=(...key)=>(waist??=waistSurface(T,body,bindToActor,origin,fitGeometry))(...key);
  const tailSwitch=selects.tail;
  // The repaired stem is a separate GLB primitive, pinned partly to the
  // pelvis at the attachment. Bone-weight clipping only covers the distal
  // tail on the body primitive; hide the complete stem (and its shadow) too.
  const tailRoots=all.filter(o=>o.isSkinnedMesh&&o.material?.name==='Kemoko | tail root repair');
  let tailShown=true;
  try{tailShown=storage?.getItem(storageKey+'.tail')!=='off';}catch{}
  function applyTailVisibility(){
    // With the Shepherd mesh, keep the healed rump in both states. Never
    // bring back the original graft, even underneath a layered outfit.
    for(const m of bodies)m.setTail(!customTail&&tailShown);
    for(const root of tailRoots)root.visible=!customTail&&tailShown;
    if(customTail)customTail.visible=tailShown;
    for(const v of fitCache.values()){
      for(const detail of v.extra??[])if(detail.userData.kemokoCostumeTail)detail.visible=v.root.visible&&!customTail&&tailShown;
    }
  }
  applyTailVisibility();
  function setTail(on){
    tailShown=Boolean(on);
    applyTailVisibility();
    if(tailSwitch){
      tailSwitch.setAttribute('aria-pressed',String(tailShown));
      tailSwitch.textContent='ケモ子の尻尾：'+(tailShown?'ON':'OFF');
    }
    try{storage?.setItem(storageKey+'.tail',tailShown?'on':'off');}catch{}
  }
  if(tailSwitch){
    tailSwitch.disabled=false;
    tailSwitch.addEventListener('click',()=>setTail(!tailShown));
    setTail(tailShown);
  }
  const armCoords={};
  for(const side of ['P','N']){
    const L=side==='P'?'Left':'Right';
    for(const [start,end,a,b] of [['upper','elbow','Arm','ForeArm'],['elbow','hand','ForeArm','Hand']]){
      const S=V(...bindSource[start+side]),D=V(...bindSource[end+side]).sub(S),dest=world[L+a],d=world[L+b].clone().sub(dest);
      const q=new T.Quaternion().setFromUnitVectors(D.clone().normalize(),d.clone().normalize());
      armCoords[start+side]={S,D,d,dest,q,ratio:d.length()/D.length()};
    }
  }
  const P=V();
  function armfit(p,side,isLong){
    const a=armCoords['upper'+side],b=armCoords['elbow'+side];
    const u=p.clone().sub(a.S).dot(a.D)/a.D.lengthSq();
    const w=p.clone().sub(b.S).dot(b.D)/b.D.lengthSq();
    function convert(c,t){
      const projected=c.S.clone().addScaledVector(c.D,t);
      return p.clone().sub(projected).applyQuaternion(c.q).multiplyScalar(c===b?1.23:1.17)
        .add(c.dest).addScaledVector(c.d,t);
    }
    const first=convert(a,u);
    if(!isLong)return first;
    return first.lerp(convert(b,Math.max(-.2,w)),smooth(u,.80,1.08));
  }
  function shape(p,kind,skin,sleeve,pattern=null){
    if(kind==='upper'){
      const v=nearestShirt(p.x,p.y,p.z);
      P.set(p.x+v[0],p.y+v[1],p.z+v[2]);
      const side=p.x>=0?'P':'N';
      const trunk=smooth(P.y,.559,.584)*(1-smooth(P.y,.766,.795))*
        (1-smooth(Math.abs(p.x),.057,.105))*(1-.88*smooth(skin,.20,.72));
      const close=fitTorso(P.clone(),.0065,trunk);
      // At the sleeve join preserve room for arm movement, without widening
      // the shoulder line or moving the collar/strap boundaries vertically.
      const armpit=smooth(P.y,.705,.733)*(1-smooth(P.y,.759,.783))*
        smooth(Math.abs(p.x),.033,.060)*(1-smooth(Math.abs(p.x),.086,.112));
      close.z+=.0045*armpit*Math.sign(P.z-(origin.z+.017));
      if(!sleeve)return close;
      const arm=armfit(p,side,true);
      const influence=smooth(skin,.18,.84)*Math.max(smooth(Math.abs(p.x),.065,.132),smooth(.673-p.y,.004,.07));
      return close.lerp(arm,influence);
    }
    const y=bracketY(p.y),side=p.x>=0?'P':'N';
    if(kind==='pants'){
      const s=pattern?.side??(side==='P'?1:-1);
      const angle=pattern?.angle??Math.atan2(s*(p.x-s*.052),p.z-.041);
      const dx=Math.sin(angle)*s,dz=Math.cos(angle);
      const signedAngle=Math.atan2(dx,dz);
      const L=traceLower(y,s,signedAngle);
      const H=traceLower(y,0,signedAngle);
      // Carry only quiet hem and pocket details over from the original.
      // Armor clearance isn't fabric thickness on Kemoko.
      const ease=(pattern?.ease??.0022)+.0008*smooth(p.y,.604,.649);
      const length=pattern?.u??0;
      const hem=pattern?.hem??0;
      const slack=ease+hem*smooth(length,.78,1);
      const thighX=L.x+dx*(L.r+slack),thighZ=L.z+dz*(L.r+slack);
      const seatX=H.x+dx*(H.r+ease),seatZ=H.z+dz*(H.r+ease);
      const blend=1-smooth(p.y,.518,.584);
      const inner=Math.sin(angle)<0;
      const center=pattern?.isClosed&&inner;
      const fused=pattern?.isClosed&&!inner&&Math.abs(dx)<1e-6;
      let x=lerp(seatX,thighX,blend),z=lerp(seatZ,thighZ,blend);
      if(center||fused){
        x=origin.x;
        z=H.z+dz*(traceLower(y,0,dz>0?0:Math.PI).r+ease);
        if(center)z=lerp(z,H.z,.81*Math.abs(dx));
      }else{
        // Transition from the center seam to two legs over multiple cloth
        // rows. A one-row split leaves a sharp notch at the front and back.
        const open=1-smooth(p.y,.500,.553);
        const influence=1-smooth(Math.sin(angle),-.04,.58);
        x=lerp(x,origin.x,influence*(1-open));
        if(inner){
          const gap=open*(.0015+.004*(1-smooth(p.y,.485,.548)));
          x=origin.x+s*Math.max(gap,s*(x-origin.x));
        }
      }
      if(pattern&&!pattern.isClosed){
        // An open row belongs only to its own trouser leg. Trace around
        // that leg, not the shared hip ring; blend out of the crotch seam
        // only on the first few rows so the inner thighs cannot fuse.
        const wide=pattern.flare>.010;
        const cutU=smooth(p.y,.522,pattern.end);
        const spread=wide?pattern.flare*(.48+.52*cutU)*smooth(p.y,.553,.505):
          pattern.flare*(1-smooth(p.y,pattern.end,pattern.end+.16));
        const hipBlend=smooth(p.y,.531,.551);
        const middleShift=spread*(wide?.57:.44);
        const cx=L.x+s*middleShift;
        const cz=L.z;
        const rowRoom=smooth(p.y,pattern.end+.10,pattern.end+.005);
        const cutRoom=pattern.kneeLength?rowRoom*(wide?.002:.0055):0;
        // Keep the culotte a broad hanging panel from the thigh down to
        // the cuff. Width must not dip inward to follow a tapered knee.
        const thigh=wide?traceLower(bracketY(.496),s,signedAngle).r:0;
        const cutRadius=wide?lerp(L.r,Math.max(L.r,thigh*.94),smooth(p.y,.507,.442)):L.r;
        const legR=cutRadius+slack+spread+cutRoom;
        const edgeGap=lerp(.0023,.0047,smooth(pattern.step,1,4));
        let targetX=cx+dx*legR;
        // Leave the intended flare outwards. On the inner panel the two
        // hems still need their own distinct edges, even in a narrow stance.
        if(s*(targetX-origin.x)<edgeGap)targetX=origin.x+s*edgeGap;
        const targetZ=cz+dz*legR;
        const transition=(1-hipBlend)*(.55+.45*smooth(pattern.step,1,4));
        x=lerp(x,targetX,transition);
        z=lerp(z,targetZ,transition);
        if(s*(x-origin.x)<edgeGap)x=origin.x+s*edgeGap;
      }
      return V(x,y,z);
    }
    const base=V(origin.x+p.x*1.40,y,origin.z+(p.z-.033)*1.24);
    if(kind!=='brief')return base;
    const angle=Math.atan2(base.x-origin.x,base.z-(origin.z-.013)),seat=traceLower(y,0,angle);
    const fade=smooth(y,.472,.557),r=seat.r+.004;
    base.x=lerp(base.x,seat.x+Math.sin(angle)*r,fade);
    base.z=lerp(base.z,seat.z+Math.cos(angle)*r,fade);
    return base;
  }
  function donorMat(o){
    // Actual source color, materials and textile UVs are retained. No source
    // material/geometry, visibility, suit state or armature is changed.
    return Array.isArray(o.material)?o.material.slice():o.material;
  }
  function sourceTransform(o,stop=sourceRoot){
    if(sourceMatrices[o.uuid])return sourceMatrices[o.uuid];
    const m=new T.Matrix4();
    // Native Leila skinned shell coordinates are already in body bind space.
    if(!o.isSkinnedMesh){
      for(let f=o;f&&f!==stop;f=f.parent){
        if(Object.values(laylaGroups).includes(f)){
          const key=Object.keys(laylaGroups).find(k=>laylaGroups[k]===f);
          const point=bindSource[key]||bindSource[key?.startsWith('shoulder')?'upper'+key.at(-1):'pelvis'];
          m.premultiply(new T.Matrix4().makeTranslation(...point));break;
        }
        f.updateMatrix();m.premultiply(f.matrix);
      }
    }
    sourceMatrices[o.uuid]=m;return m;
  }
  function skinnedFit(o,kind,mode){
    const sg=o.geometry, p=sg.getAttribute('position');
    const si=sg.getAttribute('skinIndex'),sw=sg.getAttribute('skinWeight');
    const named=o.skeleton?.bones.map(b=>remapBone(b,laylaGroups))||[];
    const isSleeve=named.some(k=>/^(elbow|fore|hand)/.test(k));
    const mat=sourceTransform(o);
    const gg=sg.clone();gg.deleteAttribute('skinIndex');gg.deleteAttribute('skinWeight');
    const onTee=kind==='upper'&&p.count===teePattern.length/6&&si&&sw &&
      Math.abs(p.getX(0)-teePattern[0])<.016 && Math.abs(p.getY(0)-teePattern[1])<.021;
    function fitPoint(pt,arm,hint,j){
      const result=shape(pt,kind,arm,isSleeve,hint);
      if(!onTee)return result;
      const k=6*j,dx=pt.x-teePattern[k],dy=pt.y-teePattern[k+1],dz=pt.z-teePattern[k+2];
      const delta=Math.hypot(dx,dy,dz);
      // A garment sharing the tee seam layout gets the exact same shoulder
      // panel and armhole, not a nearest-neighbour reshaping from scratch.
      const match=Math.max(smooth(pt.y,.655,.717),smooth(j,10*48,13*48) * +(j<p.count-48))*(1-smooth(delta,.025,.078));
      if(match>.001){
        const fit=V(teePattern[k+3]+dx*.55,teePattern[k+4]+dy,teePattern[k+5]+dz*.56);
        result.lerp(fit,match);
      }
      return result;
    }
    const xyz=new Float32Array(p.count*3), ids=new Uint16Array(p.count*4), weights=new Float32Array(p.count*4);
    const original=[], armWeights=[];
    const isTrouserPattern=kind==='pants'&&p.count%112===0;
    const cut=o.userData.trouserCut??{flare:0,splitRow:10,followsShin:true};
    let waistY=-Infinity,hemY=Infinity;
    if(isTrouserPattern)for(let j=0;j<p.count;j++){waistY=Math.max(waistY,p.getY(j));hemY=Math.min(hemY,p.getY(j));}
    const shortHem=hemY>.35;
    const styleHem=shortHem?.005:.0016;
    const styleEase=/denim|cargo|outdoor|work/i.test(mode)?.0027:.0018;
    for(let j=0;j<p.count;j++){
      const pt=V().fromBufferAttribute(p,j).applyMatrix4(mat);original.push(pt);
      let arm=0;
      for(let k=0;k<4;k++){
        const n=named[si?.getComponent(j,k)??0];if(isArm(n??''))arm+=sw?.getComponent(j,k)??0;
      }
      armWeights.push(arm);
      const row=isTrouserPattern?Math.floor((j%(p.count/2))/56):0;
      const hint=isTrouserPattern?{
        side:j<p.count/2?1:-1,angle:(j%56)*Math.PI/28,
        isClosed:row<=cut.splitRow,step:row-cut.splitRow,
        flare:cut.flare,end:hemY,kneeLength:hemY>.270&&hemY<.338,
        ease:styleEase,hem:styleHem,u:clamp((waistY-pt.y)/Math.max(.01,waistY-hemY))
      }:null;
      const q=fitPoint(pt,arm,hint,j);
      let waistHit=null,waistMix=0;
      if(hint&&pt.y>.601&&Math.sin(hint.angle)>=-1e-6){
        const dx=hint.side*Math.sin(hint.angle),dz=Math.cos(hint.angle);
        waistMix=smooth(pt.y,.601,.641);
        waistHit=sampleWaist(q.y,dx,dz);
        if(waistHit){
          const edge=waistHit.at;
          q.x=lerp(q.x,edge.x+dx*.0017,waistMix);
          q.z=lerp(q.z,edge.z+dz*.0017,waistMix);
        }
      }
      q.toArray(xyz,j*3);
      if(si&&sw){
        const blend={};
        for(let k=0;k<4;k++){
          const n=named[si.getComponent(j,k)]||'chest',b=index[names[n]],w=sw.getComponent(j,k);
          if(b!==undefined&&w>0)blend[b]=(blend[b]??0)+w;
        }
        if(hint&&!hint.isClosed){
          const leg=hint.side>0?'Left':'Right';
          const kneeY=world[leg+'Leg'].y;
          // Bend at Kemoko's kneecap rather than importing the rotation
          // weights built for the donor's armor and shin proportions.
          const bend=cut.followsShin?1-smooth(q.y,kneeY-.036,kneeY+.032):0;
          const crotch=lerp(.48,1,smooth(hint.step,1,4))*lerp(.78,1,smooth(Math.sin(hint.angle),-.65,.28));
          blend[index.Hips]=hint.step>=4?0:1-crotch;
          const amount=1-blend[index.Hips];
          blend[index[leg+'UpLeg']]=amount*(1-bend);
          blend[index[leg+'Leg']]=amount*bend;
        }
        if(waistHit){
          // Use the same weight distribution as the skin beneath the band,
          // so a bend cannot pull its top edge away from the body.
          for(const k of Object.keys(blend))blend[k]*=1-waistMix;
          const src=waistHit.mesh.geometry.attributes;
          for(let n=0;n<3;n++)for(let k=0;k<4;k++){
            const v=waistHit.id[n], b=src.skinIndex.getComponent(v,k);
            blend[b]=(blend[b]??0)+src.skinWeight.getComponent(v,k)*waistHit.w[n]*waistMix;
          }
        }
        // Add the mid-spine to the source's calibrated abdomen/chest path.
        if(kind==='upper'&&blend[index.Spine]>0&&q.y>.629){
          const f=(1-.52*smooth(q.y,.68,.75))*.48*smooth(q.y,.629,.682);
          const take=blend[index.Spine]*f;blend[index.Spine]-=take;blend[index.Spine1]=(blend[index.Spine1]??0)+take;
        }
        const f=Object.entries(blend).filter(([,w])=>w>1e-7).sort((a,b)=>b[1]-a[1]).slice(0,4);
        const total=f.reduce((t,x)=>t+x[1],0);
        if(total)for(const [k,[n,w]] of f.entries()){ids[j*4+k]=Number(n);weights[j*4+k]=w/total;}
        else{ids[j*4]=index.Hips;weights[j*4]=1;}
      }else{
        let key=kind==='upper'?'chest':'pelvis';
        for(let a=o;a;a=a.parent){
          const j=Object.keys(laylaGroups).find(k=>laylaGroups[k]===a);
          if(j){key=j;break;}
        }
        ids[j*4]=index[names[key]]??index.Hips;weights[j*4]=1;
      }
    }
    if(isTrouserPattern){
      // Fair the open panels along height, leaving the sewn waist and each
      // cuff unchanged. Remove short waves from the sampled muscle contour.
      const n=p.count/2,h=n/56,prev=new Float32Array(xyz.length);
      for(let pass=0;pass<4;pass++){
        prev.set(xyz);
        for(let side=0;side<2;side++)for(let row=cut.splitRow+1;row<h-3;row++)for(let k=0;k<56;k++){
          const v=(side*n+56*row+k)*3;
          const span=prev[v-167]-prev[v+169];
          if(span<.001)continue;
          const u=(prev[v-167]-prev[v+1])/span;
          xyz[v]=lerp(prev[v],lerp(prev[v-168],prev[v+168],u),.48);
          const sign=side?-1:1; xyz[v]=origin.x+sign*Math.max(.0022,sign*(xyz[v]-origin.x));
          xyz[v+2]=lerp(prev[v+2],lerp(prev[v-166],prev[v+170],u),.48);
        }
      }
    }
    gg.setAttribute('position',new T.BufferAttribute(xyz,3));
    gg.setAttribute('skinIndex',new T.BufferAttribute(ids,4));
    gg.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
    delete gg.morphAttributes.normal;
    const deforms=sg.morphAttributes.position??[];
    if(deforms.length&&sg.morphTargetsRelative){
      gg.morphTargetsRelative=true;
      gg.morphAttributes.position=deforms.map(d=>{
        const out=new Float32Array(d.count*3);
        for(let i=0;i<d.count;i++){
          const a=original[i], b=fitPoint(a.clone().add(V().fromBufferAttribute(d,i)),armWeights[i],null,i);
          out.set([b.x-xyz[3*i],b.y-xyz[3*i+1],b.z-xyz[3*i+2]],i*3);
        }
        return new T.BufferAttribute(out,3);
      });
    }
    if(onTee&&gg.index){
      const ix=gg.index.array;
      for(let z=0;z<ix.length;z+=3){
        const [a,b,c]=[ix[z],ix[z+1],ix[z+2]].sort((a,b)=>a-b);
        if(reversedTeeFaces.has((a*1416+b)*1416+c)){
          [ix[z+1],ix[z+2]]=[ix[z+2],ix[z+1]];
        }
      }
    }
    gg.computeVertexNormals();
    if(isTrouserPattern){
      const n=p.count/2,normal=gg.attributes.normal,a=V(),b=V();
      for(let row=0;row<=cut.splitRow;row++)for(const k of row===cut.splitRow?[0,28,...Array.from({length:27},(_,i)=>29+i)]:[0,28]){
        const at=row*56+k,bt=at+n;
        if(Math.hypot(xyz[3*at]-xyz[3*bt],xyz[3*at+1]-xyz[3*bt+1],xyz[3*at+2]-xyz[3*bt+2])>.00005)continue;
        a.fromBufferAttribute(normal,at).add(b.fromBufferAttribute(normal,bt)).normalize();
        normal.setXYZ(at,a.x,a.y,a.z);normal.setXYZ(bt,a.x,a.y,a.z);
      }
    }
    gg.computeBoundingSphere();
    const out=new T.SkinnedMesh(gg,donorMat(o));
    // At least one indexed vertex must actually use a sleeve ring: the
    // formal sleeveless cuts share the same base array but remove those faces.
    const indexArray=sg.index?.array;
    out.userData.teeShoulders=Boolean(onTee && indexArray?.some(i=>i>=21*48&&i<p.count-48));
    if(isTrouserPattern)out.userData.trouserSplit=cut.splitRow;
    out.name=(o.name||mode)+' / Kemoko';out.frustumCulled=false;out.castShadow=true;out.receiveShadow=true;
    return out;
  }
  function moveTrouserPanels(skin){
    const g=skin.geometry.clone(),p=g.attributes.position;
    const mesh=new T.Mesh(g,skin.material);
    mesh.name=skin.name+' / separate panels';
    mesh.userData.kemokoTrouserPanels=true;
    mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
    p.setUsage(T.DynamicDrawUsage);g.attributes.normal.setUsage(T.DynamicDrawUsage);
    skin.visible=false; // keep the bind pattern, draw only the corrected result
    const split=skin.userData.trouserSplit,N=p.count/2;
    const inverse=new T.Matrix4(),hipToActor=new T.Matrix4(),actorToHip=new T.Matrix4();
    const v=V(),a=V(),b=V(),normal=V();
    const joints=['Left','Right'].map(side=>['UpLeg','Leg','Foot'].map(key=>[skeleton.bones[index[side+key]],V()]));
    const hip=skeleton.bones[index.Hips],invHip=skeleton.boneInverses[index.Hips];
    function centerAt(y,chain,out){
      const h=chain[0][1],k=chain[1][1],f=chain[2][1];
      const a=y>=k.y?h:k,b=y>=k.y?k:f;
      return out.copy(a).lerp(b,clamp((a.y-y)/Math.max(.025,a.y-b.y)));
    }
    function update(){
      inverse.copy(actor.matrixWorld).invert();
      hipToActor.multiplyMatrices(inverse,hip.matrixWorld).multiply(invHip);
      actorToHip.copy(hipToActor).invert();
      for(const chain of joints)for(const [bone,point] of chain)
        point.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(inverse).applyMatrix4(actorToHip);
      // Just as for skirts, the simulated pose precedes the renderer's
      // matrix refresh. Read the glTF skin with the current inverse.
      skin.bindMatrixInverse.copy(skin.matrixWorld).invert();
      for(let i=0;i<p.count;i++){
        skin.getVertexPosition(i,v);
        const side=i<N?1:-1,row=Math.floor((i%N)/56);
        if(row>split){
          v.applyMatrix4(actorToHip);
          centerAt(v.y,joints[0],a);centerAt(v.y,joints[1],b);
          const cx=(a.x+b.x)*.5,cz=(a.z+b.z)*.5;
          // Partition the small overlapping area in the gap between both
          // legs, following the diagonal of a stride, not global X.
          normal.set(Math.max(.02,a.x-b.x),0,clamp(a.z-b.z,-.10,.10)*.75).normalize();
          const distance=side*((v.x-cx)*normal.x+(v.z-cz)*normal.z);
          const min=lerp(.0013,.0034,smooth(row,split+1,split+4));
          const feather=Math.max(.004-Math.abs(distance-min),0);
          v.addScaledVector(normal,side*(Math.max(0,min-distance)+feather*feather/.016)).applyMatrix4(hipToActor);
        }
        p.setXYZ(i,v.x,v.y,v.z);
      }
      p.needsUpdate=true;g.computeVertexNormals();
      const normals=g.attributes.normal;
      for(let row=0;row<=split;row++)for(const k of row===split?[0,28,...Array.from({length:27},(_,i)=>29+i)]:[0,28]){
        const l=row*56+k,r=l+N;
        if(Math.hypot(p.getX(l)-p.getX(r),p.getY(l)-p.getY(r),p.getZ(l)-p.getZ(r))>.00005)continue;
        a.fromBufferAttribute(normals,l).add(b.fromBufferAttribute(normals,r)).normalize();
        normals.setXYZ(l,a.x,a.y,a.z);normals.setXYZ(r,a.x,a.y,a.z);
      }
    }
    return {mesh,update};
  }
  function prepareSkirt(donor){
    if(!donor.updateDrape)return;
    // The native skirt builder computes pose data lazily. Snapshot its static
    // tailored pattern synchronously; don't animate/hide the Leila garment at runtime.
    const src=donor.geometry.getAttribute('position');
    const backing=src.array.slice(), show=donor.visible;
    const originalRoot=[sourceRoot.position.clone(),sourceRoot.quaternion.clone(),sourceRoot.scale.clone()];
    const neutral=['pelvis','abdomen','chest','thighP','thighN','kneeP','kneeN','shinP','shinN','footP','footN'];
    const saved=neutral.map(k=>[laylaGroups[k],laylaGroups[k].position.clone(),laylaGroups[k].quaternion.clone()]);
    const def=k=>bindSource[k]??bindSource[k.replace('shin','knee')];
    try{
      sourceRoot.position.set(0,0,0);sourceRoot.quaternion.identity();sourceRoot.scale.setScalar(1);
      for(const k of neutral){
        const group=laylaGroups[k], name=neutral.find(n=>laylaGroups[n]===group.parent);
        group.quaternion.identity();group.position.fromArray(def(k));
        if(name)group.position.sub(V(...def(name)));
      }
      sourceRoot.updateWorldMatrix(true,true);
      donor.visible=true;donor.updateDrape(0,0);
      return donor.geometry.clone();
    }finally {
      sourceRoot.position.copy(originalRoot[0]);sourceRoot.quaternion.copy(originalRoot[1]);sourceRoot.scale.copy(originalRoot[2]);
      for(const [ob,pos,rot] of saved){ob.position.copy(pos);ob.quaternion.copy(rot);}
      sourceRoot.updateWorldMatrix(true,true);
      donor.visible=show;src.array.set(backing);src.needsUpdate=true;donor.geometry.computeVertexNormals();
    }
  }
  // A compact collision cloud of the real cleaned, skinned body (no tail,
  // arms or head). Keep the outer samples per cell and use their true weights.
  let skirtCage;
  function skirtSamples(){
    return skirtCage??=body.map(mesh=>{
      const g=fitGeometry.get(mesh),p=g.attributes.position,j=g.attributes.skinIndex,w=g.attributes.skinWeight;
      const ignored=mesh.skeleton.bones.map(b=>/Tail|Arm|Hand|Head|Neck|Shoulder/.test(b.name));
      const bindMesh=bindToActor.get(mesh),tmp=V(),cells=new Map();
      const perSide=(v)=>{
        const side=v.x<origin.x?'Right':'Left',leg=world[side+'UpLeg'],foot=world[side+'Foot'];
        const t=smooth(v.y,foot.y,leg.y);
        return [lerp(foot.x,leg.x,t),lerp(foot.z,leg.z,t)];
      };
      for(let i=0;i<p.count;i++){
        tmp.fromBufferAttribute(p,i).applyMatrix4(bindMesh);
        if(tmp.y<.07||tmp.y>.643)continue;
        let skip=0;for(let k=0;k<4;k++)if(ignored[j.getComponent(i,k)])skip+=w.getComponent(i,k);
        if(skip>.16)continue;
        const shared=tmp.y>.482,[cx,cz]=shared?[origin.x,origin.z+.004]:perSide(tmp);
        const r=(tmp.x-cx)**2+(tmp.z-cz)**2, a=Math.atan2(tmp.x-cx,tmp.z-cz);
        const k=Math.floor((tmp.y-.07)/.007)*48+(Math.floor((a+Math.PI)*24/(2*Math.PI))%24)+(tmp.x<origin.x&&!shared?24:0);
        if(r>(cells.get(k)?.r??-1))cells.set(k,{i,r,rest:tmp.clone()});
      }
      return {mesh,points:[...cells.values()]};
    });
  }
  function subdivideWaist(g){
    const n=96,p=g.attributes.position, original=g.index;
    const sections=p.count/n-1;
    if(!Number.isInteger(sections)||sections<6||!original)return g;
    const rows=[],ix=[],xyz=[],q=V(),next=V();
    for(let j=0;j<sections;j++){
      rows.push(j);
      // The near edge hugs the curved waist. Sample in-between rows too,
      // rather than cutting a straight chord through the belly.
      if(j<4)rows.push(j+.5);
    }
    rows.push(sections);
    for(const f of rows)for(let i=0;i<n;i++){
      const j=Math.floor(f);
      q.fromBufferAttribute(p,j*n+i);
      if(j!==f)q.lerp(next.fromBufferAttribute(p,(j+1)*n+i),f-j);
      xyz.push(q.x,q.y,q.z);
    }
    const shell=new T.BufferGeometry();
    shell.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    for(let j=0;j<rows.length-1;j++){
      for(let i=0;i<n;i++){
        const a=j*n+i,b=j*n+(i+1)%n,c=a+n,d=b+n;
        ix.push(a,c,b,b,c,d);
      }
      const src=Math.floor(rows[j])*n*6, slot=g.groups.find(g=>src>=g.start&&src<g.start+g.count);
      shell.addGroup(j*n*6,n*6,slot?.materialIndex??0);
    }
    shell.setIndex(ix);g.dispose();return shell;
  }
  function skirtFit(o,mode){
    const g=subdivideWaist(prepareSkirt(o)??o.geometry.clone()),p=g.getAttribute('position'),mat=sourceTransform(o);
    // All skirt patterns are rings of 96 vertices and a final inner hem
    // strip. Preserve the original index, material groups, length and pleats.
    const N=96,A=32,R=p.count/N-1,tau=2*Math.PI;
    if(!Number.isInteger(R)||R<6)throw new Error('Invalid skirt pattern: '+mode);
    const obj=new T.Mesh(g,donorMat(o));
    obj.name=(o.name||mode)+' / drape';obj.frustumCulled=false;obj.castShadow=true;obj.receiveShadow=true;
    p.setUsage(T.DynamicDrawUsage);
    const v=V(),pose=V(),actorInverse=new T.Matrix4(),restore=new T.Matrix4(),hipInner=new T.Matrix4();
    const modelToHip=new T.Matrix4(),invHip=skeleton.boneInverses[index.Hips];
    const dirs=Array.from({length:A},(_,k)=>[Math.sin(k*tau/A),Math.cos(k*tau/A)]);
    const rays=Array.from({length:N},(_,k)=>[Math.sin(k*tau/N),Math.cos(k*tau/N)]);
    const planes=rays.map(([x,z])=>dirs.flatMap(([u,v],j)=>{
      const dot=x*u+z*v;return dot>.10?[[j,1/dot]]:[];
    }));
    const shapeRows=Array.from({length:R},(_,row)=>{
      let h=0,x=0,z=0,radial=0;
      for(let k=0;k<N;k++){
        v.fromBufferAttribute(p,row*N+k).applyMatrix4(mat);h+=v.y;
        x=Math.max(x,Math.abs(v.x));z=Math.max(z,Math.abs(v.z-(bindSource.pelvis[2]+.012)));
      }
      return {y:bracketY(h/N),x,z};
    });
    const top=shapeRows[0].y,hem=shapeRows.at(-1).y,depth=top-hem;
    if(depth<.025)throw new Error('No rest outline for Kemoko skirt '+mode);
    // Keep the first panel close to the actual seat and upper thigh, then
    // extend a single A-line to the hem (not the donor's armor-shaped flare).
    const fitEnd=Math.min(.161,depth*.71);
    const pleatMode=/skirt|pleat|sailor|ribbon|academy|tennis/.test(mode.toLowerCase());
    const folds=[.18,0,.09,.34,.60,.78,1,.82],cage=skirtSamples();
    const support=new Float32Array(R*A),restR=new Float32Array(R*N),radii=new Float32Array(R*N);
    const samples=cage.flatMap(x=>x.points.map(t=>t.rest));
    const centerZ=shapeRows.map(({y})=>traceLower(Math.max(y,top-fitEnd),0,0).z);
    const planeY=shapeRows.map(({y})=>y);
    const slopes=planeY.map(y=>smooth((top-y)/depth,0,.38));
    const slabs=planeY.map((y,i)=>.005+.57*Math.max(planeY[Math.max(0,i-1)]-y,y-planeY[Math.min(R-1,i+1)]));
    function section(out,points,tilt){
      out.fill(-.25);
      for(const q of points){
        const bend=tilt*(q.z-origin.z);
        for(let row=0;row<R;row++){

          // A small overlap between adjacent sections catches a leg
          // between two cloth rows without making ridges in the fabric.
          if(Math.abs(q.y-bend*slopes[row]-planeY[row])>slabs[row])continue;
          const x=q.x-origin.x,z=q.z-centerZ[row];
          for(let k=0;k<A;k++)out[row*A+k]=Math.max(out[row*A+k],x*dirs[k][0]+z*dirs[k][1]);
        }
      }
    }
    function bound(row,k,margin){
      let radius=Infinity;
      for(const [j,inv] of planes[k])radius=Math.min(radius,(support[row*A+j]+margin)*inv);
      return Math.max(0,radius);
    }
    section(support,samples,0);
    const full=depth>.325,wide=shapeRows.at(-1).x>.119;
    const fitRow=shapeRows.reduce((best,a,i)=>Math.abs(top-a.y-fitEnd)<Math.abs(top-shapeRows[best].y-fitEnd)?i:best,0);
    const hemFlare=full?.042:wide?.033:pleatMode?.026:.019;
    const clean=new Float32Array(R*N),safe=new Float32Array(R*N);
    for(let row=0;row<R;row++)for(let k=0;k<N;k++){
      const i=row*N+k; safe[i]=bound(row,k,.0039);
      // Smooth the sampled body in angle before designing the fabric.
      for(let a=-7;a<=7;a++)clean[i]+=bound(row,(k+N+a)%N,.0053)*(8-Math.abs(a))/64;
    }
    for(let pass=0;pass<7;pass++){
      radii.set(clean);
      for(let row=1;row<R-1;row++)for(let k=0;k<N;k++){
        const i=row*N+k,w=(planeY[row-1]-planeY[row])/(planeY[row-1]-planeY[row+1]);
        clean[i]=lerp(radii[i],lerp(radii[i-N],radii[i+N],w),.58);
      }
    }
    for(let row=0;row<R;row++){
      const drop=top-planeY[row],u=clamp(drop/depth);
      for(let k=0;k<N;k++){
        const [x]=rays[k],i=row*N+k;
        const flare=smooth(drop,fitEnd*.74,fitEnd);
        const start=clean[fitRow*N+k]+.003;
        const line=start+hemFlare*Math.max(0,(drop-fitEnd)/Math.max(.018,depth-fitEnd))*(.82+.18*Math.abs(x));
        // No extra clearance at the waist. Down the skirt, suppress
        // anatomical dents so the lower panel is cut as one sweep.
        const base=Math.max(safe[i],lerp(clean[i],line,flare));
        restR[i]=base+(pleatMode?.0045:.0011)*folds[k%8]*smooth(u,.24,.86);
      }
    }
    // Attach the top of the skirt to exact points on the animated body.
    // Fade that constraint out below the waist so the moving leg solver
    // still owns the lower panel and the designed hem stays intact.
    const bandRows=planeY.map(y=>1-smooth(top-y,.011,.063));
    const band=bandRows.flatMap((f,row)=>f>0?rays.map(([x,z])=>sampleWaist(planeY[row],x,z)):Array(N).fill(null));
    const skinPoint=V(),bandPoint=V(),bandMatrices=new Map(),sewn=band.map(a=>a?V():null);
    for(const w of band)if(w&&!bandMatrices.has(w.mesh))bandMatrices.set(w.mesh,new T.Matrix4());
    const picked=cage.map(({mesh,points})=>({mesh,points,posed:points.map(()=>V())}));
    const posed=picked.flatMap(x=>x.posed);
    const bends=['Left','Right'].map(side=>({start:skeleton.bones[index[side+'UpLeg']],end:skeleton.bones[index[side+'Leg']]}));
    const corrections=new Float32Array(R*N),filter=new Float32Array(R*N);
    function update(dt=0){
      actorInverse.copy(actor.matrixWorld).invert();
      restore.multiplyMatrices(actorInverse,skeleton.bones[index.Hips].matrixWorld).multiply(invHip);
      hipInner.copy(restore).invert();
      let forward=0;
      for(const b of bends){
        b.start.getWorldPosition(v).applyMatrix4(actorInverse).applyMatrix4(hipInner);
        b.end.getWorldPosition(pose).applyMatrix4(actorInverse).applyMatrix4(hipInner);
        forward=Math.max(forward,pose.sub(v).normalize().z);
      }
      // A raised knee lifts the cloth instead of pushing a deep fold at the
      // hem. The waist stays level; compensate by measuring tilted sections.
      // Keep the contact solve in the same hip-local coordinates as the cloth.
      const tilt=.39*smooth(forward,.30,.94);
      for(const {mesh,points,posed:dest} of picked){
        // The host updates bone/world matrices before rendering, which does
        // NOT refresh Three's attached skin-bind inverse. CPU skin samples
        // must use the current mesh transform, not the previous drawn frame.
        mesh.bindMatrixInverse.copy(mesh.bindMode==='attached'?mesh.matrixWorld:mesh.bindMatrix).invert();
        modelToHip.multiplyMatrices(hipInner,actorInverse).multiply(mesh.matrixWorld);
        for(let i=0;i<points.length;i++)mesh.getVertexPosition(points[i].i,dest[i]).applyMatrix4(modelToHip);
      }
      section(support,posed,tilt);
      for(const [mesh,m] of bandMatrices)m.multiplyMatrices(actorInverse,mesh.matrixWorld);
      for(let i=0;i<band.length;i++){
        const anchor=band[i];
        if(!anchor)continue;
        const dst=sewn[i].set(0,0,0),j=Math.floor(i/N);
        for(let k=0;k<3;k++){
          anchor.mesh.getVertexPosition(anchor.id[k],skinPoint);
          dst.addScaledVector(skinPoint,anchor.w[k]);
        }
        dst.applyMatrix4(bandMatrices.get(anchor.mesh));
        skinPoint.set(anchor.dx,0,anchor.dz).transformDirection(restore);
        dst.addScaledVector(skinPoint,.0030+.0020*smooth(anchor.dz,.78,1)*smooth(top-planeY[j],.002,.012));
      }
      for(let row=0;row<R;row++)for(let k=0;k<N;k++){
        const i=row*N+k;
        corrections[i]=Math.max(0,bound(row,k,.0058)-restR[i]);
      }
      // Spread contact over neighboring fabric; outward correction is
      // immediate, while any slack returns smoothly as the leg moves away.
      const decay=Math.exp(-Math.min(.1,dt)*22);
      for(let row=0;row<R;row++)for(let k=0;k<N;k++){
        const i=row*N+k,a=corrections[row*N+(k+N-2)%N],b=corrections[row*N+(k+2)%N];
        const above=corrections[Math.max(0,row-1)*N+k],below=corrections[Math.min(R-1,row+1)*N+k];
        radii[i]=Math.max(corrections[i],.65*above,.65*below,.76*a,.76*b);
      }
      // A contact pushes a patch of fabric, not a single row. Limit support
      // gradients along the panels so a sprint cannot make a single spike.
      for(let row=R-2;row>=2;row--)for(let k=0;k<N;k++){
        const i=row*N+k;
        radii[i]=Math.max(radii[i],radii[i+N]-(planeY[row]-planeY[row+1])*1.05);
      }
      for(let row=1;row<R;row++)for(let k=0;k<N;k++){
        const i=row*N+k;
        radii[i]=Math.max(radii[i],radii[i-N]-(planeY[row-1]-planeY[row])*1.08);
      }
      for(let row=0;row<R;row++)for(let k=0;k<N;k++){
        const i=row*N+k;
        let soft=0;
        for(let a=-6;a<=6;a++)soft+=radii[row*N+(k+N+a)%N]*(7-Math.abs(a))/49;
        const c=Math.max(radii[i],soft+.0008*smooth(soft,.002,.008));
        filter[i]=dt>0?Math.max(c,filter[i]*decay):c;
      }
      for(let row=0;row<=R;row++)for(let k=0;k<N;k++){
        const j=Math.min(row,R-1),i=j*N+k;
        const [dx,dz]=rays[k],r=restR[i]+filter[i]-(row===R?.0015:0);
        const z=centerZ[j]+r*dz;
        const y=planeY[j]+tilt*(z-origin.z)*slopes[j]+(row===R?.002:0);
        v.set(origin.x+r*dx,y,z).applyMatrix4(restore);
        if(sewn[i]){
          // Smooth small surface creases out of the actual sewn edge
          // without changing its height or bringing back a broad stand-off.
          bandPoint.set(0,0,0);let weight=0;
          for(let d=-3;d<=3;d++){
            const node=sewn[j*N+(k+N+d)%N],w=4-Math.abs(d);
            if(node){bandPoint.addScaledVector(node,w);weight+=w;}
          }
          bandPoint.multiplyScalar(1/weight);
          v.lerp(bandPoint,bandRows[j]);
        }
        p.setXYZ(row*N+k,v.x,Math.max(.008,v.y),v.z);
      }
      p.needsUpdate=true;g.computeVertexNormals();
    }
    return {obj,update,hem,top};
  }
  function attachWearable(src,key,where=null,mode='accessory'){
    const target=skeleton.bones[index[names[key]||'Hips']];
    if(!target)return null;
    const destination=where?.clone()??world[names[key]??'Hips'].clone();
    const copy=src.clone(true);copy.visible=true;copy.name=(src.name||mode)+' / Kemoko';
    const q=src.quaternion.clone();
    if(key.startsWith('hand'))q.premultiply(armCoords['elbow'+key.at(-1)].q);
    const matrix=new T.Matrix4().compose(destination,q,src.scale.clone());
    const m=skeleton.boneInverses[skeleton.bones.indexOf(target)].clone().multiply(matrix);
    target.add(copy);m.decompose(copy.position,copy.quaternion,copy.scale);
    copy.visible=false;
    return copy;
  }
  const accessoryModels=Object.create(null);
  for(const [i,o] of accessories.entries()){
    const id=o.key??String(i),key=o.joint??'head',old=bindSource[key]??bindSource.head;
    const target=world[names[key]??'Head'].clone(), t=o.model.position;
    let dest;
    if(o.region==='head'){
      dest=target.add(V(t.x*1.02,t.y+(id==='bunny'?.018:.008),t.z+.013));
    }else if(o.region==='wrist'){
      dest=target.add(t.clone().applyQuaternion(armCoords.elbowP.q));
    }else{
      dest=shape(V(...old).add(t),'upper',0,false);
      dest.z+=.009;
    }
    accessoryModels[id]=attachWearable(o.model,key,dest,'accessory');
  }
  function costumeDetails(id){
    const ret=[];
    if(id!=='classicBunny'&&id!=='bunnySuit')return ret;
    const classic=id==='classicBunny';
    for(const [key,t] of Object.entries(laylaGroups)){
      if(!['neck','handP','handN','pelvis'].includes(key))continue;
      for(const o of t.children){
        const exact=classic?o.name.startsWith('Classic Bunny /'):o.name==='Bunny costume / powder-puff tail';
        const cuff=!classic&&key.startsWith('hand')&&o.isGroup&&o.children.length===2&&o.children[0]?.geometry?.type==='CylinderGeometry'&&o.children[1]?.geometry?.type==='SphereGeometry';
        if(!exact&&!cuff)continue;
        const prev=world[names[key]], v=prev.clone().add(o.position);
        if(key.startsWith('hand'))v.copy(prev).add(o.position.clone().applyQuaternion(armCoords['elbow'+key.at(-1)].q));
        else if(key==='neck')v.z+=.008;
        const accessory=attachWearable(o,key,v,id);
        if(accessory){
          accessory.userData.kemokoCostumeTail=o.name.endsWith(' / powder-puff tail');
          ret.push(accessory);
        }
      }
    }
    return ret;
  }
  function snapshotRow(row){
    if(fitCache.has(row.id))return fitCache.get(row.id);
    if(row.id==='tee')return {id:'tee',native:true};
    const packageRoot=new T.Group(), updates=[], components=[];
    packageRoot.name='Kemoko closet / '+row.id;packageRoot.visible=false;
    function bindSection(src,kind){
      src.traverse(o=>{
        if(!o.isMesh||!o.geometry?.getAttribute('position'))return;
        if(kind==='skirt'&&o.updateDrape){
          const q=skirtFit(o,row.id);packageRoot.add(q.obj);updates.push(q.update);
          components.push({kind:'skirt',hem:q.hem,top:q.top});return;
        }
        const fitted=skinnedFit(o,kind,row.id);
        packageRoot.add(fitted);
        if(fitted.userData.trouserSplit!==undefined){
          const drape=moveTrouserPanels(fitted);
          packageRoot.add(drape.mesh);updates.push(drape.update);
        }
        const p=fitted.geometry.getAttribute('position');
        let lo=Infinity,hi=-Infinity;
        const topology=fitted.geometry.index;
        for(let i=0;i<(topology?.count??p.count);i++){
          const y=p.getY(topology?topology.getX(i):i);lo=Math.min(lo,y);hi=Math.max(hi,y);
        }
        components.push({kind,hem:lo,top:hi,teeShoulders:fitted.userData.teeShoulders});
      });
    }
    function lower(src){return src?.isSkinnedMesh?'pants':src?.updateDrape?'skirt':'brief';}
    bindSection(row.mesh,row.slot==='bottom'?lower(row.mesh):'upper');
    if(row.bottom)bindSection(row.bottom,lower(row.bottom));
    if(!components.length)throw new Error('Fitted catalogue item has no cloth: '+row.id);
    actor.add(packageRoot);actor.updateWorldMatrix(true,true);
    // Use the GLB inverse-bind palette in actor coordinates, independent of
    // both the current Kemoko pose and the original Layla scene.
    packageRoot.traverse(m=>{if(m.isSkinnedMesh)m.bind(skeleton,new T.Matrix4());});
    const out={id:row.id,root:packageRoot,updates,components,extra:costumeDetails(row.id)};
    fitCache.set(row.id,out);return out;
  }
  let current=none(),bath=false;
  const raw=(()=>{try{return JSON.parse(storage?.getItem(storageKey));}catch{return null;}})();
  if(raw&&typeof raw==='object'){
    for(const k of slots)if(byId(registry,raw[k])?.slot===k)current[k]=raw[k];
  }
  if(!raw&&byId(registry,'tee'))current.top='tee';
  if(!raw&&byId(registry,'skirt'))current.bottom='skirt';
  if(current.set)current.top=current.bottom='';
  const localSelects={};
  let accessory='';
  try{const stored=storage?.getItem(storageKey+'.accessory')??'';if(stored&&accessoryModels[stored])accessory=stored;}catch{}
  const acc=selects.accessory;
  if(acc){
    if(!acc.options.length)acc.add(new Option('なし',''));
    for(const [i,row] of accessories.entries())acc.add(new Option(row.name,row.key??String(i)));
    acc.value=accessory;acc.disabled=!accessories.length;
    acc.addEventListener('change',()=>wearAccessory(acc.value));
  }
  function wearAccessory(id=''){
    if(id&&!accessoryModels[id])return false;
    accessory=id;if(acc)acc.value=id;
    for(const [k,o] of Object.entries(accessoryModels))if(o)o.visible=!bath&&id===k;
    try{storage?.setItem(storageKey+'.accessory',id);}catch{}
    return true;
  }
  for(const slot of slots){
    const sel=selects[slot];if(!sel)continue;
    localSelects[slot]=sel;
    if(sel.options.length===0)sel.add(new Option(slot==='set'?'なし・上下別':'なし', ''));
    const groups=new Map();
    for(const row of Object.values(registry).filter(v=>v.slot===slot)){
      const op=new Option(row.name,row.id);
      const collection=catalogGroups[row.collection];
      if(collection){
        if(!groups.has(collection)){
          const g=sel.ownerDocument.createElement('optgroup');g.label=collection;groups.set(collection,g);sel.add(g);
        }
        groups.get(collection).append(op);
      }else sel.add(op);
    }
    sel.disabled=false;
    sel.addEventListener('change',()=>wear(slot,sel.value));
  }
  function controls(){for(const [k,node] of Object.entries(localSelects)){node.value=current[k];node.setAttribute('aria-label','ケモ子の'+({top:'トップス',bottom:'ボトムス',set:'上下セット'})[k]);}}
  function masks(active){
    const lower=active.flatMap(x=>x.components??[]).filter(s=>s.kind!=='upper');
    const upper=active.find(x=>x.components?.some(z=>z.kind==='upper'));
    const shirt=upper?.components.filter(x=>x.kind==='upper')||[];
    let low=2,high=0,clo=2,chi=0,cx=0,armLow=2,armTop=0,armX=0;
    if(lower.length){
      const pants=lower.find(x=>x.kind==='pants'), skirt=lower.find(x=>x.kind==='skirt');
      if(pants){low=pants.hem+.004;high=pants.top-.005;}
      else if(skirt){low=skirt.top-Math.min(.118,(skirt.top-skirt.hem)*.43);high=skirt.top-.006;}
      // High-cut briefs use no broad trouser mask; the geometric cut stays distinct.
    }
    if(shirt.length){
      const hem=Math.min(...shirt.map(s=>s.hem));
      clo=Math.max(.623,hem+.012);chi=.746;cx=.073;
      const strapless=['classicBunny','silverMasquerade','dress','noirEvening','merlot','bunnySuit','rinkCircuit'];
      if(strapless.includes(upper.id)){chi=.718;cx=.045;}
      else if(!['silverHalter','roseWrap'].includes(upper.id)){armLow=.718;armTop=.765;armX=.095;}
      if(['crop','inkCrop','lilacTee','silverHalter','roseWrap'].includes(upper.id))clo=Math.max(clo,.675);
    }
    const native=active.some(x=>x.native), sleeve=shirt.find(x=>x.teeShoulders);
    for(const [i,m] of bodies.entries()){
      m.relax.value.set(sleeve&&!native?1:0,Math.max(.701,(sleeve?.hem??0)+.008));
      const mesh=body[i];
      mesh.morphTargetInfluences[mesh.morphTargetDictionary.coverage_white_tee]=native||sleeve?1:0;
      m.uniform.value.set(low,high,clo,chi);
      m.top.value.set(cx,armLow,armTop,armX);m.origin.value.copy(origin);
    }
  }
  function refresh(){
    const want=new Set(bath?[]:Object.values(current).filter(Boolean));
    const active=[];
    for(const id of want)active.push(snapshotRow(byId(registry,id)));
    for(const [id,v] of fitCache){
      v.root.visible=want.has(id);for(const detail of v.extra??[])detail.visible=v.root.visible&&(!detail.userData.kemokoCostumeTail||(!customTail&&tailShown));
    }
    for(const [k,v] of Object.entries(accessoryModels))if(v)v.visible=!bath&&accessory===k;
    for(const m of tee)m.visible=want.has('tee');
    // Lower and upper cover each use an independent band; separators can coexist.
    masks(active);
    actor.updateWorldMatrix(true,true);
    for(const k of active)for(const f of k.updates??[])f(0);
    controls();
  }
  function wear(slot,id=''){
    if(!slots.includes(slot)||id&&byId(registry,id)?.slot!==slot)return false;
    const next={...current,[slot]:id};
    if(id&&slot==='set')next.top=next.bottom='';
    else if(slot!=='set')next.set='';
    if(id)snapshotRow(registry[id]); // keep the old outfit if fit creation throws
    current=next;refresh();
    try{storage?.setItem(storageKey,JSON.stringify(current));}catch{}
    return true;
  }
  const upperFrame=V(),lowerFrame=V(),up=V(),tmp=V();
  function update(dt=0){
    if(bath)return;
    actor.updateWorldMatrix(true,true);
    up.set(0,1,0).transformDirection(actor.matrixWorld);
    const folds=[];
    for(const side of ['Left','Right']){
      skeleton.bones[index[side+'Arm']].getWorldPosition(upperFrame);
      skeleton.bones[index[side+'ForeArm']].getWorldPosition(lowerFrame);
      folds.push(smooth(tmp.copy(lowerFrame).sub(upperFrame).normalize().dot(up),-.62,.37));
    }
    for(const id of Object.values(current).filter(Boolean)){
      if(id==='tee'){
        for(const tt of tee)tt.traverse(o=>{
          const morph=o.morphTargetDictionary, values=o.morphTargetInfluences;
          if(morph?.lift_L!==undefined)values[morph.lift_L]=folds[0];
          if(morph?.lift_R!==undefined)values[morph.lift_R]=folds[1];
        });
        continue;
      }
      const wear=fitCache.get(id);
      for(const f of wear?.updates??[])f(dt);
      wear?.root.traverse(o=>{
        const arr=o.morphTargetInfluences;if(arr?.length>1){arr[0]=folds[0];arr[1]=folds[1];}
      });
    }
  }
  refresh();
  return {
    wear,wearAccessory,setTail,tailVisible:()=>tailShown,current:()=>({...current}),update,
    setBath(on){on=!!on;if(on!==bath){bath=on;refresh();}},
    fitAll(){return Object.values(registry).map(row=>{const x=snapshotRow(row);return {id:row.id,parts:x.components?.length??1};})}
  };
}
