// The original animation supplies the four targets. Fit Kemoko's rigid link
// lengths to those targets; never scale her arms or legs to the dog.
export const dogDuets=[
  ['kemodog-front','ケモ子がじゃれつく：正面',15.8,'ケモ子が正面から近寄り、レイラとじゃれ合います。'],
  ['kemodog-rear','ケモ子がじゃれつく：背後',15.8,'ケモ子が背後から近寄り、レイラの肩へそっと肘を預けます。'],
  ['kemodog-winner','ケモ子がじゃれつく：レイラの勝ち',18.3,'遊びに誘ったケモ子が転がり、レイラが受け止めます。'],
  ['kemodog-cozyRoll','ケモ子がじゃれつく：ヘソ天ゴロゴロ',18.05,'ケモ子が仰向けに転がって、レイラと並んで遊びます。']
];
export function createKemokoDogPlay(T,rig){
  const {root,bones}=rig,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),Q=()=>new T.Quaternion();
  const up=V(0,1,0),turn=Q().setFromAxisAngle(V(1,0,0),Math.PI/2);
  root.updateMatrixWorld(true);
  const rest={};
  for(const k of ['Hips','Spine','Spine1','Spine2','Neck','Head',...['Left','Right'].flatMap(s=>['Arm','ForeArm','Hand','UpLeg','Leg','Foot'].map(k=>s+k))]){
    rest[k]={p:root.worldToLocal(bones[k].getWorldPosition(V())),q:bones[k].getWorldQuaternion(Q()).premultiply(root.getWorldQuaternion(Q()).invert())};
  }
  const links=[['Right','Arm','ForeArm','Hand'],['Left','Arm','ForeArm','Hand'],['Right','UpLeg','Leg','Foot'],['Left','UpLeg','Leg','Foot']].map(([s,a,b,c],i)=>{
    const keys=[a,b,c].map(k=>s+k);
    return {keys,i,side:i%2?1:-1,arm:i<2,
      axes:keys.slice(0,2).map((k,j)=>rest[keys[j+1]].p.clone().sub(rest[k].p).applyQuaternion(rest[k].q.clone().invert()).normalize()),
      upper:rest[keys[0]].p.distanceTo(rest[keys[1]].p),lower:rest[keys[1]].p.distanceTo(rest[keys[2]].p)};
  });
  const pads=[[0,-.074,.072],[.030,-.074,.070],[-.019,-.074,.060],[.017,-.074,.054]];
  const bodyQ=Q(),world=Q(),parentInv=Q();
  const pos=V(),out=V(),heading=V(),lateral=V();
  const fit=V(),current=V(),delta=V();
  const frame=links.map(()=>({target:V(),start:V(),reference:V(),end:V()}));
  function setWorldRotation(k,q){
    const b=bones[k];b.quaternion.copy(b.parent.getWorldQuaternion(parentInv).invert()).multiply(q);
    b.updateMatrix();
  }
  function setHip(p){const b=bones.Hips;b.position.copy(b.parent.worldToLocal(p.clone()));b.updateMatrix();}
  function aim(k,axis,direction,pose,weight){
    world.copy(pose).multiply(rest[k].q);
    const base=axis.clone().applyQuaternion(world);
    world.premultiply(Q().setFromUnitVectors(base,direction.clone().normalize()));
    setWorldRotation(k,bones[k].getWorldQuaternion(Q()).slerp(world,weight));
  }
  function apply(source,kind,t,partner){
    const dog=source.studioBones;
    if(!dog?.body||!dog.paw3)return null;
    const belly=source.tumble?.bellyUp?.roll??0;
    const warm=T.MathUtils.smoothstep(t,.08,.60);
    const weight=(kind==='winner'||kind==='cozyRoll')?warm*T.MathUtils.smoothstep(belly,.04,.56):warm*(1-T.MathUtils.smoothstep(t,13.2,15.15));
    if(weight<.001)return null;
    source.object.updateWorldMatrix(true,true);
    dog.body.getWorldQuaternion(bodyQ);
    heading.set(0,0,1).applyQuaternion(bodyQ);heading.y=0;heading.normalize();
    lateral.crossVectors(up,heading).normalize();
    bodyQ.multiply(turn);
    // Start with the pose driven by the source torso, then find a pelvis
    // placement that puts each elbow/knee inside its true reach.
    const oldHip=bones.Hips.getWorldPosition(V());
    const oldRot=bones.Hips.getWorldQuaternion(Q());
    fit.set(0,0,0);
    for(let i=0;i<4;i++){
      const f=frame[i],l=links[i];
      const pad=pads[i];
      f.target.copy(dog['paw'+i].localToWorld(V(...pad)));
      f.target.y=Math.max(.033,f.target.y);
      f.reference.copy(rest[l.keys[0]].p).sub(rest.Hips.p).applyQuaternion(bodyQ);
      fit.add(current.copy(f.target).sub(f.reference));
    }
    fit.multiplyScalar(.25);
    fit.y+=.085*(1-2*belly);
    fit.y=Math.max(belly>.45?.105:.185,fit.y);
    const fitted=bodyQ.clone(),correction=V(),spin=V(),lever=V();
    const minHip=belly>.45?.096:.155;
    // Minimize signed reach error, not just overextension. The dog and the
    // humanoid have different shoulder-to-hip spans, especially face-up.
    for(let j=0;j<28;j++){
      correction.set(0,0,0);spin.set(0,0,0);
      for(let i=0;i<4;i++){
        const f=frame[i],l=links[i];
        lever.copy(rest[l.keys[0]].p).sub(rest.Hips.p).applyQuaternion(fitted);
        delta.copy(f.target).sub(fit).sub(lever);
        const r=Math.max(.001,delta.length()), miss=r-l.upper;
        delta.multiplyScalar(miss/r);
        correction.addScaledVector(delta,l.arm?.80:1);
        spin.add(current.crossVectors(lever,delta));
      }
      fit.addScaledVector(correction,.23);fit.y=Math.max(minHip,fit.y);
      const mag=spin.length();
      if(mag>1e-7)fitted.premultiply(Q().setFromAxisAngle(spin.multiplyScalar(1/mag),Math.min(.052,5.8*mag)));
      fitted.slerp(bodyQ,.041);
    }
    bodyQ.copy(fitted);
    // Blend the hips into the floor move; the spine keeps its original links.
    setHip(pos.copy(oldHip).lerp(fit,weight));
    setWorldRotation('Hips',oldRot.slerp(bodyQ.clone().multiply(rest.Hips.q),weight));
    for(const k of ['Spine','Spine1','Spine2','Neck','Head']){
      const b=bones[k],want=bodyQ.clone().multiply(rest[k].q);
      const pitch=k==='Head'?-.59:k==='Neck'?-.28:0;
      if(pitch)want.premultiply(Q().setFromAxisAngle(lateral,pitch*(1-belly)));
      setWorldRotation(k,b.getWorldQuaternion(Q()).slerp(want,weight));
    }
    const errors=[];
    for(let i=0;i<4;i++){
      const f=frame[i],l=links[i],[a,b,c]=l.keys;
      const oldB=bones[b].getWorldPosition(V());
      f.start.copy(bones[a].getWorldPosition(V()));
      const target=oldB.lerp(f.target,weight);
      delta.copy(target).sub(f.start);
      if(delta.lengthSq()<1e-9)delta.copy(up).negate();
      aim(a,l.axes[0],delta,bodyQ,weight);
      const joint=bones[b].getWorldPosition(V());
      // Contact at the heel of the palm/boot. Where the original elbow
      // is up on Layla, reach outwards first so a hand doesn't cut inward.
      const floor=l.arm?.036:.063;
      let difference=Math.max(-l.lower*.995,Math.min(l.lower*.85,floor-joint.y));
      const span=Math.sqrt(Math.max(0,l.lower*l.lower-difference*difference));
      out.copy(heading).multiplyScalar(l.arm?1:-1);
      out.addScaledVector(lateral,l.side*(l.arm?(kind==='rear'?1.15:.66):.48)).normalize();
      if(belly>.65&&joint.y-l.lower>floor)out.multiplyScalar(.6).addScaledVector(lateral,l.side*.8).normalize();
      f.end.copy(joint).addScaledVector(out,span);f.end.y+=difference;
      if(partner&&l.arm&&(kind==='rear'||kind==='winner')&&joint.y>floor+.055){
        // Where a dog forepaw rides on Layla, use the outside of her upper
        // arm as the nearby palm support. Otherwise keep the floor target.
        let best=null,bestError=.038;
        const supports=[];
        for(const side of ['P','N']){
          const shoulder=partner['upper'+side].getWorldPosition(V());
          const arm=partner['elbow'+side].getWorldPosition(V());
          for(const u of [0,.27,.55,.82])supports.push([shoulder.clone().lerp(arm,u),.039]);
        }
        if(kind==='winner'){
          // In the belly-up version the original paws reach around the
          // shoulder line. The extra hands can settle farther along her
          // upper back as her weight shifts rather than hovering above it.
          const neck=partner.neck.getWorldPosition(V());
          const chest=partner.chest.getWorldPosition(V());
          const head=partner.head.getWorldPosition(V());
          for(const [point,r] of [[neck,.065],[chest,.082],[head,.085],[neck.clone().lerp(head,.5),.075]])supports.push([point,r]);
          bestError=.060;
        }
        for(const [point,radius] of supports){
          const normal=joint.clone().sub(point);
          normal.y=Math.abs(normal.y)*.60+.036;normal.normalize();
          const contact=point.addScaledVector(normal,radius+.009);
          const error=Math.abs(contact.distanceTo(joint)-l.lower);
          if(error<bestError&&contact.y>=floor&&contact.distanceTo(f.end)<(kind==='winner'?.30:.19)){best=contact;bestError=error;}
        }
        if(best){
          f.end.lerp(best,.84);
          out.copy(f.end).sub(joint).setY(0);
          if(out.lengthSq()<.001)out.copy(heading);
          out.normalize();
        }
      }
      aim(b,l.axes[1],delta.copy(f.end).sub(joint),bodyQ,weight);
      // Keep the pads flat on the same support plane, rather than twisting
      // the wrist at the elbow or letting the extra segments hang straight.
      const q=Q().setFromAxisAngle(up,Math.atan2(out.x,out.z));
      if(l.arm)q.multiply(Q().setFromAxisAngle(V(1,0,0),-1.13));
      setWorldRotation(c,bones[c].getWorldQuaternion(Q()).slerp(q.multiply(rest[c].q),weight));
      errors.push(joint.distanceTo(f.target));
    }
    root.updateMatrixWorld(true);
    return {errors,weight};
  }
  return {apply,focus(out){
    bones.Hips.getWorldPosition(out);
    return out.lerp(bones.Spine2.getWorldPosition(current),.6);
  }};
}
