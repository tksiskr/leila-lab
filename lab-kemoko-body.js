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
  p.needsUpdate=true;n.needsUpdate=true;
  if(cp)cp.needsUpdate=true;if(cn)cn.needsUpdate=true;
  // The baked bump texture also traces the strands. Tone it down without
  // affecting the actual ears, mane or tail, which have separate materials.
  if(body.material.normalMap)body.material.normalScale.multiplyScalar(.22);
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  body.userData.kemokoSmooth239=true;
  return true;
}
