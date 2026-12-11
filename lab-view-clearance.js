// This changes the view only. Collision, activity targets and character geometry stay put.
export function createViewClearance(T){
  const furniture=[], trees=new Map(), batches=[], activeFurniture=new Set(), faintTrees=new Set(), hotTrees=new Set();
  const ray=new T.Raycaster(), hit=[], origin=new T.Vector3(), screen=new T.Vector3(), direction=new T.Vector3(), boxHit=new T.Vector3();
  const matrix=new T.Matrix4(), hidden=new T.Matrix4().makeScale(0,0,0), color=new T.Color();
  let scanIn=0, time=0;
  const materials=m=>Array.isArray(m)?m:[m];
  const visible=(mesh,own=true)=>{
    for(let o=own?mesh:mesh.parent;o;o=o.parent)if(!o.visible)return false;
    return true;
  };
  const opaque=m=>!!m&&m.visible!==false&&m.colorWrite!==false&&(m.opacity??1)>.45&&(m.transmission??0)<.65;
  function meshBox(m){
    if(m.isInstancedMesh){if(!m.boundingBox)m.computeBoundingBox();return m.boundingBox;}
    if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();
    return m.geometry.boundingBox;
  }
  function addFurniture(root){
    const roots=Array.isArray(root)?root:[root];
    const entry={objects:[],bounds:new T.Box3(),until:-1,value:1};
    for(const group of roots.filter(Boolean)){
      group.updateWorldMatrix(true,true);
      group.traverse(o=>{
        if(!o.isMesh||!o.geometry||!materials(o.material).some(opaque))return;
        const box=meshBox(o);
        if(!box||box.isEmpty())return;
        const bounds=box.clone().applyMatrix4(o.matrixWorld);
        if(bounds.max.y<.06)return;
        entry.bounds.union(bounds);
        entry.objects.push({o,bounds,shader:o.isReflector||materials(o.material).some(m=>m.isShaderMaterial)});
      });
    }
    if(entry.objects.length)furniture.push(entry);
  }
  function addTreeBatch(mesh,owners,opacity){
    mesh.updateWorldMatrix(true,false);
    const sourceBounds=mesh.geometry.boundingBox??(mesh.geometry.computeBoundingBox(),mesh.geometry.boundingBox);
    const ghost=new T.InstancedMesh(mesh.geometry,mesh.material.clone(),mesh.count);
    ghost.name=mesh.name+' / 透過';ghost.count=0;ghost.visible=false;ghost.frustumCulled=false;
    ghost.material.transparent=true;ghost.material.depthWrite=false;ghost.material.opacity=opacity;
    mesh.parent.add(ghost);
    const batch={mesh,ghost,instances:[],proxy:new T.Mesh(mesh.geometry,mesh.material)};
    batches.push(batch);
    for(let i=0;i<owners.length;i++){
      const id=owners[i];
      if(id<0)continue;
      if(!trees.has(id))trees.set(id,{id,entries:[],bounds:new T.Box3(),until:-1});
      const instance=new T.Matrix4();mesh.getMatrixAt(i,instance);
      const bounds=sourceBounds.clone().applyMatrix4(matrix.multiplyMatrices(mesh.matrixWorld,instance));
      const item={batch,i,id,instance,bounds,faded:false};batch.instances.push(item);
      const tree=trees.get(id);tree.entries.push(item);tree.bounds.union(bounds);
    }
  }
  function boxBefore(box){
    if(box.containsPoint(origin))return true;
    return !!ray.ray.intersectBox(box,boxHit)&&origin.distanceToSquared(boxHit)<ray.far*ray.far;
  }
  function meshesBlock(entry){
    for(const rec of entry.objects){
      const {o}=rec;
      if(!visible(o,!rec.hidden)||!boxBefore(rec.bounds))continue;
      hit.length=0;o.raycast(ray,hit);
      if(hit.length)return true;
    }
    return false;
  }
  function treeBlocks(tree){
    for(const rec of tree.entries){
      const {mesh,proxy}=rec.batch;
      if(!visible(mesh)||!boxBefore(rec.bounds))continue;
      proxy.matrixWorld.multiplyMatrices(mesh.matrixWorld,rec.instance);
      hit.length=0;proxy.raycast(ray,hit);
      if(hit.length)return true;
    }
    return false;
  }
  function drawTrees(force=false){
    let changed=force;
    for(const tree of [...hotTrees]){
      if(tree.until<time){hotTrees.delete(tree);if(faintTrees.delete(tree.id))changed=true;}
      else if(!faintTrees.has(tree.id)){faintTrees.add(tree.id);changed=true;}
    }
    if(!changed)return;
    for(const {mesh,ghost,instances} of batches){
      let count=0,dirty=false;
      for(const rec of instances){
        const next=faintTrees.has(rec.id);
        if(next!==rec.faded){
          mesh.setMatrixAt(rec.i,next?hidden:rec.instance);
          rec.faded=next;dirty=true;
        }
        if(!next)continue;
        ghost.setMatrixAt(count,rec.instance);
        if(mesh.instanceColor){mesh.getColorAt(rec.i,color);ghost.setColorAt(count,color);}
        count++;
      }
      if(dirty)mesh.instanceMatrix.needsUpdate=true;
      ghost.count=count;
      if(count){ghost.instanceMatrix.needsUpdate=true;if(ghost.instanceColor)ghost.instanceColor.needsUpdate=true;}
      ghost.visible=count>0&&visible(mesh);
    }
  }
  function scan(camera,points){
    camera.updateMatrixWorld(true);
    origin.setFromMatrixPosition(camera.matrixWorld);
    for(const point of points){
      screen.copy(point).project(camera);
      if(screen.z< -1||screen.z>1||Math.abs(screen.x)>1.07||Math.abs(screen.y)>1.07)continue;
      direction.copy(point).sub(origin);
      const distance=direction.length();if(distance<.08)continue;
      ray.set(origin,direction.divideScalar(distance));ray.near=.015;ray.far=distance-.055;
      for(const item of furniture){
        if(item.until>=time+.205||!boxBefore(item.bounds)||!meshesBlock(item))continue;
        item.until=time+.24;activeFurniture.add(item);
      }
      for(const tree of trees.values()){
        if(tree.until>=time+.205||!boxBefore(tree.bounds)||!treeBlocks(tree))continue;
        tree.until=time+.24;hotTrees.add(tree);
      }
    }
  }
  function furnitureOpacity(entry,target){
    const value=entry.value;
    for(const rec of entry.objects){
      const o=rec.o;
      if(rec.shader){
        // A reflection shader cannot be made translucent by material.opacity.
        // Let the frame fade normally and only remove the mirrored pane.
        if(target<1&&!rec.hidden&&o.visible){rec.hidden=true;o.visible=false;}
        else if(value===1&&rec.hidden){o.visible=true;rec.hidden=false;}
        continue;
      }
      if(value<1){
        if(!rec.clones){
          rec.source=o.material;rec.shadow=o.castShadow;
          rec.clones=materials(rec.source).map(m=>{
            const c=m.clone();c.transparent=true;c.depthWrite=false;return c;
          });
          o.material=Array.isArray(rec.source)?rec.clones:rec.clones[0];
        }
        rec.clones.forEach((m,i)=>{
          const original=materials(rec.source)[i];
          m.opacity=original.opacity*value;
          if(m.color&&original.color)m.color.copy(original.color);
          if(m.emissive&&original.emissive)m.emissive.copy(original.emissive);
        });
        o.castShadow=rec.shadow&&value>.5;
      }else if(rec.clones){
        o.material=rec.source;o.castShadow=rec.shadow;
        rec.clones.forEach(m=>m.dispose());rec.clones=null;
      }
    }
  }
  function frame(camera,points,dt){
    const step=Math.max(0,Math.min(.12,dt));time+=step;scanIn-=step;
    if(scanIn<=0){scanIn=.085;scan(camera,points);drawTrees();}
    for(const {mesh,ghost} of batches)if(ghost.count)ghost.visible=visible(mesh);
    for(const entry of activeFurniture){
      const target=entry.until>=time?.11:1;
      entry.value+=Math.sign(target-entry.value)*Math.min(Math.abs(target-entry.value),step*(target<1?10:4.7));
      if(Math.abs(entry.value-target)<.001)entry.value=target;
      furnitureOpacity(entry,target);
      if(entry.value===1&&target===1)activeFurniture.delete(entry);
    }
  }
  function reset(){
    for(const entry of activeFurniture){entry.value=1;entry.until=-1;furnitureOpacity(entry,1);}
    activeFurniture.clear();
    hotTrees.clear();faintTrees.clear();for(const tree of trees.values())tree.until=-1;
    drawTrees(true);scanIn=0;
  }
  return {addFurniture,addTreeBatch,frame,reset,refreshTrees:()=>{if(faintTrees.size)drawTrees(true);}};
}
