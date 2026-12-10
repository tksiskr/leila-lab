// Kemoko's proportions and joint lengths are not Layla's. Copying local Euler
// angles would rotate different bind axes and miss the floor, props and dog.
// Instead take a fresh pose from a Layla motion driver, in driver-root space,
// then solve the target chains with Kemoko's existing rest rig.

// The grafted face has a vertical Head/Neck blend meant for the neck joint.
// The chin projects in front of that joint and lies in the blend's low band:
// follow the head there, feather into the throat, and leave the torso alone.
function bindKemokoJaw(T, meshes, head, neck){
  const pos=new T.Vector3(), center=head.getWorldPosition(new T.Vector3());
  const smooth=T.MathUtils.smoothstep;
  for (const mesh of meshes){
    if (!/^Kemoko \| (original body|preferred head)$/.test(mesh.material?.name??'')) continue;
    const headIndex=mesh.skeleton.bones.indexOf(head),neckIndex=mesh.skeleton.bones.indexOf(neck);
    const p=mesh.geometry.attributes.position;
    const joints=mesh.geometry.attributes.skinIndex;
    const weights=mesh.geometry.attributes.skinWeight;
    if(headIndex<0||neckIndex<0||!p||!joints||!weights)continue;
    let changed=false;
    for(let i=0;i<p.count;i++){
      pos.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).sub(center);
      if(pos.y<-.067||pos.y>.005||pos.z<-.010||Math.abs(pos.x)>.061)continue;
      // The anterior jaw is rigid with the eyes/nose. The falloff slopes
      // upward toward the ear and dissolves down into the deformable neck.
      const front=smooth(pos.z,-.008,.023);
      const across=1-smooth(Math.abs(pos.x),.033,.057);
      const solidY=-.014-.014*front;
      const jaw=across*front*smooth(pos.y,solidY-.026,solidY);
      // The seam is an overlap of the two grafted materials, not one set
      // of shared vertices. Give both sides the same Head/Neck blend just
      // at the visible forward overlap so they stay together while turning.
      const stitch=(1-smooth(Math.abs(pos.y+.033),.0045,.012))*
        smooth(pos.z,.009,.013)*(1-smooth(Math.abs(pos.x),.047,.059));
      if(jaw<.001&&stitch<.001)continue;
      let old=0, slot=-1, weak=0;
      const ids=[], ws=[];
      for(let k=0;k<4;k++){
        const id=joints.getComponent(i,k), w=weights.getComponent(i,k);
        ids.push(id);ws.push(w);
        if(id===headIndex&&w>0){old+=w;if(slot<0)slot=k;}
        if(w<ws[weak])weak=k;
      }
      const next=Math.max(old,jaw);
      if(next-old>=.0001){
        if(slot<0)slot=weak;
        let sum=0;
        for(let k=0;k<4;k++){
          if(k===slot||ids[k]===headIndex)ws[k]=0;
          sum+=ws[k];
        }
        for(let k=0;k<4;k++)ws[k]=sum>0?ws[k]*(1-next)/sum:0;
        ids[slot]=headIndex;ws[slot]=sum>0?next:1;
      }else if(stitch<.001)continue;
      if(stitch>.001){
        const blend=new Map();
        const add=(id,w)=>blend.set(id,(blend.get(id)??0)+w);
        for(let k=0;k<4;k++)if(ws[k]>0)add(ids[k],ws[k]*(1-stitch));
        add(headIndex,jaw*stitch);add(neckIndex,(1-jaw)*stitch);
        const keep=[...blend].sort((a,b)=>b[1]-a[1]).slice(0,4);
        const sum=keep.reduce((total,[,w])=>total+w,0);
        for(let k=0;k<4;k++){ids[k]=keep[k]?.[0]??0;ws[k]=(keep[k]?.[1]??0)/sum;}
      }
      joints.setXYZW(i,...ids);weights.setXYZW(i,...ws);
      changed=true;
    }
    if(changed){joints.needsUpdate=true;weights.needsUpdate=true;}
  }
}

