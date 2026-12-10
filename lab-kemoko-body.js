import {smoothKemokoBodyData} from './lab-kemoko-body-data.js?v=239';

// Keep the approved GLB as the source of identity, UVs, rig, and textures.
// The tailored skin is a bind-pose correction for the original body surface only.
export function smoothKemokoSkin(actor){
  let body=null;
  actor.traverse(mesh=>{
    if(mesh.isSkinnedMesh&&mesh.material?.name==='Kemoko | original body')body=mesh;
  });
  const geometry=body?.geometry, p=geometry?.getAttribute('position'), n=geometry?.getAttribute('normal');
  if(!p||!n||p.count!==50295||body.userData.kemokoSmooth239)return false;
  const data=Uint8Array.from(atob(smoothKemokoBodyData),x=>x.charCodeAt(0));
  const size=p.count*3;
  if(data.length!==size*3)return false;
  const xyz=new DataView(data.buffer,0,size*2), normals=new Int8Array(data.buffer,size*2,size);
  const coveredIndex=body.morphTargetDictionary?.coverage_white_tee;
  const cp=geometry.morphAttributes.position?.[coveredIndex], cn=geometry.morphAttributes.normal?.[coveredIndex];
  for(let i=0;i<p.count;i++){
    const k=i*3, dx=xyz.getInt16(2*k,true)*.000002, dy=xyz.getInt16(2*(k+1),true)*.000002, dz=xyz.getInt16(2*(k+2),true)*.000002;
    p.setXYZ(i,p.getX(i)+dx,p.getY(i)+dy,p.getZ(i)+dz);
    const ox=n.getX(i),oy=n.getY(i),oz=n.getZ(i);
    const ax=ox+normals[k]/55,ay=oy+normals[k+1]/55,az=oz+normals[k+2]/55;
    const l=Math.hypot(ax,ay,az)||1, nx=ax/l,ny=ay/l,nz=az/l;
    n.setXYZ(i,nx,ny,nz);
    // The white tee's authored hidden-body clearance remains the target when
    // worn. Rebase just that relative key against the revised bind-pose skin.
    if(geometry.morphTargetsRelative&&cp&&(dx||dy||dz))cp.setXYZ(i,cp.getX(i)-dx,cp.getY(i)-dy,cp.getZ(i)-dz);
    if(geometry.morphTargetsRelative&&cn&&(normals[k]||normals[k+1]||normals[k+2]))cn.setXYZ(i,cn.getX(i)+ox-nx,cn.getY(i)+oy-ny,cn.getZ(i)+oz-nz);
  }
  releaseKemokoUnderarms(body);
  p.needsUpdate=true;n.needsUpdate=true;
  if(cp)cp.needsUpdate=true;if(cn)cn.needsUpdate=true;
  // The baked bump texture also traces the strands. Tone it down without
  // affecting the actual ears, mane or tail, which have separate materials.
  if(body.material.normalMap)body.material.normalScale.multiplyScalar(.22);
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  body.userData.kemokoSmooth239=true;
  return true;
}

// The scan joins the inner upper arm to the flank too low. Move the bottom
// of that fold up and give the rib surface back to the torso, while keeping
// a continuous, skin-weighted crease at the shoulder.
function releaseKemokoUnderarms(body){
  const g=body.geometry, p=g.getAttribute('position'),n=g.getAttribute('normal');
  const j=g.getAttribute('skinIndex'),w=g.getAttribute('skinWeight');
  if(!j||!w||!body.skeleton)return;
  const names=body.skeleton.bones.map(b=>b.name.replace(/^mixamorig\W*/i,''));
  const armP=names.indexOf('LeftArm'),armN=names.indexOf('RightArm'),rib=names.indexOf('Spine1');
  if(Math.min(armP,armN,rib)<0)return;
  const ramp=(x,a,b)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
  const rise=(x,y,z)=>.034*ramp(x,.041,.055)*(1-ramp(x,.067,.086))
    *ramp(z,-.008,.014)*(1-ramp(z,.066,.093))*ramp(y,.668,.685)*(1-ramp(y,.698,.774));
  const ci=body.morphTargetDictionary?.coverage_white_tee;
  const cp=g.morphAttributes.position?.[ci],cn=g.morphAttributes.normal?.[ci];
  const d=.0002;
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),z=p.getZ(i),dx=p.getX(i)+.040,x=Math.abs(dx),sign=Math.sign(dx);
    if(x<=.021||x>=.103||y<=.668||y>=.776||z<=-.063||z>=.106)continue;
    const dy=rise(x,y,z);
    if(dy>1e-8){
      p.setY(i,y+dy);
      const ox=n.getX(i),oy=n.getY(i),oz=n.getZ(i);
      const a=(rise(x+d,y,z)-rise(x-d,y,z))/(2*d)*sign;
      const b=(rise(x,y+d,z)-rise(x,y-d,z))/(2*d);
      const c=(rise(x,y,z+d)-rise(x,y,z-d))/(2*d);
      const vy=oy/(1+b),vx=ox-a*vy,vz=oz-c*vy,len=Math.hypot(vx,vy,vz)||1;
      const nx=vx/len,ny=vy/len,nz=vz/len;
      n.setXYZ(i,nx,ny,nz);
      if(g.morphTargetsRelative&&cp)cp.setY(i,cp.getY(i)-dy);
      if(g.morphTargetsRelative&&cn)cn.setXYZ(i,cn.getX(i)+ox-nx,cn.getY(i)+oy-ny,cn.getZ(i)+oz-nz);
    }
    const amount=ramp(y,.681,.700)*(1-ramp(y,.735,.776))
      *ramp(z,-.063,-.040)*(1-ramp(z,.076,.106))*ramp(x,.021,.037)*(1-ramp(x,.087,.103));
    if(amount<=.0005)continue;
    const weights=new Map();
    const add=(id,value)=>{if(value>0)weights.set(id,(weights.get(id)??0)+value);};
    for(let slot=0;slot<4;slot++)add(j.getComponent(i,slot),w.getComponent(i,slot)*(1-amount));
    const toArm=ramp(x+.40*(.040-z),.055,.080)*ramp(z,-.008,.015);
    add(sign>0?armP:armN,amount*toArm);
    add(rib,amount*(1-toArm));
    const keep=[...weights].sort((a,b)=>b[1]-a[1]).slice(0,4);
    const sum=keep.reduce((n,e)=>n+e[1],0);
    for(let slot=0;slot<4;slot++){
      j.setComponent(i,slot,keep[slot]?.[0]??0);
      w.setComponent(i,slot,(keep[slot]?.[1]??0)/sum);
    }
  }
  j.needsUpdate=true;w.needsUpdate=true;
}
