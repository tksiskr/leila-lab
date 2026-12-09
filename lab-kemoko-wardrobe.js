import {teeFit,tailFit} from './lab-kemoko-fit.js?v=230';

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
function localEnvelope(T,bones,meshes,inv){
  const tmp=new T.Vector3(),cloud=[];
  for(const mesh of meshes){
   const p=mesh.geometry.getAttribute('position'),i=mesh.geometry.getAttribute('skinIndex'),w=mesh.geometry.getAttribute('skinWeight');
   const s=mesh.skeleton;
   for(let j=0;j<p.count;j+=2){
    tmp.fromBufferAttribute(p,j).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv);
    if(tmp.y>.650||tmp.y<.055)continue;
    let nonleg=0;
    for(let k=0;k<4;k++)if(/KemokoTail|Arm|Shoulder|Hand|Head/.test(s.bones[i.getComponent(j,k)]?.name??''))nonleg+=w.getComponent(j,k);
    if(nonleg<.24)cloud.push(tmp.clone());
   }
  }
  const hip=bones.Hips;
  const extent=[];
  for(let h=.07;h<=.64;h+=.014){
    const candidates=cloud.filter(p=>Math.abs(p.y-h)<.015);
    const rows=[];
    for(let side of [-1,1]){
      const a=candidates.filter(p=>(p.x-hip.x)*side>=0);
      if(a.length){
        const compact=(k,q)=>a.map(p=>p[k]).sort((a,b)=>a-b)[Math.floor((a.length-1)*q)];
        const xmin=compact('x',.025),xmax=compact('x',.975), back=compact('z',.02),front=compact('z',.98);
        rows.push({cx:(xmin+xmax)/2,cz:(front+back)/2,rx:(xmax-xmin)/2,rz:(front-back)/2});
      }else rows.push({cx:hip.x+side*.055,cz:hip.z,rx:.036,rz:.032});
    }
    extent.push(rows);
  }
  return (y,side)=>{
    const t=clamp((y-.07)/.014,0,extent.length-1), n=Math.min(extent.length-2,Math.floor(t)),k=side>0?1:0;
    const a=extent[n][k],b=extent[n+1][k],r={};
    for(const name of Object.keys(a))r[name]=lerp(a[name],b[name],t-n);
    return r;
  };
}
function makeShield(T,mesh){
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
  const uniform={value:new T.Vector4(2,0,2,0)}, top={value:new T.Vector4()}, origin={value:new T.Vector3()};
  const patch=shader=>{
    shader.uniforms.kemokoClothBounds=uniform;shader.uniforms.kemokoClothTop=top;shader.uniforms.kemokoClothOrigin=origin;
    shader.vertexShader='attribute vec4 kemokoRestCloth; varying vec4 vKemokoCloth; varying vec3 vKemokoPoint;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvKemokoCloth=kemokoRestCloth; vKemokoPoint=position;');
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
  mat.onBeforeCompile=function(shader,renderer){original.call(this,shader,renderer);patch(shader);};
  mat.customProgramCacheKey=()=>key+'-kemoko-wear-2';
  mesh.material=mat;
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
  depth.onBeforeCompile=patch;depth.customProgramCacheKey=()=> 'kemoko-wardrobe-depth-2';mesh.customDepthMaterial=depth;
  return {uniform,top,origin};
}
export function installKemokoWardrobe({T,actor,registry,laylaGroups,accessories=[],selects={},storage=globalThis.localStorage}){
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
  const sourceMatrices={}, fitCache=new Map(), tailoredMaterials=new WeakMap();
  const sourceRoot=laylaGroups.pelvis.parent;
  const bodies=body.map(mesh=>makeShield(T,mesh));
  const sizeLeg=localEnvelope(T,world,body,toActor);
  const tailBones=Array.from({length:7},(_,i)=>skeleton.bones.find(b=>b.name.startsWith('KemokoTail')&&b.name.endsWith(String(i+1).padStart(2,'0'))));
  const tailPoints={value:tailFit.map(row=>new T.Vector4(...row.slice(0,4)))};
  const tailWidth={value:new Float32Array(tailFit.map(row=>row[4]*(1.16+.10*smooth(row[1],.33,.43))))};
  const tailInverse={value:new T.Matrix4()};
  const poseT=V(),matT=new T.Matrix4();
  function updateTail(){
    if(tailBones.some(b=>!b))return;
    tailInverse.value.copy(actor.matrixWorld).invert();
    for(const [i,[x,y,z,rx,rz,j]] of tailFit.entries()){
      const b=tailBones[j], inv=skeleton.boneInverses[skeleton.bones.indexOf(b)];
      matT.multiplyMatrices(tailInverse.value,b.matrixWorld).multiply(inv);
      poseT.set(x,y,z).applyMatrix4(matT);
      tailPoints.value[i].set(poseT.x,poseT.y,poseT.z,rx*(1.16+.12*smooth(y,.33,.43)));
    }
  }
  function useTailOpening(o){
    if(tailBones.some(b=>!b))return;
    const patch=shader=>{
      shader.uniforms.kemokoTailPath=tailPoints;shader.uniforms.kemokoTailWidth=tailWidth;shader.uniforms.kemokoTailActorInverse=tailInverse;
      shader.vertexShader='varying vec3 vKemokoTailCloth;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvKemokoTailCloth=(modelMatrix*vec4(transformed,1.0)).xyz;');
      shader.fragmentShader='uniform vec4 kemokoTailPath['+tailFit.length+']; uniform float kemokoTailWidth['+tailFit.length+']; uniform mat4 kemokoTailActorInverse; varying vec3 vKemokoTailCloth;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
        vec3 kemokoClothAt=(kemokoTailActorInverse*vec4(vKemokoTailCloth,1.0)).xyz;
        for (int k=0; k<${tailFit.length-1}; k++) {
          vec4 a=kemokoTailPath[k], b=kemokoTailPath[k+1];
          vec3 metric=vec3((a.w+b.w)*0.5,0.020,(kemokoTailWidth[k]+kemokoTailWidth[k+1])*0.5);
          vec3 axis=(b.xyz-a.xyz)/metric, offset=(kemokoClothAt-a.xyz)/metric;
          float t=clamp(dot(offset,axis)/max(dot(axis,axis),0.000001),0.0,1.0);
          vec3 radii=vec3(mix(a.w,b.w,t),0.017,mix(kemokoTailWidth[k],kemokoTailWidth[k+1],t));
          if(length((kemokoClothAt-mix(a.xyz,b.xyz,t))/radii)<1.0) discard;
        }`);
    };
    const wrap=src=>{
      if(tailoredMaterials.has(src))return tailoredMaterials.get(src);
      const out=src.clone(), old=src.onBeforeCompile, key=src.customProgramCacheKey();
      out.onBeforeCompile=function(shader,r){old.call(this,shader,r);patch(shader);};
      out.customProgramCacheKey=()=>key+'-kemoko-tail-clearance-230';
      tailoredMaterials.set(src,out);return out;
    };
    o.material=Array.isArray(o.material)?o.material.map(wrap):wrap(o.material);
    const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
    depth.onBeforeCompile=patch;depth.customProgramCacheKey=()=> 'kemoko-tail-depth-230';o.customDepthMaterial=depth;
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
  const P=V(),Q=V(),F=V();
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
      if(!sleeve)return P.clone();
      const arm=armfit(p,side,true);
      const influence=smooth(skin,.18,.84)*Math.max(smooth(Math.abs(p.x),.065,.132),smooth(.673-p.y,.004,.07));
      return P.clone().lerp(arm,influence);
    }
    const y=bracketY(p.y),side=p.x>=0?'P':'N';
    if(kind==='pants'){
      const s=pattern?.side??(side==='P'?1:-1);
      const blend=1-smooth(p.y,.548,.595),r=sizeLeg(y,s);
      const originalX=(p.y>.367?lerp(.043,.047,smooth(p.y,.367,.57)):lerp(.083,.045,smooth(p.y,.15,.367)))*s;
      const originalZ=p.y>=.367?lerp(.048,.040,smooth(p.y,.385,.561)):lerp(.021,.052,smooth(p.y,.20,.367));
      const ang=pattern?.angle??Math.atan2((p.x-originalX)*s,p.z-originalZ),dx=Math.sin(ang)*s,dz=Math.cos(ang);
      // Keep the real donor's circumference detail, but remove its large
      // shell radii around Layla's ankle and knee armor before refitting.
      const donor=Math.hypot(p.x-originalX,p.z-originalZ);
      const expected=1/Math.hypot(dx/(p.y>.48?.045:.029),dz/(p.y>.46?.044:.034));
      const fabric=clamp(donor-expected,-.002,.013)*.45;
      const radius=1/Math.hypot(dx/(clamp(r.rx,.015,.058)+.006),dz/(clamp(r.rz,.015,.060)+.007))+fabric;
      const tightX=r.cx+dx*radius,lz=r.cz+dz*radius;
      const hipX=p.x*1.45+origin.x,hipZ=(p.z-.035)*1.25+origin.z;
      // Sew both crotch seams to the same center. They must not be separated
      // or cross when the two leg contours transition away from the seat.
      const centerline=pattern?.isCrotch?(1-smooth(Math.abs(p.x),.002,.011)):0;
      const lx=lerp(origin.x,tightX,1-centerline);
      return V(lerp(hipX,lx,blend),y,lerp(hipZ,lz,blend));

    }
    return V(origin.x+p.x*1.40,y,origin.z+(p.z-.033)*1.24);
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
    const xyz=new Float32Array(p.count*3), ids=new Uint16Array(p.count*4), weights=new Float32Array(p.count*4);
    const original=[], armWeights=[];
    for(let j=0;j<p.count;j++){
      const pt=V().fromBufferAttribute(p,j).applyMatrix4(mat);original.push(pt);
      let arm=0;
      for(let k=0;k<4;k++){
        const n=named[si?.getComponent(j,k)??0];if(isArm(n??''))arm+=sw?.getComponent(j,k)??0;
      }
      armWeights.push(arm);
      const hint=kind==='pants'&&p.count%112===0?{side:j<p.count/2?1:-1,angle:(j%56)*Math.PI/28,isCrotch:pt.y>=.547}:null;
      const q=shape(pt,kind,arm,isSleeve,hint);q.toArray(xyz,j*3);
      if(si&&sw){
        const blend={};
        for(let k=0;k<4;k++){
          const n=named[si.getComponent(j,k)]||'chest',b=index[names[n]],w=sw.getComponent(j,k);
          if(b!==undefined&&w>0)blend[b]=(blend[b]??0)+w;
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
          const a=original[i], b=shape(a.clone().add(V().fromBufferAttribute(d,i)),kind,armWeights[i],isSleeve);
          out.set([b.x-xyz[3*i],b.y-xyz[3*i+1],b.z-xyz[3*i+2]],i*3);
        }
        return new T.BufferAttribute(out,3);
      });
    }
    gg.computeVertexNormals();gg.computeBoundingSphere();
    const out=new T.SkinnedMesh(gg,donorMat(o));
    out.name=(o.name||mode)+' / Kemoko';out.frustumCulled=false;out.castShadow=true;out.receiveShadow=true;
    return out;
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
  function skirtFit(o,mode){
    const g=prepareSkirt(o)??o.geometry.clone(),p=g.getAttribute('position');
    const mat=sourceTransform(o);
    const cloth=o.material;
    const obj=new T.Mesh(g,cloth);
    obj.name=(o.name||mode)+' / drape';obj.frustumCulled=false;obj.castShadow=true;obj.receiveShadow=true;
    const points=[];let top=-Infinity,hem=Infinity;
    for(let i=0;i<p.count;i++){
      const q=shape(V().fromBufferAttribute(p,i).applyMatrix4(mat),'skirt',0,false);
      points.push(q);top=Math.max(top,q.y);hem=Math.min(hem,q.y);
    }
    if(!Number.isFinite(top)||top-hem<.025)throw new Error('No rest outline for Kemoko skirt '+mode);
    const env=[];
    for(let i=0;i<points.length;i++){const q=points[i];env.push((top-q.y)/Math.max(.01,top-hem));}
    const ring=V(), restore=new T.Matrix4(), hipInner=new T.Matrix4(), actorInverse=new T.Matrix4(), knee=[V(),V()], foot=[V(),V()], thigh=[V(),V()];
    const invHip=skeleton.boneInverses[index.Hips];
    let clock=0;
    function update(dt=0){
      clock+=dt;actorInverse.copy(actor.matrixWorld).invert();
      restore.multiplyMatrices(actorInverse,skeleton.bones[index.Hips].matrixWorld).multiply(invHip);
      hipInner.copy(restore).invert();
      for(const [i,s] of ['Left','Right'].entries()){
        skeleton.bones[index[s+'UpLeg']].getWorldPosition(thigh[i]).applyMatrix4(actorInverse).applyMatrix4(hipInner);
        skeleton.bones[index[s+'Leg']].getWorldPosition(knee[i]).applyMatrix4(actorInverse).applyMatrix4(hipInner);
        skeleton.bones[index[s+'Foot']].getWorldPosition(foot[i]).applyMatrix4(actorInverse).applyMatrix4(hipInner);
      }
      function along(y,a,b,other){
        if(y>=b.y||!other)return a.clone().lerp(b,clamp((a.y-y)/Math.max(.024,a.y-b.y)));
        return b.clone().lerp(other,clamp((b.y-y)/Math.max(.024,b.y-other.y)));
      }
      const spread=clamp(Math.abs(knee[0].z-knee[1].z)/.16,0,1);
      for(let i=0;i<p.count;i++){
        const b=points[i],u=clamp(env[i]),r=Math.hypot(b.x-origin.x,b.z-origin.z);
        const dx=(b.x-origin.x)/Math.max(.0001,r),dz=(b.z-origin.z)/Math.max(.0001,r);
        let hp=b.y;
        const raised=Math.max(knee[0].z,knee[1].z)-origin.z;
        if(raised>.115)hp+=Math.max(0,dz)*u*smooth(raised,.10,.25)*Math.min(.075,.32*raised);
        let support=-Infinity;
        for(let s=0;s<2;s++){
          const center=along(hp,thigh[s],knee[s],foot[s]), size=sizeLeg(hp,s===0?1:-1);
          support=Math.max(support,dx*(center.x-origin.x)+dz*(center.z-origin.z)+Math.hypot(size.rx*dx,size.rz*dz)+.010);
        }
        const rim=Math.max(r,support*smooth(u,0,.24))+.002*spread*u*Math.sin(clock*4+dx*4);
        ring.set(origin.x+rim*dx,hp,origin.z+rim*dz).applyMatrix4(restore);
        ring.y=Math.max(.008,ring.y);
        p.setXYZ(i,ring.x,ring.y,ring.z);
      }
      p.needsUpdate=true;g.computeVertexNormals();
    }
    return {obj,update,hem,top};
  }
  function attachWearable(src,key,where=null,mode='accessory'){
    const target=key==='tail'?tailBones[1]:skeleton.bones[index[names[key]||'Hips']];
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
        else if(key==='pelvis'&&tailBones[1]){
          v.setFromMatrixPosition(skeleton.boneInverses[skeleton.bones.indexOf(tailBones[1])].clone().invert());v.z-=.027;
        }
        const accessory=attachWearable(o,key==='pelvis'&&tailBones[1]?'tail':key,v,id);if(accessory)ret.push(accessory);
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
          const q=skirtFit(o,row.id);useTailOpening(q.obj);packageRoot.add(q.obj);updates.push(q.update);
          components.push({kind:'skirt',hem:q.hem,top:q.top});return;
        }
        const fitted=skinnedFit(o,kind,row.id);
        if(kind!=='upper')useTailOpening(fitted);
        packageRoot.add(fitted);
        const p=fitted.geometry.getAttribute('position');
        let lo=Infinity,hi=-Infinity;
        for(let i=0;i<p.count;i++){lo=Math.min(lo,p.getY(i));hi=Math.max(hi,p.getY(i));}
        components.push({kind,hem:lo,top:hi});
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
      if(pants){low=pants.hem+.014;high=pants.top-.016;}
      else if(skirt){low=skirt.top-Math.min(.118,(skirt.top-skirt.hem)*.43);high=skirt.top-.018;}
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
    for(const m of bodies){
      m.uniform.value.set(low,high,clo,chi);
      m.top.value.set(cx,armLow,armTop,armX);m.origin.value.copy(origin);
    }
  }
  function refresh(){
    const want=new Set(bath?[]:Object.values(current).filter(Boolean));
    const active=[];
    for(const id of want)active.push(snapshotRow(byId(registry,id)));
    for(const [id,v] of fitCache){
      v.root.visible=want.has(id);for(const detail of v.extra??[])detail.visible=v.root.visible;
    }
    for(const [k,v] of Object.entries(accessoryModels))if(v)v.visible=!bath&&accessory===k;
    for(const m of tee)m.visible=want.has('tee');
    for(const m of body)m.morphTargetInfluences[m.morphTargetDictionary.coverage_white_tee]=+want.has('tee');
    // Lower and upper cover each use an independent band; separators can coexist.
    masks(active);
    actor.updateWorldMatrix(true,true);updateTail();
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
    actor.updateWorldMatrix(true,true);updateTail();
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
    wear,wearAccessory,current:()=>({...current}),update,
    setBath(on){on=!!on;if(on!==bath){bath=on;refresh();}},
    fitAll(){return Object.values(registry).map(row=>{const x=snapshotRow(row);return {id:row.id,parts:x.components?.length??1};})}
  };
}