export function createKemokoRig({T,asset,groups,sourceDefinitions}){
  const assetRoot=asset.scene??asset;
  const root=new T.Group();
  root.name='Kemoko actor';
  root.add(assetRoot);
  const v=()=>new T.Vector3(), q=()=>new T.Quaternion(), m=()=>new T.Matrix4();
  const bones=Object.create(null);
  const meshList=[];
  assetRoot.traverse(o=>{
    if(o.isBone){
      const k=o.name.replace(/^mixamorig\W*/i,'');
      bones[k]=o;
    }
    if(o.isSkinnedMesh){
      // The cast bounds of the original bind pose do not enclose a capoeira
      // kick or a reaching arm. Skip Three's static frustum test for these.
      o.frustumCulled=false;
      o.castShadow=true;
      o.receiveShadow=true;
      meshList.push(o);
    }
  });
  const sides=[['Left','P'],['Right','N']];
  const transfers=[['Hips','pelvis'],['Spine','abdomen'],['Spine2','chest'],['Neck','neck'],['Head','head']];
  for (const [label,key] of sides) {
    transfers.push([label+'Shoulder','chest'],[label+'Arm','upper'+key],[label+'ForeArm','elbow'+key],
      [label+'Hand','hand'+key],[label+'UpLeg','thigh'+key],[label+'Leg','knee'+key],[label+'Foot','foot'+key]);
  }
  const sourceKeys=new Set(transfers.map(t=>t[1]));
  for(const s of sourceKeys)if(!groups[s])throw new Error('Kemoko: source joint missing '+s);
  for(const [s] of transfers)if(!bones[s])throw new Error('Kemoko: target bone missing '+s);
  if(!meshList.length)throw new Error('Kemoko: skinned character asset is missing');
  root.updateMatrixWorld(true);
  bindKemokoJaw(T,meshList,bones.Head,bones.Neck);
  // Center Kemoko on the motion driver's world origin without changing the
  // relative positions of mesh, rig, and every garment in the asset.
  const cx=bones.Hips.getWorldPosition(v()).x;
  assetRoot.position.x-=cx;
  root.updateMatrixWorld(true);
  const rest=Object.create(null),sourceRest=Object.create(null),frame=Object.create(null);
  const targetRestHipLocal=bones.Hips.position.clone();
  for (const s of [...transfers.map(t=>t[0]),'Spine1']){
    const b=bones[s];
    rest[s]={p:b.getWorldPosition(v()),q:b.getWorldQuaternion(q()),local:b.quaternion.clone()};
  }
  for (const s of sourceKeys) {
    const d=sourceDefinitions?.[s];
    sourceRest[s]={p:d?v().fromArray(d.slice(1,4)):v(),q:q()};
    frame[s]={p:v(),q:q()};
  }
  const invRoot=m(), invDriver=m(), driverQ=q(), invDriverQ=q();
  const torsoMidQ=q(), rootParent=m(), transform=m(), pQ=q(), desiredQ=q(), worldQ=q(), swingQ=q();
  const curr=v(), spot=v(), axis=v(), bend=v(), uDir=v(), solverTip=v(), elbow=v(), delta=v();
  const oldP=v(), lastRoot=v(), linear=v();
  const pivot=new T.Vector3(0,1,0), checkUp=v(), foreBend=new T.Vector3(0,0,1);
  const floorDelta=v(), tmpScale=v(), posWorld=v(), modelPos=v(), sourceSole=v();
  const armLocal=new Map();
  const contact=[];
  // Sample actual rest geometry at heel, toe and both lateral edges. This is
  // a handful of skinned vertices each frame, rather than walking the mesh.
  for(const [label, side] of sides){
    for(const [b,ch] of [['Arm','ForeArm'],['ForeArm','Hand'],['UpLeg','Leg'],['Leg','Foot']]){
      const o=bones[label+b],pt=rest[label+ch].p.clone();
      o.worldToLocal(pt);
      armLocal.set(o,pt.normalize());
    }
    const byStrip=new Map(), checkX=rest[label+'Foot'].p.x;
    for(const mesh of meshList){
      if(mesh.geometry.morphAttributes?.position?.some((a,i)=>Object.keys(mesh.morphTargetDictionary??{}).some(k=>k.startsWith('lift_')&&mesh.morphTargetDictionary[k]===i)))continue;
      const a=mesh.geometry.attributes.position;
      for(let i=0;i<a.count;i++){
        modelPos.fromBufferAttribute(a,i).applyMatrix4(mesh.matrixWorld);
        if(modelPos.y>.040||Math.abs(modelPos.x-checkX)>.056)continue;
        const k=Math.floor(modelPos.z/.022)+':'+Math.floor((modelPos.x-checkX)/.021);
        const old=byStrip.get(k);
        if(!old||modelPos.y<old.y)byStrip.set(k,{mesh,i,y:modelPos.y});
      }
    }
    for(const sample of byStrip.values())contact.push(sample);
  }
  const tails=Object.values(bones).filter(b=>/^KemokoTail[._]?\d/i.test(b.name)).sort((a,b)=>a.name.localeCompare(b.name))
    .map(b=>{
      const bind=b.getWorldQuaternion(q()).invert();
      return {b,rest:b.quaternion.clone(),side:new T.Vector3(0,0,1).applyQuaternion(bind),
        raise:new T.Vector3(1,0,0).applyQuaternion(bind)};
    });
  const footPads=[new T.Vector3(0,-.082,-.032),new T.Vector3(0,-.082,.067)];
  const hands=Object.fromEntries(sides.map(([s])=>[s,{
    upper:rest[s+'Arm'].p.distanceTo(rest[s+'ForeArm'].p),
    lower:rest[s+'ForeArm'].p.distanceTo(rest[s+'Hand'].p)
  }]));
  const legs=Object.fromEntries(sides.map(([s])=>[s,{
    upper:rest[s+'UpLeg'].p.distanceTo(rest[s+'Leg'].p),
    lower:rest[s+'Leg'].p.distanceTo(rest[s+'Foot'].p)
  }]));
  let first=true, seconds=0, velocity=0, rotVel=0, prevYaw=0;
  const localPoint=(b,out)=>b.getWorldPosition(out).applyMatrix4(invRoot);
  function sourcePose(actor,g,writeRest=false){
    actor.updateWorldMatrix(true,false);
    invDriver.copy(actor.matrixWorld).invert();
    actor.matrixWorld.decompose(posWorld,driverQ,tmpScale);
    invDriverQ.copy(driverQ).invert();
    for(const k of sourceKeys){
      const o=g[k], f=writeRest?sourceRest[k]:frame[k];
      o.updateWorldMatrix(true,false);
      f.p.setFromMatrixPosition(o.matrixWorld).applyMatrix4(invDriver);
      o.getWorldQuaternion(f.q); f.q.premultiply(invDriverQ).normalize();
    }
  }
  if(!sourceDefinitions){
    const a=groups.pelvis.parent;
    if(!a)throw new Error('Kemoko: source bind root is missing');
    sourcePose(a,groups,true);
  }
  function setModelRotation(name,inModel){
    const b=bones[name];
    root.getWorldQuaternion(worldQ);
    worldQ.multiply(inModel);
    b.parent.getWorldQuaternion(pQ).invert();
    b.quaternion.copy(pQ.multiply(worldQ)).normalize();
    b.updateMatrix();
  }
  function fromSource(name,key){
    desiredQ.copy(sourceRest[key].q).invert().premultiply(frame[key].q).multiply(rest[name].q).normalize();
    return desiredQ;
  }
  function align(name,key,direction,weight=1){
    const want=fromSource(name,key);
    if(direction.lengthSq()>1e-10){
      uDir.copy(armLocal.get(bones[name])).applyQuaternion(want);
      swingQ.setFromUnitVectors(uDir.normalize(),spot.copy(direction).normalize()).multiply(want);
      want.slerp(swingQ,weight);
    }
    setModelRotation(name,want);
  }
  function moveHip(offset){
    const b=bones.Hips;
    b.parent.getWorldQuaternion(pQ).invert();
    root.getWorldQuaternion(worldQ);
    b.position.copy(targetRestHipLocal).add(delta.copy(offset).applyQuaternion(worldQ).applyQuaternion(pQ));
    b.updateMatrix();
  }
  function solveChain(firstBone,midBone,tipBone,sourceFirst,sourceMid,sourceTip,target,lengths,arm=false,support=null){
    localPoint(bones[firstBone],oldP);
    axis.subVectors(target,oldP);
    let dist=axis.length();
    if(dist<1e-5){
      axis.subVectors(frame[sourceTip].p,frame[sourceFirst].p).normalize();
      if(axis.lengthSq()<.1)axis.set(0,-1,0);
    }else axis.multiplyScalar(1/dist);
    const a=lengths.upper, b=lengths.lower;
    dist=T.MathUtils.clamp(dist,Math.abs(a-b)+.002,a+b-.0006);
    // In a straight limb both circle intersections coincide: keep the small,
    // anatomically valid bend in the direction that the source knee/elbow used.
    if(support?.pole)bend.subVectors(support.pole,oldP);
    else bend.subVectors(frame[sourceMid].p,frame[sourceFirst].p);
    bend.addScaledVector(axis,-bend.dot(axis));
    if(bend.lengthSq()<.000045){
      // Knees bend in the direction of the pelvis's forward, not the camera.
      bend.copy(foreBend).applyQuaternion(frame[arm?'chest':'pelvis'].q).multiplyScalar(arm?-1:1);
      bend.addScaledVector(axis,-bend.dot(axis));
      if(bend.lengthSq()<.001){bend.set(1,0,0);bend.addScaledVector(axis,-bend.dot(axis));}
    }
    bend.normalize();
    const f=(dist*dist+a*a-b*b)/(2*dist);
    if(support?.turn){
      const derivative=v().crossVectors(axis,bend);
      const sign=derivative.dot(support.inward)>=0?1:-1;
      bend.applyAxisAngle(axis,sign*support.turn);
    }
    const radius=Math.sqrt(Math.max(0,a*a-f*f));
    elbow.copy(oldP).addScaledVector(axis,f);
    if(support?.side&&radius>1e-6){
      const vertical=v().set(0,1,0).addScaledVector(axis,-axis.y);
      const extent=vertical.length();
      if(extent>1e-4){
        vertical.divideScalar(extent);
        const opening=v().crossVectors(axis,vertical).normalize();
        if(opening.dot(support.side)<0)opening.negate();
        const h=T.MathUtils.clamp((support.y-elbow.y)/(radius*extent),-.995,.995);
        bend.lerp(vertical.multiplyScalar(h).addScaledVector(opening,Math.sqrt(1-h*h)),support.weight).normalize();
      }
    }
    elbow.addScaledVector(bend,radius);
    solverTip.copy(oldP).addScaledVector(axis,dist);
    // Save the wanted bend before the inter-joint matrix updates.
    curr.subVectors(elbow,oldP);
    align(firstBone,sourceFirst,curr);
    curr.subVectors(solverTip,elbow);
    align(midBone,sourceMid,curr);
    setModelRotation(tipBone,fromSource(tipBone,sourceTip));
  }
  // Calibrate three lower-cheek pads against the real character, not
  // the taller motion driver's mask. Bind-space pads follow the head bone.
  const cheekHead=bones.Head, chinRest=cheekHead.getWorldPosition(v());
  const cheekRay=new T.Raycaster(), cheekFront=v().set(0,0,1), cheekDown=v().set(0,-1,0);
  const restHeadInv=cheekHead.getWorldQuaternion(q()).invert();
  cheekFront.applyQuaternion(restHeadInv);cheekDown.applyQuaternion(restHeadInv);
  const cheeks=[-.026,0,.026].map(x=>{
    const base=chinRest.clone().add(v().set(x,.021+Math.abs(x)*.16,0));
    cheekRay.set(base.clone().add(v().set(0,0,.22)),v().set(0,0,-1));
    cheekRay.far=.30;
    const hit=cheekRay.intersectObjects(meshList,false)[0]?.point??base.add(v().set(0,0,.054));
    return cheekHead.worldToLocal(hit);
  });
  // Find the nose tip on the centered grafted head mesh at bind pose.
  const noseLocal=(()=>{
    const headMeshes=meshList.filter(mesh=>mesh.material?.name==='Kemoko | preferred head');
    let best=null;
    for(let h=.049;h<=.092;h+=.003){
      cheekRay.set(chinRest.clone().add(v().set(0,h,.22)),v().set(0,0,-1));
      const hit=cheekRay.intersectObjects(headMeshes,false)[0]?.point;
      if(hit&&(!best||hit.z>best.z))best=hit;
    }
    return cheekHead.worldToLocal(best??chinRest.clone().add(v().set(0,.069,.081)));
  })();
  const lickProfile=(()=>{
    const face=meshList.filter(mesh=>mesh.material?.name==='Kemoko | preferred head');
    // Sample the chin-to-philtrum centerline on the modeled face.
    return [.019,.029,.039,.049,.058].map(h=>{
      const base=chinRest.clone().add(v().set(0,h,0));
      cheekRay.set(base.clone().add(v().set(0,0,.22)),v().set(0,0,-1));
      const hit=cheekRay.intersectObjects(face,false)[0]?.point;
      return cheekHead.worldToLocal(hit??base.add(v().set(0,0,.056)));
    });
  })();
  const footTargets={Left:v(),Right:v()}, handTarget=v(), hipsDelta=v();
  function syncUpperPose(actorRoot,driverGroups){
    if(!actorRoot)throw new Error('Kemoko: missing motion-driver root');
    sourcePose(actorRoot,driverGroups);
    transform.copy(actorRoot.matrixWorld);
    if(root.parent){
      root.parent.updateWorldMatrix(true,false);
      transform.premultiply(rootParent.copy(root.parent.matrixWorld).invert());
    }
    transform.decompose(root.position,root.quaternion,root.scale);
    root.updateWorldMatrix(true,false);
    invRoot.copy(root.matrixWorld).invert();

    // Core rotation tracks the driver. Spine1, absent in Layla's segmentation,
    // blends the upper and lower back to avoid hinging the whole waist.
    hipsDelta.subVectors(frame.pelvis.p,sourceRest.pelvis.p);
    moveHip(hipsDelta);
    setModelRotation('Hips',fromSource('Hips','pelvis'));
    setModelRotation('Spine',fromSource('Spine','abdomen'));
    torsoMidQ.copy(sourceRest.abdomen.q).invert().premultiply(frame.abdomen.q);
    desiredQ.copy(sourceRest.chest.q).invert().premultiply(frame.chest.q);
    torsoMidQ.slerp(desiredQ,.55).multiply(rest.Spine1.q);
    setModelRotation('Spine1',torsoMidQ);
    for(const [name,key] of transfers.slice(2,5))setModelRotation(name,fromSource(name,key));
  }
  // Track a point on the visible back of each shoulder. Resolve the skin
  // triangle once in the rest pose, then skin only three vertices per pad.
  const rearRay=new T.Raycaster();
  rearRay.far=.27;
  const rearBody=meshList.filter(mesh=>mesh.material?.name==='Kemoko | original body');
  const rearPads=['Right','Left'].map(label=>{
    const arm=bones[label+'Arm'],sign=label==='Left'?1:-1;
    const base=rest[label+'Arm'].p.clone().add(v().set(-.008*sign,.011,0));
    rearRay.set(base.clone().add(v().set(0,0,-.18)),v().set(0,0,1));
    const hit=rearRay.intersectObjects(rearBody,false)[0];
    if(!hit?.face)return {arm,local:arm.worldToLocal(base.add(v().set(0,0,-.03)))};
    const mesh=hit.object,ids=[hit.face.a,hit.face.b,hit.face.c];
    const triangle=new T.Triangle(...ids.map(i=>mesh.getVertexPosition(i,v()).applyMatrix4(mesh.matrixWorld)));
    return {arm,mesh,ids,weights:triangle.getBarycoord(hit.point,v())};
  });
  function matchArms(){
    for(const [label,k] of sides){
      setModelRotation(label+'Shoulder',fromSource(label+'Shoulder','chest'));
      handTarget.copy(frame['hand'+k].p);
      solveChain(label+'Arm',label+'ForeArm',label+'Hand',
        'upper'+k,'elbow'+k,'hand'+k,handTarget,hands[label],true);
    }
  }
  function rearShoulders(actorRoot,driverGroups){
    syncUpperPose(actorRoot,driverGroups);
    matchArms();
    root.updateMatrixWorld(true);
    return rearPads.map(pad=>{
      const point=pad.mesh?pad.ids.reduce((sum,id,i)=>
        sum.addScaledVector(pad.mesh.getVertexPosition(id,v()),pad.weights.getComponent(i)),v())
        .applyMatrix4(pad.mesh.matrixWorld):pad.arm.localToWorld(pad.local.clone());
      // Avoid snapping beneath the shoulder if the bind sample lands on
      // its inside edge as the upper arm folds underneath the torso.
      const jointY=pad.arm.getWorldPosition(v()).y;
      point.y=Math.max(point.y,jointY+.045)+.004;
      return point;
    });
  }
  function faceContact(actorRoot,driverGroups,sweep,floor=null,stroke=null){
    syncUpperPose(actorRoot,driverGroups);
    if(floor?.mode==='front')bridgeFrontUpper(floor);
    const sample=T.MathUtils.clamp(sweep,-1,1)+1;
    const i=Math.min(1,Math.floor(sample));
    const headQ=cheekHead.getWorldQuaternion(q()), point=cheeks[i].clone().lerp(cheeks[i+1],sample-i);
    const line=T.MathUtils.clamp(stroke??0,0,1)*(lickProfile.length-1);
    const j=Math.min(lickProfile.length-2,Math.floor(line));
    const lickPoint=stroke==null?null:cheekHead.localToWorld(
      lickProfile[j].clone().lerp(lickProfile[j+1],line-j));
    const lickFocus=stroke==null?null:cheekHead.localToWorld(lickProfile[2].clone());
    // Keep the original muzzle focus and drive only the tongue along the
    // lower chin, never up to the mouth or philtrum.
    const tongueChin=floor?.mode==='front'&&stroke!=null
      ?cheekHead.localToWorld(lickProfile[0].clone().lerp(lickProfile[1],.65*T.MathUtils.clamp(stroke,0,1)))
      :null;
    return {point:cheekHead.localToWorld(point),lickPoint,lickFocus,tongueChin, outward:cheekFront.clone().applyQuaternion(headQ),
      down:cheekDown.clone().applyQuaternion(headQ),
      nose:cheekHead.localToWorld(noseLocal.clone()),hips:bones.Hips.getWorldPosition(v()),sternum:bones.Spine2.getWorldPosition(v())};
  }
  // Calibrate the actual paws/palms; the proxy's foot sole and wrist height
  // are not suitable for Kemoko when the ankles and forearms are on the floor.
  const rearLimbs=Object.fromEntries(sides.map(([label,k])=>{
    const sign=k==='P'?1:-1, hand=bones[label+'Hand'],foot=bones[label+'Foot'];
    const bindHand=rest[label+'Hand'].p, bindFoot=rest[label+'Foot'].p;
    const getBone=n=>bones[label+n].getWorldPosition(v());
    const finger=getBone('HandMiddle2').sub(bindHand).normalize();
    const side=getBone('HandIndex2').sub(getBone('HandPinky2'));
    const palmUp=v().crossVectors(finger,side).normalize();
    if(palmUp.x*sign<0)palmUp.negate();
    const bindBasis=new T.Matrix4().makeBasis(v().crossVectors(palmUp,finger),palmUp,finger);
    const handBasis=q().setFromRotationMatrix(bindBasis).invert();
    const points={hand:[],foot:[]};
    for(const mesh of rearBody){
      const geo=mesh.geometry, bones=mesh.skeleton.bones;
      const handIds=new Set(),footIds=new Set();
      bones.forEach((b,i)=>{
        const k=b.name.replace(/^mixamorig\W*/i,'');
        if(k.startsWith(label+'Hand'))handIds.add(i);
        if(k===label+'Foot'||k.startsWith(label+'Toe'))footIds.add(i);
      });
      const a=geo.attributes, p=v();
      for(let i=0;i<a.position.count;i++){
        let hw=0, fw=0;
        for(let j=0;j<4;j++){
          const id=a.skinIndex.getComponent(i,j),w=a.skinWeight.getComponent(i,j);
          if(handIds.has(id))hw+=w;
          if(footIds.has(id))fw+=w;
        }
        if(hw<.9&&fw<.8)continue;
        p.fromBufferAttribute(a.position,i).applyMatrix4(mesh.matrixWorld);
        if(hw>=.9)points.hand.push(p.clone().sub(bindHand));
        else if(p.z>bindFoot.z+.040)points.foot.push(p.clone().sub(bindFoot));
      }
    }
    return [label,{sign,hand,foot,handBasis,points}];
  }));
  function groundHeight(points, rotation, clearance){
    let y=Infinity;
    const p=v();
    for(const pt of points)y=Math.min(y,p.copy(pt).applyQuaternion(rotation).y);
    return Number.isFinite(y)?clearance-y:.026;
  }
  function settleRearFloor(floor){
    const weight=floor.weight,up=v().set(0,1,0);
    const heading=v().set(Math.sin(floor.yaw),0,Math.cos(floor.yaw)).transformDirection(invRoot);
    const across=v().crossVectors(up,heading).normalize();
    const ground=root.worldToLocal(v().set(root.position.x,floor.y,root.position.z)).y;
    const floorYaw=Math.atan2(heading.x,heading.z);
    for(const [label,k] of sides){
      const aim=rearLimbs[label],arm=label+'Arm',elbow=label+'ForeArm',hand=label+'Hand',foot=label+'Foot';
      const wrist=localPoint(aim.hand,v());
      // Apply the displacement in Kemoko's stage axes, not the camera axes.
      // The wrist is the target; the planted elbow and fixed-length links
      // are solved below as part of the same reach.
      wrist.addScaledVector(k==='P'?across:heading,.10*weight);
      const oldWrist=wrist.clone();
      const footFlat=q().setFromEuler(new T.Euler(2.46,floorYaw,0,'YXZ'));
      const ankle=localPoint(aim.foot,v());
      ankle.y=T.MathUtils.lerp(ankle.y,ground+Math.max(.013,groundHeight(aim.points.foot,footFlat,.005)),weight);
      solveChain(label+'UpLeg',label+'Leg',foot,'thigh'+k,'knee'+k,'foot'+k,ankle,legs[label]);
      setModelRotation(foot,fromSource(foot,'foot'+k)
        .slerp(footFlat.multiply(rest[foot].q),weight));

      const support={side:across.clone().multiplyScalar(aim.sign),y:ground+.027,weight};
      const palm=q();
      function flatPalm(){
        const direction=wrist.clone().sub(localPoint(bones[elbow],v()));
        direction.y=0;
        if(direction.lengthSq()<.00001)direction.copy(heading);
        direction.normalize();
        // Avoid crossed fingertips when the elbows are well outside the ribs.
        const swing=T.MathUtils.clamp(Math.atan2(direction.dot(across),direction.dot(heading)),-.60,.60);
        direction.copy(heading).multiplyScalar(Math.cos(swing)).addScaledVector(across,Math.sin(swing));
        palm.setFromRotationMatrix(new T.Matrix4().makeBasis(v().crossVectors(up,direction),up,direction)).multiply(aim.handBasis);
      }
      // Hold the translated horizontal wrist target; choose elbow on the outward
      // arc and take the forearm heading as the palm's heading.
      for(let pass=0;pass<2;pass++){
        flatPalm();
        wrist.y=T.MathUtils.lerp(oldWrist.y,ground+groundHeight(aim.points.hand,palm,.004),weight);
        solveChain(arm,elbow,hand,'upper'+k,'elbow'+k,'hand'+k,wrist,hands[label],true,support);
      }
      flatPalm();
      setModelRotation(hand,fromSource(hand,'hand'+k).slerp(palm.multiply(rest[hand].q),weight));
    }
  }
  // Ankle centers from the lowest settled frame in LAB 261. These are in
  // stage space so each replay plants at its own position and heading.
  const frontHeelAnchors={"Left":[0.14675,0.07162,0.02304],"Right":[-0.14674,0.07189,0.02922]};
  const bridgeChain=['Hips','Spine','Spine1','Spine2'];
  const bridgeLengths=bridgeChain.slice(1).map((name,i)=>rest[name].p.distanceTo(rest[bridgeChain[i]].p));
  const looseBack=(()=>{
    const center=rest.Spine2.p.clone().add(v().set(0,.022,0));
    rearRay.set(center.clone().add(v().set(0,0,-.18)),v().set(0,0,1));
    const back=rearRay.intersectObjects(rearBody,false)[0]?.point??center.add(v().set(0,0,-.107));
    return back.sub(rest.Spine2.p);
  })();
  function bridgeFrontUpper(floor){
    const w=floor.weight, stageQ=q().setFromAxisAngle(v().set(0,1,0),floor.yaw);
    const rootInv=root.getWorldQuaternion(q()).invert();
    const toLocal=p=>p.applyQuaternion(stageQ).add(floor.origin).applyMatrix4(invRoot);
    const alignFloor=q().setFromEuler(new T.Euler(-Math.PI/2,floor.yaw,0,'YXZ'));
    const chestFrame=rootInv.clone().multiply(alignFloor);
    const up=v().set(0,1,0).transformDirection(invRoot);
    const p=bridgeChain.map(k=>localPoint(bones[k],v()));
    // Hold the shoulder-blade support on the floor; the old lift curve now
    // moves the pelvis along the floor, not up and down.
    const dorsalOffset=looseBack.clone().applyQuaternion(alignFloor);
    const hip=p[0].clone().lerp(toLocal(v().set(0,.1733,-.139-(floor.glide??0))),w);
    const fixed=p[3].clone().lerp(toLocal(v().set(0,.005-dorsalOffset.y,-.306)),w);
    const L=bridgeLengths, span=fixed.distanceTo(hip);
    const virtual=T.MathUtils.clamp(Math.max(L[0]+L[1]-.004,span-L[2]+.00015),.07,L[0]+L[1]-.0001);
    function knee(a,b,u,vv){
      const d=b.clone().sub(a), length=d.length()||.0001;
      d.divideScalar(length);
      const r=T.MathUtils.clamp(length,Math.abs(u-vv)+.00001,u+vv-.00001);
      const along=(u*u-vv*vv+r*r)/(2*r);
      const high=up.clone().addScaledVector(d,-up.dot(d)).normalize();
      return a.clone().addScaledVector(d,along).addScaledVector(high,Math.sqrt(Math.max(0,u*u-along*along)));
    }
    const upper=knee(hip,fixed,virtual,L[2]);
    const lower=knee(hip,upper,L[0],L[1]);
    const next=[hip,lower,upper,fixed];
    moveHip(hipsDelta.clone().add(hip.clone().sub(p[0])));
    for(let i=0;i<3;i++){
      const parent=bones[bridgeChain[i]], child=bones[bridgeChain[i+1]];
      const axis=localPoint(child,v()).sub(localPoint(parent,v())).normalize();
      const wanted=next[i+1].clone().sub(next[i]).normalize();
      const current=rootInv.clone().multiply(parent.getWorldQuaternion(q()));
      setModelRotation(bridgeChain[i],q().setFromUnitVectors(axis,wanted).multiply(current));
    }
    setModelRotation('Spine2',fromSource('Spine2','chest').slerp(chestFrame.multiply(rest.Spine2.q),w));
    setModelRotation('Neck',fromSource('Neck','neck'));
    const tilt=v().set(1,0,0).applyQuaternion(stageQ).transformDirection(invRoot);
    const head=fromSource('Head','head').clone();
    setModelRotation('Head',q().setFromAxisAngle(tilt,.21*w).multiply(head));
  }
  function settleFrontFloor(floor){
    // Kemoko is on her back with her head opposite the stage heading.
    const towardHead=v().set(-Math.sin(floor.yaw),0,-Math.cos(floor.yaw)).transformDirection(invRoot);
    const side=v().crossVectors(v().set(0,1,0),towardHead).normalize();
    for(const [label,k] of sides){
      const hip=label+'UpLeg',knee=label+'Leg',ankle=label+'Foot';
      const hi=localPoint(bones[hip],v()), oldKnee=localPoint(bones[knee],v()), oldFoot=localPoint(bones[ankle],v());
      const footRotation=bones[ankle].getWorldQuaternion(q()).premultiply(root.getWorldQuaternion(q()).invert());
      const thigh=oldKnee.clone().sub(hi),upper=legs[label].upper;
      const along=thigh.dot(towardHead)+.10*floor.weight;
      const across=thigh.dot(side);
      const kneeY=Math.sqrt(Math.max(0,upper*upper-along*along-across*across));
      const target=hi.clone().addScaledVector(towardHead,along).addScaledVector(side,across);
      target.y+=kneeY;
      const planted=v().fromArray(frontHeelAnchors[label])
        .applyAxisAngle(v().set(0,1,0),floor.yaw).add(floor.origin).applyMatrix4(invRoot);
      // Ease into the lock on arrival. While settled the full hinge motion
      // goes into the knee, with the two bone lengths and heel fixed.
      const foot=oldFoot.lerp(planted,floor.weight);
      solveChain(hip,knee,ankle,'thigh'+k,'knee'+k,'foot'+k,foot,legs[label],false,{pole:target,turn:.01*2*Math.PI*floor.weight,inward:side.clone().multiplyScalar(k==='P'?1:-1)});
      if(label==='Right'){
        // Preserve knee/sole height and calf orientation while shifting the
        // right knee headward. Let the thigh rotate slightly outward and
        // refit the right heel so the raised knee never stretches the shin.
        const prior=localPoint(bones[knee],v());
        const kneeDelta=prior.clone().sub(hi);
        const forward=kneeDelta.dot(towardHead)+.02*floor.weight;
        const width=Math.sign(kneeDelta.dot(side)||1)*Math.sqrt(Math.max(0,upper*upper-forward*forward-kneeDelta.y**2));
        const pole=hi.clone().addScaledVector(towardHead,forward).addScaledVector(side,width);
        pole.y=prior.y;
        const contact=localPoint(bones[ankle],v()).add(pole.clone().sub(prior));
        solveChain(hip,knee,ankle,'thigh'+k,'knee'+k,'foot'+k,contact,legs[label],false,{pole});
      }
      setModelRotation(ankle,footRotation);
    }
  }
  function restHandsOnPaws(floor){
    if(!floor.paws?.every(Boolean))return;
    const up=v().set(0,1,0);
    const headward=v().set(-Math.sin(floor.yaw),0,-Math.cos(floor.yaw)).transformDirection(invRoot);
    const across=v().crossVectors(up,headward).normalize();
    for(let i=0;i<sides.length;i++){
      const [label,k]=sides[i],a=rearLimbs[label],w=floor.weight;
      const arm=label+'Arm',elbow=label+'ForeArm',hand=label+'Hand';
      const fingers=headward.clone().addScaledVector(across,i===0?.10:-.10).normalize();
      const palm=q().setFromRotationMatrix(new T.Matrix4().makeBasis(v().crossVectors(up,fingers),up,fingers))
        .multiply(a.handBasis);
      const top=floor.paws[i].clone().applyMatrix4(invRoot);
      // The paw target already moved .01; add .01 more for each hand.
      top.addScaledVector(headward,-.01);
      if(label==='Right')top.addScaledVector(headward,-.04);
      else top.addScaledVector(across,-.01).addScaledVector(up,-.03);
      const wrist=top.clone().addScaledVector(fingers,-.038);
      wrist.y+=groundHeight(a.points.hand,palm,.006);
      wrist.lerp(localPoint(a.hand,v()),1-w);
      const pole=localPoint(bones[arm],v()).addScaledVector(across,i===0?-.125:.125)
        .addScaledVector(up,.025).addScaledVector(headward,-.055);
      solveChain(arm,elbow,hand,'upper'+k,'elbow'+k,'hand'+k,wrist,hands[label],true,{pole});
      setModelRotation(hand,fromSource(hand,'hand'+k).slerp(palm.multiply(rest[hand].q),w));
    }
  }
  function cozyShoulders(floor){
    const w=floor.weight, height=root.worldToLocal(v().set(root.position.x,floor.y,root.position.z)).y;
    const heading=v().set(Math.sin(floor.yaw),0,Math.cos(floor.yaw)).transformDirection(invRoot);
    const across=v().crossVectors(v().set(0,1,0),heading).normalize();
    const rootInverse=root.getWorldQuaternion(q()).invert();
    const core=['Spine2','Neck','Head'].map(name=>[name,rootInverse.clone().multiply(bones[name].getWorldQuaternion(q()))]);
    const shoulder=()=>localPoint(bones.LeftArm,v()).add(localPoint(bones.RightArm,v())).multiplyScalar(.5);
    const elbowHeight=height+.027;
    const initial=shoulder().y;
    const wanted=T.MathUtils.lerp(initial,elbowHeight+Math.min(hands.Left.upper,hands.Right.upper)-.001,w);
    // Bend the back instead of translating the shoulder joints. Restore their
    // upper-body orientation so the look / rub beats still play as before.
    for(const key of ['Spine','Spine1','Spine','Spine1','Spine','Spine1']){
      if(Math.abs(wanted-shoulder().y)<.0006)break;
      const joint=bones[key], from=shoulder().sub(localPoint(joint,v()));
      const slope=v().crossVectors(across,from).y;
      if(Math.abs(slope)<.020)continue;
      const angle=T.MathUtils.clamp((wanted-shoulder().y)/slope,-.46*w,.46*w);
      const base=rootInverse.clone().multiply(joint.getWorldQuaternion(q()));
      setModelRotation(key,q().setFromAxisAngle(across,angle).multiply(base));
      for(const [name,rotation] of core)setModelRotation(name,rotation);
    }
    // Preserve the support solve from LAB 282; the host's new .22 tail
    // offset moves the body .02 headward without moving the dog.
    const mark=floor.origin.clone().add(v().set(Math.sin(floor.yaw),0,Math.cos(floor.yaw)).multiplyScalar(.352)).applyMatrix4(invRoot);
    const shift=heading.clone().multiplyScalar(mark.sub(shoulder()).dot(heading)*w);
    const home=hipsDelta.clone().add(shift);
    moveHip(home);
    const savedShoulder=shoulder();
    const up=v().set(0,1,0);
    const phase=floor.swayTime*5.25+.23*Math.sin(floor.swayTime*1.9);
    const swing=(.78*Math.sin(phase)+.22*Math.sin(phase*2-.5))*w*(1+.13*floor.perk);
    const posture=['Hips','Spine','Spine1','Spine2','Neck','Head']
      .map(name=>[name,rootInverse.clone().multiply(bones[name].getWorldQuaternion(q()))]);
    const hip=home.clone().addScaledVector(across,.027*swing);
    moveHip(hip);
    setModelRotation('Hips',q().setFromAxisAngle(up,.085*swing).multiply(posture[0][1]));
    for(const [name,rotation] of posture.slice(1))setModelRotation(name,rotation);
    // Counter-bend the lower back, leaving the shoulders supported and the
    // head free to lift. The leg solve below keeps the feet planted.
    for(let i=0;i<3;i++){
      const error=savedShoulder.clone().sub(shoulder()).dot(across);
      const lever=localPoint(bones.Spine1,v()).sub(localPoint(bones.Spine,v()));
      const gradient=v().crossVectors(up,lever).dot(across);
      if(Math.abs(error)<.0001||Math.abs(gradient)<.018)break;
      const current=rootInverse.clone().multiply(bones.Spine.getWorldQuaternion(q()));
      setModelRotation('Spine',q().setFromAxisAngle(up,T.MathUtils.clamp(error/gradient,-.28,.28)).multiply(current));
      for(const [name,rotation] of posture.slice(2))setModelRotation(name,rotation);
    }
    const drift=savedShoulder.sub(shoulder());drift.y=0;
    moveHip(hip.add(drift));
  }
  function cozyElbows(floor){
    const weight=floor.weight,up=v().set(0,1,0);
    const g=root.worldToLocal(v().set(root.position.x,floor.y,root.position.z)).y;
    const heading=v().set(Math.sin(floor.yaw),0,Math.cos(floor.yaw)).transformDirection(invRoot);
    const across=v().crossVectors(up,heading).normalize();
    for(const [label,k] of sides){
      const a=rearLimbs[label], arm=label+'Arm',elbow=label+'ForeArm',hand=label+'Hand';
      const pos=localPoint(bones[arm],v()), width=hands[label].upper;
      const down=T.MathUtils.clamp(pos.y-g-.027,.005,width);
      const toward=v().copy(across).multiplyScalar(a.sign).multiplyScalar(.62).addScaledVector(heading,-.78).normalize();
      const plant=pos.clone().addScaledVector(toward,Math.sqrt(Math.max(0,width*width-down*down)));
      plant.y-=down;
      const fingers=heading.clone().addScaledVector(across,a.sign*.12).normalize();
      const palm=q().setFromRotationMatrix(new T.Matrix4().makeBasis(v().crossVectors(up,fingers),up,fingers)).multiply(a.handBasis);
      const reach=hands[label].lower;
      const rise=T.MathUtils.clamp(g+groundHeight(a.points.hand,palm,.004)-plant.y,-reach*.85,reach*.85);
      const wrist=plant.clone().addScaledVector(fingers,Math.sqrt(reach*reach-rise*rise));
      wrist.y+=rise;
      const pad=floor.paws[label==='Left'?0:1];
      if(pad){
        const normal=pad.normal.clone().transformDirection(invRoot);
        const point=pad.point.clone().applyMatrix4(invRoot).addScaledVector(heading,floor.shift*weight);
        // The supported elbow is fixed. Find the wrist on its reach sphere
        // with the palm center touching the coat. Flip neither wrist nor elbow
        // as the fur rolls: use the tangent branch pointing toward the head.
        const span=.043, palmCenter=point.clone().addScaledVector(normal,.018);
        const toPaw=palmCenter.clone().sub(plant);
        const finger=toPaw.clone().addScaledVector(normal,-toPaw.dot(normal));
        const along=finger.length();
        if(along>.001){
          finger.divideScalar(along);
          const turn=T.MathUtils.clamp((toPaw.lengthSq()+span*span-reach*reach)/(2*span*along),-1,1);
          const cross=v().crossVectors(normal,finger).normalize();
          if(a.sign>0)cross.negate();
          finger.multiplyScalar(turn).addScaledVector(cross,Math.sqrt(Math.max(0,1-turn*turn))).normalize();
        }else finger.copy(heading).addScaledVector(normal,-heading.dot(normal)).normalize();
        const press=q().setFromRotationMatrix(new T.Matrix4().makeBasis(v().crossVectors(normal,finger),normal,finger)).multiply(a.handBasis);
        const target=palmCenter.addScaledVector(finger,-span);
        wrist.lerp(target,weight);
        palm.slerp(press,weight);
      }
      align(arm,'upper'+k,plant.clone().sub(pos),weight);
      align(elbow,'elbow'+k,wrist.sub(localPoint(bones[elbow],v())),weight);
      setModelRotation(hand,fromSource(hand,'hand'+k).slerp(palm.multiply(rest[hand].q),weight));
    }
  }
  function sync(actorRoot,driverGroups=groups,dt=1/60,rearFloor=null){
    syncUpperPose(actorRoot,driverGroups);
    if(rearFloor?.mode==='front')bridgeFrontUpper(rearFloor);
    if(rearFloor?.mode==='cozy')cozyShoulders(rearFloor);
    matchArms();
    for(const [label,k] of sides) {
      footTargets[label].copy(frame['foot'+k].p);
      footTargets[label].y+=rest[label+'Foot'].p.y-sourceRest['foot'+k].p.y;
      footTargets[label].z+=.45*(rest[label+'Foot'].p.z-sourceRest['foot'+k].p.z);
    }
    const sourceUp=checkUp.copy(pivot).applyQuaternion(frame.pelvis.q).y;
    if(sourceUp>.55&&frame.pelvis.p.y>.49){
      // Avoid dragging Kemoko's wider paws through each other during the
      // narrow Layla walk; not applied to floor poses or crossed-leg sitting.
      const L=footTargets.Left,R=footTargets.Right;
      const gap=.035+.019*Math.max(0,1-Math.abs(L.z-R.z)/.12);
      if(L.x-R.x<gap&&L.x-R.x>-.025){
        const n=(gap-(L.x-R.x))*.5;L.x+=n;R.x-=n;
      }
    }
    for(const [label,k] of sides){
      const edge=rearFloor?.mode==='bedEdge'?rearFloor:null;
      // Open the knee across the bed edge about the hip-to-ankle line,
      // keeping the foot target and both bone lengths unchanged.
      const support=edge?{turn:.10*2*Math.PI*edge.weight,
        inward:v().set(Math.cos(edge.yaw),0,-Math.sin(edge.yaw)).transformDirection(invRoot)
          .multiplyScalar(k==='P'?1:-1)}:null;
      solveChain(label+'UpLeg',label+'Leg',label+'Foot',
        'thigh'+k,'knee'+k,'foot'+k,footTargets[label],legs[label],false,support);
    }
    if(rearFloor?.mode==='front'){
      settleFrontFloor(rearFloor);restHandsOnPaws(rearFloor);
      // Visual dodge only: faceContact still samples the original head pose
      // so the dog's muzzle and neck keep the approved motion exactly.
      const dodge=(rearFloor.chinDodge??0)*rearFloor.weight;
      if(dodge>.0001){
        const tilt=v().set(Math.cos(rearFloor.yaw),0,-Math.sin(rearFloor.yaw)).transformDirection(invRoot);
        const head=bones.Head.getWorldQuaternion(q()).premultiply(root.getWorldQuaternion(q()).invert());
        setModelRotation('Head',q().setFromAxisAngle(tilt,.29*dodge).multiply(head));
      }
    }
    else if(rearFloor?.mode==='cozy')cozyElbows(rearFloor);
    else if(rearFloor&&rearFloor.mode!=='bedEdge')settleRearFloor(rearFloor);

    dt=T.MathUtils.clamp(Number(dt)||1/60,1/250,.05);
    seconds+=dt;
    let y=Math.atan2(2*(root.quaternion.w*root.quaternion.y+root.quaternion.x*root.quaternion.z),
      1-2*(root.quaternion.z**2+root.quaternion.y**2));
    if(first){lastRoot.copy(root.position);prevYaw=y;first=false;}
    linear.copy(root.position).sub(lastRoot);linear.y=0;
    const instant=T.MathUtils.clamp(linear.length()/dt,0,1.5);
    const turn=Math.atan2(Math.sin(y-prevYaw),Math.cos(y-prevYaw));
    velocity+=(instant-velocity)*Math.min(1,dt*9);
    rotVel+=(T.MathUtils.clamp(turn/dt,-4,4)-rotVel)*Math.min(1,dt*10);
    lastRoot.copy(root.position);prevYaw=y;
    for(let i=0;i<tails.length;i++){
      const {b,rest:q0,side,raise}=tails[i];
      // Motion on its own bones; the approved straight-back rest shape and
      // shoulders/legs are not part of the tail sway.
      const a=(.012+.027*Math.min(1,velocity))*Math.sin(seconds*(2.4+Math.min(1,velocity)*3.4)-i*.42)
        -.019*rotVel*(i+1)/tails.length;
      b.quaternion.copy(q0).multiply(swingQ.setFromAxisAngle(side,a));
      if(rearFloor?.mode==='cozy'){
        // The tip follows the base with a small lag instead of swinging as
        // one rigid piece. Use the floor's vertical axis in the bone frame.
        const time=rearFloor.swayTime;
        const phase=time*5.25+.23*Math.sin(time*1.9)-.53-i*.38;
        const amp=i===0?.24:.13;
        b.updateMatrix();
        const lateral=v().set(0,1,0).applyQuaternion(b.getWorldQuaternion(q()).invert());
        b.quaternion.multiply(swingQ.setFromAxisAngle(lateral,amp*Math.sin(phase)*rearFloor.weight));
      }
      // While an upright pelvis descends onto furniture, turn the hanging
      // tail back so that its animated chain doesn't point through the seat.
      if(i===0&&sourceUp>.38){
        const tuck=T.MathUtils.smoothstep(sourceRest.pelvis.p.y-frame.pelvis.p.y,.09,.28);
        b.quaternion.multiply(swingQ.setFromAxisAngle(raise,.82*tuck));
      }
      b.updateMatrix();
    }
    root.updateWorldMatrix(false,true);
    if(sourceUp>.62&&frame.pelvis.p.y>.46&&contact.length){
      let guideY=Infinity, minY=Infinity;
      for(const [,k] of sides)for(const pad of footPads){
        sourceSole.copy(pad).applyQuaternion(frame['foot'+k].q).add(frame['foot'+k].p);
        guideY=Math.min(guideY,sourceSole.y);
      }
      // The driver supplies furniture/water/jump heights. Ground only a
      // near-floor locomotion pose; never pin an airborne or lying action.
      if(guideY>-.10&&guideY<.034){
        for(const s of contact){
          s.mesh.getVertexPosition(s.i,modelPos).applyMatrix4(s.mesh.matrixWorld).applyMatrix4(invRoot);
          minY=Math.min(minY,modelPos.y);
        }
        if(Number.isFinite(minY)){
          const targetY=Math.max(0,guideY);
          floorDelta.copy(hipsDelta); floorDelta.y+=T.MathUtils.clamp(targetY-minY,-.011,.047);
          moveHip(floorDelta);
          root.updateWorldMatrix(false,true);
        }
      }
    }
    return root;
  }
  return {root,assetRoot,bones,sync,faceContact,rearShoulders};
}
