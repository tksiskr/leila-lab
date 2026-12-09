// Two actors share action names, but not their action state, clothing or camera.
export const PAIR_ACTORS=Object.freeze(['layla','kemoko']);
const point=p=>({x:p.x,z:p.z});
const validPoint=p=>p!=null&&Number.isFinite(p.x)&&Number.isFinite(p.z);
const d2=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;
const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
const clamped=t=>Math.max(0,Math.min(1,t));
const project=(p,a,b)=>{
  const vx=b.x-a.x,vz=b.z-a.z,den=vx*vx+vz*vz;
  return lerp(a,b,den>1e-12?clamped(((p.x-a.x)*vx+(p.z-a.z)*vz)/den):0);
};
const EPS=1e-5;
const turn=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
function segmentDistance2(a,b,c,d) {
  // Crossing center lines are zero distance. Collinear/endpoint cases are
  // accounted for by the endpoint projections below.
  if(turn(a,b,c)*turn(a,b,d)<0&&turn(c,d,a)*turn(c,d,b)<0)return 0;
  return Math.min(d2(a,project(a,c,d)),d2(b,project(b,c,d)),
                  d2(c,project(c,a,b)),d2(d,project(d,a,b)));
}
function canonicalText(value) {
  if(typeof value!=='string')return null;
  return value.normalize('NFKC').trim().toLowerCase().replace(/[\s_]+/g,'-')||null;
}
export function canonicalPairAction(action) {
  if(typeof action==='string')return canonicalText(action);
  if(!action||typeof action!=='object')return null;
  return canonicalText(action.actionId??action.canonicalId??action.id??action.kind??action.name);
}
export function createPairControl({clearance=.42,aliases={},camera='layla'}={}) {
  if(!Number.isFinite(clearance)||clearance<.08)throw new RangeError('Invalid pair clearance');
  const margin=clearance+EPS;
  const states=new Map(PAIR_ACTORS.map(id=>[id,{position:null,action:null,destination:null,route:null}]));
  const actionOwners=new Map(), resourceOwners=new Map(), aliasMap=new Map();
  let nextToken=0, cameraActor=camera;
  const state=id=>{
    if(!states.has(id))throw new RangeError('Unknown pair actor: '+id);
    return states.get(id);
  };
  state(camera);
  const other=id=>(state(id),id==='layla'?'kemoko':'layla');
  function setCamera(id){state(id);cameraActor=id;return id;}
  function toggleCamera(){return setCamera(other(cameraActor));}
  function routeTap(fn,...args) {
    if(typeof fn!=='function')throw new TypeError('Tap handler required');
    return fn(cameraActor,...args);
  }
  function addAlias(name,canonical) {
    const k=canonicalPairAction(name), v=canonicalPairAction(canonical);
    if(!k||!v)throw new TypeError('Alias and canonical action required');
    const old=aliasMap.get(k);
    if(old&&old!==v)throw new Error('Ambiguous action alias: '+k);
    if(k!==v)aliasMap.set(k,v);
  }
  for(const [name,canonical] of Object.entries(aliases)){
    if(Array.isArray(canonical))for(const alias of canonical)addAlias(alias,name);
    else addAlias(name,canonical);
  }
  function canonical(action) {
    let current=canonicalPairAction(action);
    const seen=new Set();
    while(aliasMap.has(current)){
      if(seen.has(current))throw new Error('Cyclic action aliases');
      seen.add(current);current=aliasMap.get(current);
    }
    return current;
  }
  function updatePosition(id,p){
    if(!validPoint(p))throw new TypeError('Finite pair position required');
    const s=state(id);s.position=point(p);return point(s.position);
  }
  function blockers(id,{routes=true}={}) {
    const s=state(other(id)), q=[];
    if(s.position)q.push({type:'position',a:s.position,b:s.position});
    if(s.destination)q.push({type:'destination',a:s.destination.point,b:s.destination.point});
    if(routes&&s.route)
      for(let i=1;i<s.route.points.length;i++)q.push({type:'route',a:s.route.points[i-1],b:s.route.points[i]});
    return q;
  }
  function hit(p,b){return d2(p,project(p,b.a,b.b))<margin**2;}
  function blocked(id,p,options){return !validPoint(p)||blockers(id,options).some(b=>hit(p,b));}
  function reserveDestination(id,p,token) {
    const s=state(id);
    if(token!==undefined&&s.action?.token!==token)return false;
    if(p==null){s.destination=null;return true;}
    if(blocked(id,p))return false;
    s.destination={token:token??s.action?.token??null,point:point(p)};
    return true;
  }
  function claim(id, resource, token) {
    const s=state(id), key=canonicalText(resource), a=s.action;
    if(!a||!key||(token!==undefined&&a.token!==token))return false;
    const owner=resourceOwners.get(key);
    if(owner&&owner.actor!==id)return false;
    resourceOwners.set(key,{actor:id,token:a.token}); a.resources.add(key);
    return true;
  }
  function finish(id,token) {
    const s=state(id),a=s.action;
    if(!a||(token!==undefined&&token!==a.token))return false;
    if(actionOwners.get(a.key)?.token===a.token)actionOwners.delete(a.key);
    for(const k of a.resources)if(resourceOwners.get(k)?.token===a.token)resourceOwners.delete(k);
    if(s.destination?.token===a.token)s.destination=null;
    if(s.route?.token===a.token)s.route=null;
    s.action=null;
    return true;
  }
  function active(id) {
    const a=state(id).action;
    return a?Object.freeze({key:a.key,token:a.token,actor:id,resources:[...a.resources]}):null;
  }
  function start(id,action,{aliases:additional=[],resources=[],destination}={}) {
    const s=state(id),key=canonical(action);
    if(!key)return {ok:false,reason:'action'};
    const held=actionOwners.get(key);
    if(held&&held.actor!==id)return {ok:false,reason:'same_action',key,by:held.actor};
    const rr=[...new Set(resources.map(canonicalText).filter(Boolean))];
    for(const resource of rr){
      const owner=resourceOwners.get(resource);
      if(owner&&owner.actor!==id)return {ok:false,reason:'resource',key,resource,by:owner.actor};
    }
    if(destination!=null&&blocked(id,destination))return {ok:false,reason:'space',key,by:other(id)};
    // Register aliases only when actually acquiring, without changing an existing action on rejection.
    for(const alias of additional){
      const previous=canonical(alias);
      if(previous!==key&&actionOwners.has(previous))
        return {ok:false,reason:'same_action',key,by:actionOwners.get(previous).actor};
      const raw=canonicalPairAction(alias);
      if(!raw||(aliasMap.has(raw)&&previous!==key))throw new Error('Ambiguous action alias: '+raw);
    }
    for(const alias of additional)if(canonical(alias)!==key)addAlias(alias,key);
    if(s.action?.key===key){
      for(const k of rr)claim(id,k,s.action.token);
      if(destination!==undefined)reserveDestination(id,destination,s.action.token);
      return {ok:true,key,token:s.action.token,unchanged:true};
    }
    finish(id);
    const token=++nextToken;
    s.action={key,token,resources:new Set()};
    actionOwners.set(key,{actor:id,token});
    for(const k of rr)claim(id,k,token);
    if(destination!==undefined)reserveDestination(id,destination,token);
    return {ok:true,key,token,unchanged:false};
  }
  function reserveRoute(id,points,token) {
    const s=state(id);
    if(token!==undefined&&s.action?.token!==token)return false;
    if(points==null){s.route=null;return true;}
    if(!Array.isArray(points)||points.length<2||points.some(p=>!validPoint(p)))return false;
    const obstacles=blockers(id);
    for(let i=1;i<points.length;i++)if(!segmentClear(points[i-1],points[i],obstacles,()=>true))return false;
    s.route={token:token??s.action?.token??null,points:points.map(point)};
    return true;
  }
  function segmentClear(a,b,obstacles,allowed) {
    if(obstacles.some(o=>segmentDistance2(a,b,o.a,o.b)<margin**2))return false;
    const n=Math.ceil(Math.sqrt(d2(a,b))/.045);
    for(let i=0;i<=n;i++)if(!allowed(lerp(a,b,n?i/n:0)))return false;
    return true;
  }
  function edgeCandidates(obstacles) {
    const out=[], radius=margin*1.025;
    for(const o of obstacles){
      for(const p of d2(o.a,o.b)>EPS**2?[o.a,o.b]:[o.a])
        for(let i=0;i<20;i++) {
          const t=i*Math.PI/10;
          out.push({x:p.x+radius*Math.cos(t),z:p.z+radius*Math.sin(t)});
        }
    }
    return out;
  }
  function route(id,from,to,{allowed=()=>true,reservations=true,waypoints=[]}={}) {
    if(!validPoint(from)||!validPoint(to))return null;
    const os=blockers(id,{routes:reservations}), free=p=>allowed(p)&&!os.some(o=>hit(p,o));
    if(!free(from)||!free(to))return null;
    if(segmentClear(from,to,os,allowed))return [point(to)];
    const nodes=[point(from),point(to),...edgeCandidates(os).filter(free),...waypoints.filter(validPoint).filter(free).map(point)];
    const best=Array(nodes.length).fill(Infinity),index=Array(nodes.length).fill(-1),visited=new Set();
    best[0]=0;
    while(visited.size<nodes.length){
      let n=-1;
      for(let i=0;i<nodes.length;i++)if(!visited.has(i)&&(n<0||best[i]<best[n]))n=i;
      if(n===-1||!Number.isFinite(best[n]))break;
      if(n===1){
        const result=[];
        while(n!==0){result.unshift(nodes[n]);n=index[n];}
        return result;
      }
      visited.add(n);
      for(let j=1;j<nodes.length;j++){
        if(j===n||visited.has(j))continue;
        const dist=best[n]+Math.sqrt(d2(nodes[n],nodes[j]));
        if(dist<best[j]&&segmentClear(nodes[n],nodes[j],os,allowed)){best[j]=dist;index[j]=n;}
      }
    }
    return null;
  }
  function separate(id,wanted,{from,allowed=()=>true,reservations=true}={}) {
    const s=state(id), start=validPoint(from)?point(from):s.position;
    if(!validPoint(wanted))return start?point(start):null;
    const os=blockers(id,{routes:reservations}), free=p=>allowed(p)&&!os.some(o=>hit(p,o));
    if((!start&&free(wanted))||(start&&segmentClear(start,wanted,os,allowed)))return point(wanted);
    if(start&&free(start)){
      // Stop along the attempted segment, never on the opposite side of another actor.
      let lo=0,hi=1;
      for(let i=0;i<20;i++){
        const t=(lo+hi)/2;
        if(segmentClear(start,lerp(start,wanted,t),os,allowed))lo=t;
        else hi=t;
      }
      return lerp(start,wanted,lo);
    }
    if(free(wanted))return point(wanted);
    const available=edgeCandidates(os).filter(free).sort((a,b)=>d2(a,wanted)-d2(b,wanted));
    return available[0]??null;
  }
  function snapshot(){
    return Object.fromEntries(PAIR_ACTORS.map(id=>{
      const s=state(id);
      return [id,{position:s.position&&point(s.position),destination:s.destination&&point(s.destination.point),action:active(id)}];
    }));
  }
  return {get cameraActor(){return cameraActor;},setCamera,toggleCamera,other,routeTap,canonical,
    start,finish,active,claim,updatePosition,reserveDestination,reserveRoute,blocked,route,separate,snapshot};
}
