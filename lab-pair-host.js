import {createPairControl} from './lab-pair-control.js?v=230';
export const pairDriver = new URLSearchParams(location.search).has('kemoko-driver') && parent !== window;
export const pairActor = pairDriver ? 'kemoko' : 'layla';
export function actorAnnouncement(value,id){
  const text=String(value??'');
  if(id!=='kemoko'||text==='行き先　レイラのそば'||text.startsWith('ケモ子はレイラのそばで')||text.startsWith('ケモ子がレイラを追って'))return text;
  return text.replaceAll('レイラ','ケモ子');
}
export function actorStorage(storage, separate) {
  if(!separate)return storage;
  const prefix='lab230.kemoko:';
  return {
    getItem(k){return storage.getItem(prefix+k);},
    setItem(k,v){storage.setItem(prefix+k,v);},
    removeItem(k){storage.removeItem(prefix+k);},
    key(i){return Object.keys(storage).filter(k=>k.startsWith(prefix))[i]?.slice(prefix.length)??null;},
    get length(){return Object.keys(storage).filter(k=>k.startsWith(prefix)).length;}
  };
}
export function simulationRenderer() {
  const domElement=document.createElement('canvas');
  let callback;
  return {domElement, shadowMap:{},capabilities:{getMaxAnisotropy:()=>1},
    setPixelRatio(){},setSize(w,h){domElement.width=w;domElement.height=h;},
    setAnimationLoop(fn){callback=fn;},render(){},
    step(t){callback?.(t);}
  };
}
const acts={
 autoWait:'autonomy',standWait:'wait',offerHandButton:'offer-hand',danceLoop:'dance',
 capoeiraPlay:'capoeira',capoeiraRushPlay:'capoeira-rush',charm220Play:'gesture',charm220All:'gestures',
 charm220Stop:'wait',lab221Visit:'facility',terrace191Try:'terrace',bath211Try:'bath',bath211Wash:'bath-wash',
 pool222Try:'pool',partner226Try:'dog-play',dogPlay:'dog-play',dogPlayThree:'dog-play',
 dogPlayWatch:'dog-play',dogPlayHold:'dog-play',dogChaseTest:'dog-play',dogBond:'dog-pet',
 dogRestMatPreview:'dogrestmat',dogSofa:'dog-sofa',dogBed:'dog-bed',dogCozyBedTest:'bed-play',dogMeal:'dog-meal',bath212Try:'dog-play',dogSit135Try:'dog-sit',
 dogSit135Release:'dog-sit',sofaPreview:'sofa',bedPreview:'bed',radioPreview:'radio',
 easelPreview:'easel',terrariumPreview:'terrarium',approachPreview:'user',mirrorPreview:'mirror',
 dogView:'dog-view',threeFetchFallback:'dog-play',
};
const nonAction=/^(bath211Together|pool222Together|pool222Night|dogRetry|dogView|lab122Invite(?:Yes|No)|charm220Stop)$/;
const stationResources={dogrestmat:'quilt',sofa:'sofa',bed:'bed','bed-play':'bed',gardenpool222:'garden-pool',pool:'garden-pool',bath:'bath',terrace:'terrace', 'bath-wash':'bath','dog-sofa':'sofa','dog-bed':'bed'};
export function targetKey(t) {
  if(!t)return '';
  const raw=String(t.kind??t.name??'target').toLowerCase();
  if(raw==='facility221') return 'facility:'+t.facility;
  if(raw==='home121') return 'home:'+t.work;
  return raw;
}
export function commandKey(btn,doc) {
  if(!btn?.id||btn.disabled)return '';
  const id=btn.id;
  const belongs=btn.closest('#lab223Action,#lab223Dog,#lab223Out');
  if(nonAction.test(id)&&id!=='charm220Stop')return '';
  if(!belongs&&!acts[id])return '';
  const k=acts[id]??((/^(?:dog|hip|partner|bath212|bell210|lab144|threeFetch)/i).test(id)?'dog-play':id.toLowerCase());
  if(k==='facility')return 'facility:'+doc.getElementById('lab221Pick')?.value;
  if((id==='dogPlayHold'&&/^(?:bed|winnerBed|cozyBed)/.test(doc.getElementById('dogHoldDirection')?.value??''))||
    (id==='partner226Try'&&doc.getElementById('partner226Venue')?.value==='bed'))return 'bed-play';
  const hold=doc.getElementById('dogHoldDirection')?.value??'';
  const venue=doc.getElementById('partner226Venue')?.value;
  if(id==='dogPlayHold'&&hold==='sofaEdge')return 'sofa-edge';
  if((id==='dogPlayHold'&&hold.startsWith('sofa'))||(id==='partner226Try'&&venue==='sofa'))return 'sofa-full';
  if((id==='dogPlayHold'&&hold==='quiltCycle')||(id==='partner226Try'&&venue==='quilt'))return 'dogrestmat';
  if((id==='partner226Try'&&venue==='bath')||(id==='dogPlayHold'&&hold==='bathCycle'))return hold==='bathCycle'&&id==='dogPlayHold'?'bath-rim':'bath';
  if(id==='bath212Try')return 'wash-play';
  if(id==='partner226Try'&&venue==='beach')return 'garden-visit';
  if(k==='gesture')return 'gesture:'+doc.getElementById('charm220Pick')?.value;
  return k;
}
export function actionResources(key){
  const result=[];
  if(/^dog-|^pool$|^bath-wash$/.test(key)&&key!=='dog-view')result.push('dog');
  if(stationResources[key])result.push(stationResources[key]);
  return result;
}
// Plan-view quadrants for the main LAB, plus the whole outdoor route.
export function labArea(point,previous=null){
  if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.z))return null;
  const {x,z}=point;
  if(x>=(previous==='poolyard'?5.82:previous?6.16:6))return 'poolyard';
  const north=Math.abs(z)<.24&&previous&&previous!=='poolyard'?previous.startsWith('north'):z<0;
  const west=Math.abs(x)<.24&&previous&&previous!=='poolyard'?previous.endsWith('west'):x<0;
  return (north?'north':'south')+'-'+(west?'west':'east');
}
export function facilityClaim(action,id){
  if(['bed','bed-play','dog-bed'].includes(action))return {key:'bed:'+id,slots:['bed:'+id],dock:'bedDock'};
  const slot='sofa:'+id;
  if(action==='sofa-full'||action==='sofaball')return {key:'sofa-full',slots:['sofa:layla','sofa:kemoko'],dock:'sofaDock'};
  if(action==='book')return {key:'book',slots:['sofa:kemoko','sofa-book'],dock:'bookDock'};
  if(['sofa','dog-sofa','sofa-edge'].includes(action))return {key:slot,slots:[slot],dock:'sofaDock'};
  if(action==='dogrestmat')return {key:'quilt:'+id,slots:['quilt:'+id],dock:'quiltDock'};
  if(['terrace','terrace191'].includes(action))return {key:'terrace:'+id,slots:['terrace:'+id],dock:'terraceDock'};
  const exterior=['terrace:layla','terrace:kemoko'];
  // The bath and its wash station have separate approaches and action zones.
  // The garden promenade crosses both approaches, so for now it's exclusive.
  if(action==='bath-wash')return {key:'bath-wash',slots:['outside-wash'],dock:'washDock'};
  const water=['outside-bath-north','outside-bath-south'];
  if(action==='wash-play')return {key:'wash-play',slots:['outside-wash',...water],dock:'washDock'};
  if(action==='bath-rim')return {key:action,slots:['outside-wash',...water],dock:'wetDock'};
  if(action==='bath-north')return {key:action,slots:[water[0]],dock:'wetDock'};
  if(action==='bath-south')return {key:action,slots:[water[1],'outside-wash'],dock:'washDock'};
  if(action==='garden-company')return {key:'garden-company',slots:['outdoor-dry-companion']};
  if(['pool','gardenpool222','garden-visit'].includes(action))
    return {key:'garden:'+id,slots:['garden:'+id]};
  return null;
}
// Fit padded body landmarks in camera space. Each depth is accounted for:
// the closer figure needs more screen margin when looking diagonally.
export function createTwoActorFraming(camera,orbit){
  const v=()=>camera.position.clone().set(0,0,0);
  const low=v(), high=v(), aim=v(), from=v(), right=v(), up=v(), local=v(), shift=v(), base=v();
  const samples=[];
  const markA=v(),markB=v(),trial=v(),lead=v(),velocity=v(),mid=v(),lastMid=v(),faceAim=v();
  const joints=[['head',.245],['neck',.145],['chest',.28],['pelvis',.29],
    ...['N','P'].flatMap(side=>[['elbow'+side,.13],['hand'+side,.17],['knee'+side,.14],['foot'+side,.19],['toe'+side,.10]])];
  const sample=()=>({p:v(),pad:0});
  for(let i=0;i<2*(joints.length+3);i++)samples.push(sample());
  let distance=null, initialized=false, trackingDistance=null, zoomBias=0;
  const yawOffsets=[0,-.31,.31,-.62,.62,-.95,.95,-1.28,1.28,-Math.PI/2,Math.PI/2];
  const turn=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
  let userYaw=0,yaw=0,pitch=0,shot=null,pending='',age=0,clock=0,manual=0,version=null,sequence=0,obscured=0,probe=0;
  function reset(){initialized=false;trackingDistance=null;distance=null;zoomBias=0;shot=null;pending='';age=clock=manual=sequence=obscured=probe=0;version=null;velocity.set(0,0,0);}
  function classify(a,b,span,staged){
    if(staged)return 'stage';
    if(span>4.4||(shot?.kind==='establish'&&span>3.5))return 'establish';
    const aa=a.cameraBeat?.(),bb=b.cameraBeat?.();
    if(aa==='play'||bb==='play')return 'play';
    if(aa==='dance'||bb==='dance')return 'stage';
    if(aa==='moving'||bb==='moving')return 'moving';
    if(aa==='rest'||bb==='rest')return 'rest';
    if(aa==='work'||bb==='work')return 'work';
    return 'together';
  }
  // [height angle, breathing room, hold, preferred three-quarter angle].
  const shotPlans={
    establish:[[.23,1.08,10,.72],[.19,1.12,11,-.86]],
    moving:[[.15,1.07,8,.94],[.21,1.12,9,-1.13]],
    play:[[.23,1.04,8,.83],[.16,1.08,8,-1.02]],
    stage:[[.14,1.10,11,.48],[.19,1.07,11,-.54]],
    rest:[[.13,1.0,10,.78],[.19,1.04,11,-.95]],
    work:[[.23,1.03,9,.68],[.17,1.07,10,-.85]],
    together:[[.17,1.05,10,.61],[.12,1.01,10,-.76]]
  };
  function orient(y,p){
    const sy=Math.sin(y),cy=Math.cos(y),sp=Math.sin(p),cp=Math.cos(p);
    from.set(sy*cp,sp,cy*cp);
    right.set(cy,0,-sy);up.crossVectors(from,right);
  }
  function need(used,th,tv,at=aim){
    let result=2.9;
    for(let i=0;i<used;i++){
      const {p,pad}=samples[i];local.subVectors(p,at);
      result=Math.max(result,local.dot(from)+pad+
        Math.max((Math.abs(local.dot(right))+pad)/th,(Math.abs(local.dot(up))+pad)/tv));
    }
    return result;
  }
  function fit(a,b,visibleB,dt,staged=false,full=false,input=null){
    low.set(Infinity,Infinity,Infinity);high.set(-Infinity,-Infinity,-Infinity);
    let used=0;
    const other=visibleB?.position??b.root.position;
    const dx=other.x-a.root.position.x,dz=other.z-a.root.position.z;
    const separation=Math.hypot(dx,dz);
    mid.addVectors(a.root.position,other).multiplyScalar(.5);
    if(initialized&&dt>0&&!staged){
      lead.subVectors(mid,lastMid).setY(0).multiplyScalar(1/dt).clampLength(0,2.3);
      velocity.lerp(lead,1-Math.exp(-dt*2.8));
    }else velocity.set(0,0,0);
    lastMid.copy(mid);
    const intervened=input?.blocked||(version!==null&&version!==input?.version);
    const firstManual=intervened&&manual<=0;
    if(intervened)manual=6.5;
    else manual=Math.max(0,manual-dt);
    version=input?.version??null;
    const directing=full&&manual<=0;
    clock+=dt;
    const kind=classify(a,b,separation,staged);
    if(pending!==kind){pending=kind;age=0;}else age+=dt;
    let change=directing&&(!shot||shot.kind!==kind&&age>(staged?.05:.62)&&clock-shot.since>.95||
      clock-shot.since>=shotPlans[shot.kind][shot.take][2]);
    if(!directing)shot=null;
    for(const actor of [a,b]){
      const displaced=actor===b&&visibleB;
      if(displaced)shift.subVectors(visibleB.position,actor.root.position);
      else shift.set(0,0,0);
      for(const [joint,pad] of joints){
        const bone=actor.groups[joint];if(!bone)continue;
        const p=samples[used++];p.pad=pad;
        bone.getWorldPosition(p.p).add(shift);
      }
      const p=samples[used++];p.pad=.24;actor.root.getWorldPosition(p.p).add(shift);
      const mark=actor===a?markA:markB;
      if(actor.groups.head)actor.groups.head.getWorldPosition(mark).add(shift);else mark.copy(p.p).y+=1;
      const dog=actor.dog?.object;
      if(directing&&kind==='play'&&separation<3.8&&actor.cameraBeat?.()==='play'&&actor.dog?.ready&&dog?.position.distanceToSquared(actor.root.position)<2.1**2){
        const d=samples[used++];dog.getWorldPosition(d.p);d.p.y+=.27;d.pad=.43;
        if(actor.dog.head){const h=samples[used++];actor.dog.head.getWorldPosition(h.p);h.pad=.19;}
      }
    }
    for(let i=0;i<used;i++){
      const {p,pad}=samples[i];
      low.min(local.copy(p).addScalar(-pad));high.max(local.copy(p).addScalar(pad));
    }
    base.addVectors(low,high).multiplyScalar(.5);
    // Compose with a little room toward travel, not toward the latest step.
    if(directing){
      faceAim.addVectors(markA,markB).multiplyScalar(.5);
      if(kind==='moving')base.addScaledVector(velocity,.31);
      else if(kind==='rest'||kind==='together'||kind==='work')base.lerp(faceAim,.105);
    }
    if(!initialized||aim.distanceToSquared(base)>25)aim.copy(base);
    else aim.lerp(base,1-Math.exp(-dt*(directing?4.9:6.2)));
    from.subVectors(camera.position,orbit.target);
    const rawDistance=from.length();
    // Keep a user's orbit angle and zoom-out gesture. Auto-fit is the lower
    // bound, so a zoom-in or resize never cuts the second person off.
    if(trackingDistance!==null&&!staged&&!camera.position.equals(orbit.target))
      zoomBias=Math.max(0,Math.min(11,zoomBias+rawDistance-trackingDistance));
    if(Math.hypot(from.x,from.z)<.02)from.set(3,2,4);
    const observedYaw=Math.atan2(from.x,from.z);
    if(!initialized||firstManual)userYaw=observedYaw;
    else if(!staged)userYaw=turn(userYaw+turn(observedYaw,yaw),0);
    const aspect=Math.max(.12,camera.aspect||1);
    const tv=(full?.66:.83)*Math.tan(camera.fov*Math.PI/360)/Math.max(.01,camera.zoom??1);
    const th=.82*Math.tan(camera.fov*Math.PI/360)*aspect/Math.max(.01,camera.zoom??1);
    const safeAt=typeof a.cameraPairSight==='function'?a.cameraPairSight:null;
    // Check a moving scene's existing sightline only a few times a second.
    // A momentary obstruction does not trigger a new take.
    if(directing&&shot&&clock>=probe){
      probe=clock+.27;
      const blocked=safeAt?.(camera.position,markA,markB)??0;
      obscured=blocked?obscured+1:0;
      if(obscured>=3&&clock-shot.since>2.2){change=true;obscured=0;}
    }
    const profile=directing?(change?shotPlans[kind][sequence%2]:shotPlans[shot.kind][shot.take]):null;
    const sidePitch=profile?.[0]??((staged?.13:.17)+Math.min(.16,separation*.012));
    if(change){
      const moving=kind==='moving'&&velocity.lengthSq()>.032;
      const leadYaw=moving?Math.atan2(velocity.x,velocity.z):a.root.rotation.y??userYaw;
      const otherYaw=b.root.rotation.y??leadYaw;
      const profileYaw=moving||staged?leadYaw:leadYaw+turn(otherYaw,leadYaw)*.42;
      const sceneYaw=kind==='establish'?yaw:profileYaw+profile[3];
      let best=Infinity,angle=sceneYaw,elevation=sidePitch;
      // Re-use the same screen direction through ordinary changes of pose.
      // Consider a higher step only when furniture obscures every low shot.
      for(const raised of [0,.16,.32]){
        let clear=false;
        for(const bias of yawOffsets){
          const azimuth=sceneYaw+bias,tilt=sidePitch+raised;
          orient(azimuth,tilt);
          const radius=need(used,th,tv,base)*profile[1];
          trial.copy(base).addScaledVector(from,radius);
          const blind=safeAt?safeAt(trial,markA,markB):0;
          if(!blind)clear=true;
          const across=Math.abs(dx*right.x+dz*right.z);
          const back=Math.max(0,-Math.cos(turn(azimuth,leadYaw))-.16)+Math.max(0,-Math.cos(turn(azimuth,otherYaw))-.16);
          const score=blind*7+Math.max(0,Math.min(1,separation*.73)-across)*12+
            back*(kind==='establish'?0:.70)+Math.abs(bias)*.53+Math.abs(turn(azimuth,yaw))*.34+.047*radius+raised*11;
          if(score<best){best=score;angle=azimuth;elevation=tilt;}
        }
        if(clear)break;
      }
      shot={kind,take:sequence++%2,since:clock,yaw:angle,pitch:elevation};
    }
    // Keep the framing from eye-level-ish first. Steer around the pair when one
    // would hide behind the other; dolly out before resorting to a steep shot.
    const spacing=Math.min(1,separation*.62);
    const longShot=24+8/Math.max(.42,Math.min(1,aspect));
    const anchor=shot?shot.yaw+Math.sin((clock-shot.since)*.36)*.058:userYaw;
    const framingPitch=shot?shot.pitch+Math.sin((clock-shot.since)*.40)*.014:sidePitch;
    let bestYaw=anchor,bestPitch=framingPitch,bestScore=Infinity,bestRadius=Infinity;
    function search(p){
      for(const offset of yawOffsets){
        const y=anchor+offset;
        orient(y,p);
        const radius=need(used,th,tv);
        const across=Math.abs(dx*right.x+dz*right.z);
        const overlap=Math.max(0,spacing-across);
        // Cost for changing sides keeps the shot steady when two choices tie.
        const score=10*overlap+.52*Math.abs(offset)+
          (initialized?.42*Math.abs(turn(y,yaw)):0)+.027*radius+
          .20*Math.max(0,radius-longShot);
        if(score<bestScore){bestYaw=y;bestPitch=p;bestScore=score;bestRadius=radius;}
      }
    }
    search(framingPitch);
    // Last resort for extreme separations/aspects: a higher angle must
    // materially beat the best side shot, not simply shave off a few cm.
    if(!staged&&bestRadius>longShot){
      const low={yaw:bestYaw,pitch:bestPitch,score:bestScore,radius:bestRadius};
      bestScore=Infinity;search(.47);
      if(bestRadius>longShot&&bestRadius>low.radius*.83)search(.69);
      if(bestRadius>low.radius*.83||bestScore+1.2>low.score){
        bestYaw=low.yaw;bestPitch=low.pitch;bestRadius=low.radius;
      }
    }
    const blend=initialized?1-Math.exp(-dt*(directing?2.35:4.5)):1;
    if(!initialized&&directing){yaw=observedYaw;pitch=sidePitch;}
    const delta=turn(bestYaw,yaw)*(initialized?blend:directing?0:1);
    yaw=turn(yaw+(directing&&initialized?Math.max(-dt*.66,Math.min(dt*.66,delta)):delta),0);
    pitch+=(bestPitch-pitch)*(initialized?blend:directing?0:1);
    orient(yaw,pitch);
    // Fit again at the actual eased angle so neither person is ever cropped
    // while the camera moves toward its next angle.
    const required=need(used,th,tv);
    const desired=required*(profile?.[1]??1)+(staged?0:zoomBias);
    distance=distance===null?desired:Math.max(required,distance+(desired-distance)*(1-Math.exp(-dt*2.6)));
    // OrbitControls clamps the radius itself, including on very narrow screens.
    orbit.maxDistance=Math.max(40,distance+12);
    orbit.target.copy(aim);camera.position.copy(aim).addScaledVector(from,distance);
    trackingDistance=distance;initialized=true;
  }
  return {fit,reset,get shot(){return shot?.kind??null;}};
}
export function createLabPairHost({main,rig,wardrobe,mainUI,frame,driverFrameMs=0}){
  const control=createPairControl({aliases:{pool:['gardenpool222'], 'dog-play':['dogplay','dogtumble','dogchase'], 'dog-pet':['dogbond'], 'dog-meal':['dogmeal'], 'terrain':['wander']}});
  const visitChance=.85, arrivalLimit=38, sharedTime=7;
  let joining=null, socialTime=0, nextCheck=0, laylaArea=null, nextAreaCheck=0;
  const considered=new WeakSet(), arrivals=new WeakSet();
  const free=new Set(['','wait','manual','idle','autonomy','linger','wander']);
  let child=null,scene=main.scene,follow=true,lastPosition=null,lastLook=null,lastLight=null,driverAt=-Infinity,stopped=false;
  const states={layla:main,kemoko:null};
  let pairView=false,observeDuet=false;
  const singleLimit=main.orbit.maxDistance;
  let framing=null;
  const cameraBtn=mainUI.camera, pairBathButton=document.getElementById('bath211Together'), pairPoolButton=document.getElementById('pool222Together');
  const observationMenu=document.getElementById('lab223DogPlay');
  const observationActor=document.getElementById('dogObservationActor');
  const observationNames=[...observationMenu?.querySelectorAll('option')??[]]
    .filter(option=>!observationActor?.contains(option)&&option.textContent.includes('レイラ'))
    .map(option=>[option,option.textContent]);
  const watchButton=document.getElementById('dogPlayWatch'),holdButton=document.getElementById('dogPlayHold');
  const holdDirection=document.getElementById('dogHoldDirection');
  const soloOnly=[
    ...[...observationMenu?.querySelectorAll('button[id],details')??[]].filter(b=>b!==holdButton),
    ...['dogChaseLead','dogChaseResult','dogDreamLocation','dogDreamType'].map(id=>document.getElementById(id)?.closest('label')).filter(Boolean)
  ];
  const duetDirections=new Set(['front','rear','winner','cozyRoll','floorCycle']);
  const slots=[...holdDirection?.options??[]];
  const directionOptions=slots.filter(o=>!duetDirections.has(o.value));
  const cozyOption=slots.find(o=>o.value==='cozyRoll');
  const observationState=()=>observeDuet?{ready:!!child,watch:false,hold:main.pairObservation314?.()===holdDirection?.value,
    cycle:holdDirection?.value==='floorCycle'}:
    states[control.cameraActor]?.observeState?.();
  function updateObservation(){
    const id=control.cameraActor;
    const option=observeDuet?'duet':id;
    if(observationActor&&observationActor.value!==option)observationActor.value=option;
    if(observeDuet&&holdDirection&&!duetDirections.has(holdDirection.value))holdDirection.value='floorCycle';
    for(const o of directionOptions)if(o.disabled!==observeDuet)o.disabled=observeDuet;
    if(cozyOption&&Boolean(cozyOption.disabled)===observeDuet){
      cozyOption.disabled=!observeDuet;cozyOption.hidden=!observeDuet;
    }
    if(!observeDuet&&holdDirection?.value==='cozyRoll')holdDirection.value='floorCycle';
    for(const b of soloOnly)if(b.hidden!==observeDuet)b.hidden=observeDuet;
    const kemoko=id==='kemoko'&&!observeDuet;
    for(const [option,original] of observationNames){
      const text=kemoko?original.replaceAll('レイラ','ケモ子'):original;
      if(option.textContent!==text)option.textContent=text;
    }
    const state=observationState();
    if(!state)return;
    for(const [button,on,label] of [
      [watchButton,state.watch,'ずっとじゃれ合う'],
      [holdButton,state.hold,state.cycle?'その場所でずっと':'押さえ込んだまま']
    ]){
      if(!button)continue;
      const text=(observeDuet&&state.cycle?'床でずっと（4種）':label)+'：'+(on?'ON':'OFF');
      if(button.textContent!==text)button.textContent=text;
      if(button.getAttribute('aria-pressed')!==String(on))button.setAttribute('aria-pressed',String(on));
      if(button.disabled===state.ready)button.disabled=!state.ready;
    }
  }
  function kemokoFaceContact(sweep,raisedLick){
    return child&&rig.faceContact?.(child.root,child.groups,sweep,child.rearFloorContact?.(),raisedLick);
  }
  function kemokoRearShoulders(){
    return child&&rig.rearShoulders?.(child.root,child.groups);
  }
  const cameraLabel=()=>control.cameraActor==='kemoko'?'ケモ子':'レイラ';
  // The autonomous Layla runtime writes its own announcements even while the
  // Kemoko camera is active. Mirror the selected actor, never overwrite Layla.
  const announcementIds=['destination','dogNote','reactionStatus','devLoopStatus','partner226Note'];
  let announcementSlots=[],announcementStyle=null;
  function buildAnnouncementSlots(){
    const style=announcementStyle=document.createElement('style');
    style.textContent=`
      .lab-pair-announcement-off{display:none!important}
      [data-pair-announcement][hidden]{display:none!important}
      [data-pair-announcement="destination"]:not([hidden]){color:var(--lab900-cyan);padding:3px 1px}
      [data-pair-announcement="reactionStatus"]:not([hidden]){color:var(--lab900-amber);padding:3px 1px}
      [data-pair-announcement="devLoopStatus"]:not([hidden]){display:block;margin:6px 0;color:#b8cce5;font-size:.8rem}
    `;
    document.head.append(style);
    announcementSlots=announcementIds.flatMap(id=>{
      const original=document.getElementById(id);
      if(!original)return [];
      const mirror=original.cloneNode(false);
      mirror.removeAttribute('id');
      mirror.dataset.pairAnnouncement=id;
      mirror.hidden=true;
      original.after(mirror);
      return [{id,original,mirror}];
    });
  }
  function displayAnnouncements(kemoko){
    const peer=kemoko?frame.contentDocument:null;
    for(const {id,original,mirror} of announcementSlots){
      const source=peer?.getElementById(id);
      const text=kemoko&&(!source?.hidden)?(source?.textContent??(id==='destination'?child?.status():'')):'';
      const message=actorAnnouncement(text,'kemoko');
      if(mirror.textContent!==message)mirror.textContent=message;
      const hidden=!kemoko||!message.trim();
      if(mirror.hidden!==hidden)mirror.hidden=hidden;
      original.classList.toggle('lab-pair-announcement-off',kemoko);
    }
  }

  const readStates={layla:{at:0,requested:'',mode:''},kemoko:{at:0,requested:'',mode:''}};
  const dogs=()=>Object.entries(states).flatMap(([id,api])=>api?.dog?[[id,api.dog]]:[]);
  const dog=()=>states[control.cameraActor]?.dog??main.dog;
  const dogObjects=d=>[d.object,d.toy,d.shadow].filter(Boolean);
  function mountDog(d,scene){
    if(!d)return;
    const {object,toy,shadow}=d;
    if(object&&object.parent!==scene)scene.add(object);
    if(toy&&toy.parent!==scene)scene.add(toy);
    if(shadow&&shadow.parent!==scene)scene.add(shadow);
  }
  // A visit is the unit of chance, not a frame or a repeatedly sampled idle.
  // Do not reserve or extend the first visit until the second actor can set off.
  function facilitySocial(dt){
    if(document.hidden){joining=null;return;}
    socialTime+=dt;
    if(socialTime<nextCheck)return;
    nextCheck=socialTime+.35;
    const read=id=>states[id]?.socialVisit?.();
    if(joining){
      const owner=read(joining.owner), guest=read(joining.guest);
      if(owner?.token!==joining.token||!(owner.settled||owner.inviting)||guest?.key!==owner.key||
         socialTime>=joining.until){joining=null;return;}
      if(guest.settled&&!joining.met){
        joining.met=true;
        joining.until=Math.min(joining.until,socialTime+sharedTime);
      }
      return;
    }
    for(const owner of ['layla','kemoko']){
      const current=read(owner);
      if(!current?.settled&&!current?.inviting)continue;
      const guest=control.other(owner), actor=states[guest], incoming=read(guest);
      if(incoming?.key===current.key){
        considered.add(current.token);
        if(incoming.settled||arrivals.has(incoming.token))continue;
        arrivals.add(incoming.token);
      }else{
        if(considered.has(current.token)||!actor?.socialReady?.())continue;
        considered.add(current.token);
        if(Math.random()>=visitChance||!actor.joinFacility?.(current.key,current.plan))continue;
        const started=read(guest);
        if(started?.key!==current.key)continue;
        arrivals.add(started.token);
      }
      joining={owner,guest,token:current.token,until:socialTime+arrivalLimit,met:false};
      main.duetCancel?.();
      return;
    }
  }
  function waitingAt(id,token){
    return joining?.owner===id&&joining.token===token&&socialTime<joining.until;
  }
  function bathLane(id){
    const own=control.active(id)?.key;
    if(own==='bath-north'||own==='bath-south')return own.slice(5);
    const other=control.active(control.other(id));
    return other?.resources.includes('outside-bath-north')?'south':'north';
  }
  function batheTogether(){
    if(!child)return false;
    const a=main.activity().startsWith('bath-')&&['bath-north','bath-south'].includes(main.activity());
    const b=['bath-north','bath-south'].includes(child.activity());
    const one=a||main.bathe?.(), two=b||child.bathe?.();
    if(!one||!two)mainUI.note.textContent='先にいまのお出かけを終えると、ふたりで入れます。';
    return !!(one&&two);
  }
  function start(id,action,_point,notify){
    if(!child&&id==='layla')return true;
    if(free.has(action))return true;
    if(action==='bath')action='bath-'+bathLane(id);
    const m=readStates[id];
    // Reserve named facility slots, not character bodies or nearby coordinates.
    // Each actor owns a separate dog, including for autonomous play and chase.
    const facility=facilityClaim(action,id);
    const other=control.active(control.other(id))?.key??'';
    const terraceKey=k=>k.startsWith('terrace:');
    const bathKey=k=>k.startsWith('bath-')||k==='wash-play';
    const garden=k=>k.startsWith('garden:');
    if(facility&&(terraceKey(facility.key)&&bathKey(other)||bathKey(facility.key)&&terraceKey(other)||
       garden(facility.key)&&(bathKey(other)||terraceKey(other))||garden(other)&&(bathKey(facility.key)||terraceKey(facility.key)))){
      if(notify)mainUI.note.textContent='もうひとりがテラスの通路を使っています。';
      return false;
    }
    const canonical=control.canonical(action);
    const key=facility?.key??(/^dog-(?:play|pet|meal)$/.test(canonical)?canonical+':'+id:canonical);
    const resources=facility?.slots??actionResources(canonical).filter(r=>r!=='dog');
    const a=control.start(id,key,{resources});
    if(!a.ok){
      if(notify)mainUI.note.textContent=a.reason==='same_action'?'もうひとりが同じことをしています。':'もうひとりがそこにいます。';
      return false;
    }
    m.at=performance.now();m.requested=action;
    return true;
  }
  function finish(id){
    control.finish(id);readStates[id].requested='';
  }
  function read(id,t){
    const q=states[id];if(!q)return;
    const m=readStates[id];const k=q.activity();
    const old=control.active(id);
    if(k&&!free.has(k)){
      const facility=facilityClaim(k,id);
      if(!old||facility&&old.key!==facility.key){
        if(!start(id,k,null,false))q.stop();
      }
      m.mode=k;m.at=t;
    }else{
      m.mode='';
      if(old&&t-m.at>1800)finish(id);
    }
  }
  function setCamera(id,keepObservation=false){
    if(!child&&id==='kemoko')return;
    if(observeDuet&&!keepObservation){observeDuet=false;main.stopPairObservation314?.();}
    if(control.cameraActor!==id){
      main.cinemaFrame?.(0,false);
      child?.cinemaFrame?.(0,false);
    }
    pairView=false;framing?.reset();main.orbit.maxDistance=singleLimit;
    control.setCamera(id);lastPosition=null;follow=true;
    cameraBtn.textContent='追尾：'+cameraLabel();
    cameraBtn.setAttribute('aria-pressed',String(id==='kemoko'));
    cameraBtn.setAttribute('aria-label','追尾：'+cameraLabel()+'。押すと追尾先を切り替えます');
    main.resetView();
    mainUI.note.textContent='';
    displayAnnouncements(id==='kemoko');
    updateObservation();
  }
  function onChild(api){
    if(stopped||child)return;
    child=api;states.kemoko=api;
    api.root.visible=false;
    const positions=[[.83,.04],[-.83,.04],[0,.99],[.71,1.16],[-.71,1.16]];
    const spawn=positions.find(([x,z])=>Math.hypot(x-main.root.position.x,z-main.root.position.z)>.57)??positions[0];
    api.root.position.set(spawn[0],0,spawn[1]);
    api.setOutfit?.(wardrobe.current());
    lastLight=main.light?.()??null;api.setLight?.(lastLight);
    api.camera.position.copy(main.camera.position);
    rig.sync(api.root,api.groups,0);
    cameraBtn.disabled=false;cameraBtn.textContent='追尾：レイラ';
    if(pairBathButton)pairBathButton.hidden=false;
    if(pairPoolButton)pairPoolButton.hidden=false;
    buildAnnouncementSlots();
    if(observationActor){
      observationActor.disabled=false;
      const duo=[...observationActor.options].find(o=>o.value==='duet');
      if(duo)duo.disabled=false;
      observationActor.onchange=()=>{
        if(observationActor.value==='duet'){
          main.stopDogObserve313?.();child.stopDogObserve313?.();
          observeDuet=true;holdDirection.value='floorCycle';setCamera('kemoko',true);
        }else setCamera(observationActor.value==='kemoko'?'kemoko':'layla');
      };
    }
    updateObservation();
    frame.dataset.ready='1';interceptButtons();
  }
  function showBoth(){
    if(!child||pairView)return;
    main.cinemaFrame?.(0,false);child.cinemaFrame?.(0,false);
    pairView=true;lastPosition=null;framing??=createTwoActorFraming(main.camera,main.orbit);framing.reset();
    cameraBtn.textContent='追尾：ふたり';
    cameraBtn.setAttribute('aria-pressed','true');
    cameraBtn.setAttribute('aria-label','追尾：ふたり。押すとレイラ追尾に切り替えます');
    mainUI.note.textContent='';
    framing.fit(main,child,rig.root,0,false,main.fullView?.(),main.cinemaStatus?.());
    main.orbit.update();
    main.cutaway?.(main.camera,[main.root.position,rig.root.position]);
    child.cutaway?.(main.camera,[main.root.position,rig.root.position]);
  }
  cameraBtn.onclick=()=>pairView?setCamera('layla'):control.cameraActor==='layla'?setCamera('kemoko'):showBoth();
  function sameDestination(target){
    const which=control.cameraActor;
    const key=targetKey(target);
    if(!start(which,key,null,true))return true;
    if(which==='kemoko'){
      if(!child?.destination({key,name:target.name,point:target.point&&[target.point.x,target.point.z]}))finish(which);
      return true;
    }
    return false;
  }
  function dogTap(which=control.cameraActor){
    if(!child||!states[which]?.dog?.ready)return false;
    joining=null;
    main.duetCancel?.();
    if(which==='kemoko'){
      // Start the local interruption before replacing any reservation. Each
      // actor has a dog, so Layla's dog-play reservation is not a blocker.
      if(child.dogTap()&&!facilityClaim(child.activity(),which))start(which,'dog-play',null,true);
      return true;
    }
    if(!facilityClaim(main.activity(),which)&&!start(which,'dog-play',null,true))return true;
    return false;
  }
  const wrapped=new Map();
  function dispatchButton(btn,event){
    if(!child)return false;
    const key=commandKey(btn,document);if(!key)return false;
    const which=control.cameraActor;
    const stop=()=>{event?.preventDefault();event?.stopImmediatePropagation();};
    if(btn===holdButton&&observeDuet){
      stop();main.startPairObservation314?.(holdDirection.value);updateObservation();return true;
    }
    const state=observationState();
    const stopping=btn===watchButton&&state?.watch||btn===holdButton&&state?.hold;
    if(!stopping&&!start(which,key,null,true)){stop();return true;}
    if(which!=='kemoko')return false;
    stop();
    const inputs=Object.fromEntries([...btn.closest('details')?.querySelectorAll('select[id],input[id]')??[]].filter(i=>i!==observationActor).map(i=>[i.id,i.type==='checkbox'?i.checked:i.value]));
    if(!child.button(btn.id,inputs)&&!stopping)finish(which);
    if(observationMenu?.contains(btn)){updateObservation();displayAnnouncements(true);}
    return true;
  }
  holdDirection?.addEventListener('change',()=>{
    if(observeDuet&&main.pairObservation314?.()&&main.pairObservation314()!==holdDirection.value)
      main.startPairObservation314?.(holdDirection.value);
    updateObservation();
  });
  function interceptButtons(){
    for(const btn of document.querySelectorAll('button[id]')){
      const original=btn.onclick;
      if(typeof original!=='function'||wrapped.has(btn))continue;
      const handler=function(e){if(!dispatchButton(this,e))return original.call(this,e);};
      wrapped.set(btn,{handler,original});
      btn.onclick=handler;
    }
  }
  function captureButton(event){
    const btn=event.target.closest?.('button[id]');
    if(btn&&!wrapped.has(btn))dispatchButton(btn,event);
  }
  document.addEventListener('click',captureButton,true);
  function tick(t,dt,camBefore,duet=false){
    if(!child)return;
    const secondarySelected=control.cameraActor==='kemoko';
    const snap=camBefore;
    if(!duet&&(secondarySelected||pairView)&&snap){
      main.camera.position.copy(snap.position);main.orbit.target.copy(snap.target);
      child.camera.position.copy(main.camera.position);
      child.orbit.target.copy(main.orbit.target);
    }
    child.setSky?.(main.sky?.());
    if(duet||t-driverAt>=driverFrameMs){child.step(t);driverAt=t;}
    // Both copies of the room must show the same temporary star-view changes,
    // without overwriting their persistent switches or resending peer state.
    const starMain=main.starState?.(), starChild=child.starState?.();
    main.setPeerStar?.(starChild);child.setPeerStar?.(starMain);
    main.peerPool?.(child.poolWake?.());child.peerPool?.(main.poolWake?.());
    const door=Math.max(main.doorOpening?.()??0,child.doorOpening?.()??0);
    main.syncDoor?.(door);child.syncDoor?.(door);
    const one=main.light?.(),two=child.light?.();
    if(one!==two){
      const value=(one===lastLight||secondarySelected&&two!==lastLight)?two:one;
      main.setLight?.(value);child.setLight?.(value);lastLight=value;
    }else if(one!==undefined)lastLight=one;
    if(!duet){
      read('layla',t);read('kemoko',t);
      laylaArea=labArea(main.root.position,laylaArea);
      facilitySocial(dt);
      if(!joining&&!document.hidden&&socialTime>=nextAreaCheck){
        nextAreaCheck=socialTime+.65;
        if(labArea(child.root.position)!==laylaArea)child.followLaylaArea?.();
      }
    }
    const active=states[control.cameraActor];
    rig.sync(child.root,child.groups,dt,child.rearFloorContact?.());
    const cozyPlacement=child.cozyPlacement?.();
    if(cozyPlacement){
      rig.root.position.add(cozyPlacement);
      rig.root.updateMatrixWorld(true);
    }
    wardrobe.setBath?.(child.isBath());
    // Synchronize the wardrobe choreography with the actor's independent
    // selector, not with the other actor's wardrobe.
    const userLook=wardrobe.current(), driverLook=child.outfit?.();
    if(driverLook){
      const lookKey=o=>[o.top,o.bottom,o.set].join('|');
      const uk=lookKey(userLook), dk=lookKey(driverLook);
      if(lastLook!==null&&uk!==lastLook)child.setOutfit?.(userLook);
      else if(dk!==uk){
        if(driverLook.set)wardrobe.wear('set',driverLook.set);
        else {
          if(userLook.set)wardrobe.wear('set','');
          if(userLook.top!==driverLook.top)wardrobe.wear('top',driverLook.top);
          if(userLook.bottom!==driverLook.bottom)wardrobe.wear('bottom',driverLook.bottom);
        }
      }
      lastLook=lookKey(wardrobe.current());
    }
    wardrobe.update?.(dt);
    scene=active.scene;
    if(main.root.parent!==scene)scene.add(main.root);
    if(rig.root.parent!==scene)scene.add(rig.root);
    mountDog(main.dog,scene);
    mountDog(child.dog,scene);
    if(pairView){
      lastPosition=null;
      if(!duet||!main.freeDuetCamera316?.())
        framing.fit(main,child,rig.root,dt,duet,main.fullView?.(),main.cinemaStatus?.());
    }else if(duet){
      lastPosition=null;
      if(secondarySelected)child.cutaway(main.camera);
    }else if(secondarySelected){
      const now=child.root.position;
      const input=main.cinemaStatus?.();
      // For Kemoko, the same shot director runs against Kemoko's joints, dog
      // and activities in its own scene. Copy its shot into the real camera.
      child.orbit.target.copy(main.orbit.target);
      const isComposing=child.cinemaFrame?.(dt,!!input?.full,input,main.camera);
      if(isComposing){
        main.camera.position.copy(child.camera.position);
        main.orbit.target.copy(child.orbit.target);
      }else if(lastPosition&&follow&&main.shouldFollow()){
        const dx=now.x-lastPosition.x,dz=now.z-lastPosition.z;
        main.camera.position.x+=dx;main.camera.position.z+=dz;
        main.orbit.target.x+=dx;main.orbit.target.z+=dz;
      }
      lastPosition=now.clone();
      child.cutaway(main.camera);

    }
    displayAnnouncements(secondarySelected);
    updateObservation();
    main.orbit.update();
    if(pairView){
      const points=[main.root.position,rig.root.position];
      main.cutaway?.(main.camera,points);
      child.cutaway?.(main.camera,points);
    }
  }
  function shutdown(){
    stopped=true;joining=null;pairView=false;main.orbit.maxDistance=singleLimit;
    main.setPeerStar?.(null);child?.setPeerStar?.(null);
    document.removeEventListener('click',captureButton,true);
    for(const [btn,{handler,original}] of wrapped){
      if(btn.onclick===handler)btn.onclick=original;
    }
    wrapped.clear();
    displayAnnouncements(false);
    for(const {mirror} of announcementSlots)mirror.remove();
    announcementSlots=[];
    announcementStyle?.remove();
    announcementStyle=null;
    child?.cinemaFrame?.(0,false);
    if(child)for(const object of dogObjects(child.dog))object.removeFromParent();
    child=null;states.kemoko=null;scene=main.scene;
    main.scene.add(main.root);mountDog(main.dog,main.scene);
    rig.root.removeFromParent();
    cameraBtn.onclick=null;
    if(pairBathButton)pairBathButton.hidden=true;
    if(pairPoolButton)pairPoolButton.hidden=true;
    control.setCamera('layla');
    if(observationActor){observationActor.disabled=true;observationActor.onchange=null;}
    updateObservation();
  }
  function poolTogether(plan='swim'){
    if(!child)return false;
    const has=a=>a.socialVisit?.()?.key==='garden';
    const one=has(main)||main.poolVisitByMenu?.(plan);
    const two=has(child)||child.poolVisitByMenu?.(plan);
    if(!one||!two)mainUI.note.textContent='今の動作を終えてから、もう一度ふたりでプールへ誘えます。';
    return !!(one&&two);
  }
  function starRoom(){
    const a=main.starState?.(),b=child?.starState?.();
    return {lights:!!(a?.lights||b?.lights),closed:!!(a?.closed||b?.closed)};
  }
  return {control,onChild,start,bathLane,poolTogether,starRoom,cancelSocial:()=>{joining=null;},fullView:()=>main.fullView?.(),laylaCompanyAnchor:()=>main.companyAnchor?.(),laylaArea:()=>laylaArea??labArea(main.root.position),batheTogether,waitingAt,facilitySocialBusy:()=>!!joining,finish,setCamera,sameDestination,dogTap,tick,shutdown,kemokoFaceContact,kemokoRearShoulders,
    get actor(){return control.cameraActor;},get pairView(){return pairView;},get scene(){return scene;},get dog(){return dog();},dogs,
    get child(){return child;},get focus(){return states[control.cameraActor]?.root??main.root;},
    get ready(){return Boolean(child);},
    captureCamera(){return pairView||control.cameraActor==='kemoko'?{position:main.camera.position.clone(),target:main.orbit.target.clone()}:null;}
  };
}
