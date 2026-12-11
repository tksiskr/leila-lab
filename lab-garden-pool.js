import {lounge228 as lounger} from './lab-pool-motion.js?v=228';
// The swimming pool has its own basin, separate from the hot-spring deck.
export const basin = {x0:11.25,x1:17.45,z0:-3.82,z1:-.42,water:-.086};
export function makeGardenPool(T,facility){
  const g=new T.Group();g.name='庭のプールと人工砂浜';facility.add(g);
  const boxG=new T.BoxGeometry(1,1,1), tile=mat(0xd4d8ce,.72), seam=mat(0xaab9ae,.91), teal=mat(0x23676e,.61), deep=mat(0x3f969d,.74),
    base=mat(0x6e8278,.92), sand=mat(0xdcbf8d,1), wood=mat(0x8a684f,.92), ivory=mat(0xe9e7d6,.91),
    sky=mat(0x508f9a,.94), coral=mat(0xc97e66,.94), steel=mat(0x8ca7ab,.46,.36);
  function mat(color,roughness,metalness=0){return new T.MeshStandardMaterial({color,roughness,metalness});}
  function at(x,y,z){return new T.Vector3(x,y,z);}
  function mesh(geo,m,x,y,z,p=g){const o=new T.Mesh(geo,m);o.position.set(x,y,z);p.add(o);return o;}
  function box(m,x,y,z,w,h,d,p=g){const o=mesh(boxG,m,x,y,z,p);o.scale.set(w,h,d);return o;}
  function ground(m,x0,x1,z0,z1,y=0){
    const o=box(m,(x0+x1)/2,y-.091,(z0+z1)/2,x1-x0,.18,z1-z0);o.receiveShadow=true;return o;
  }
  function bar(m,a,b,r,p=g){
    const A=at(...a),B=at(...b),o=mesh(new T.CylinderGeometry(r,r,A.distanceTo(B),9),m,0,0,0,p);
    o.position.copy(A).lerp(B,.5);o.quaternion.setFromUnitVectors(at(0,1,0),B.sub(A).normalize());return o;
  }
  const {x0,x1,z0,z1,water:y}=basin,w=x1-x0,d=z1-z0,cx=(x0+x1)/2,cz=(z0+z1)/2;
  ground(base,8.18,9.22,-2.80,2.38);
  ground(tile,8.16,11.27,-2.82,-1.55);
  ground(tile,10.70,11.25,-5.79,-.18);
  ground(tile,11.25,17.85,-4.32,-3.82);
  ground(tile,11.25,17.85,-.42,.04);
  ground(tile,17.45,17.85,-3.82,-.42);
  const grain=document.createElement('canvas');grain.width=grain.height=128;
  const ink=grain.getContext('2d');
  ink.fillStyle='#eee2ca';ink.fillRect(0,0,128,128);
  let seed=222;
  const rnd=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  for(let i=0;i<3000;i++){
    ink.fillStyle=i%3?'rgba(126,87,55,.13)':'rgba(255,251,222,.30)';
    ink.fillRect(rnd()*128,rnd()*128,1+rnd()*1.5,1+rnd()*.7);
  }
  const grainMap=new T.CanvasTexture(grain);
  grainMap.wrapS=grainMap.wrapT=T.RepeatWrapping;grainMap.repeat.set(7,4);grainMap.colorSpace=T.SRGBColorSpace;
  sand.map=grainMap;
  ground(sand,11.25,17.85,-7.35,-4.32);
  ground(seam,11.25,17.85,-4.38,-4.30);
  for(const side of [-1,1]){
    const z=side<0?z0:z1;box(teal,cx,-.39,z,w,.76,.11);
    box(tile,cx,.009,z+side*.048,w,.026,.17).receiveShadow=true;
  }
  box(teal,x1,-.40,cz,.115,.78,d);box(tile,x1+.06,.008,cz,.18,.025,d);
  const stepNorth=-3.39,stepSouth=-.87,stepMiddle=(stepNorth+stepSouth)/2,stepWidth=stepSouth-stepNorth;
  for(const [a,b] of [[z0,stepNorth],[stepSouth,z1]]){
    box(teal,x0,-.40,(a+b)/2,.115,.78,b-a);box(tile,x0-.055,.009,(a+b)/2,.18,.027,b-a);
  }
  box(deep,cx,-.79,cz,w,.12,d).receiveShadow=true;
  for(let i=0;i<13;i++){
    const x=x0+.22+i*.465;box(teal,x,-.725,cz,.012,.007,d-.18);
  }
  for(const z of [stepNorth,stepSouth])bar(steel,[11.17,.31,z],[12.30,-.21,z],.021);
  // Wide non-slip steps. The avatar animation follows the same elevations.
  for(const [i,level] of [[0,-.035],[1,-.143],[2,-.280],[3,-.430],[4,-.570]]){
    const xx=11.26+i*.21;
    box(i%2?tile:seam,xx+.105,(level-.74)/2,stepMiddle,.211,level+.74,stepWidth).receiveShadow=true;
    box(ivory,xx+.201,level+.003,stepMiddle,.016,.006,stepWidth-.03);
  }
  const rug=box(wood,13.04,.009,-5.68,2.55,.02,1.6);rug.receiveShadow=true;
  function lounge(x,z,m){
    box(wood,x,.105,z+.11,.54,.16,1.18);
    box(m,x,lounger.seatTop-.032,z+.240,.54,.064,.82).receiveShadow=true;
    const back=box(m,x,.333,z-.199,.54,.061,.48);
    back.rotation.x=lounger.backAngle;
    const pillow=box(ivory,x,.443,z-.387,.35,.053,.13);
    pillow.rotation.x=lounger.backAngle;
    for(const x2 of [-.243,.243])for(const z2 of [-.43,.57])
      box(wood,x+x2,.085,z+z2,.055,.17,.055);
  }
  const occluders=[];
  function furnish(build){
    const start=g.children.length;build();occluders.push(g.children.slice(start));
  }
  furnish(()=>lounge(lounger.x,lounger.z,sky));furnish(()=>lounge(13.40,lounger.z,coral));
  ground(ivory,12.95,13.27,-5.22,-4.91,.03);
  furnish(()=>{
    box(wood,12.92,.22,-5.80,.28,.44,.28);box(ivory,12.92,.456,-5.80,.38,.049,.38);
    mesh(new T.CylinderGeometry(.055,.041,.107,14),coral,12.98,.528,-5.79).name='水辺のサイドテーブルのカップ';
  });
  function parasol(x,z,accent,white){
    mesh(new T.CylinderGeometry(.027,.027,1.46,12),wood,x,.73,z);
    const radial=10, r=.89, tip=1.51, eave=1.24, verts=[], idx=[];
    for(let i=0;i<radial;i++){
      const a=i*Math.PI*2/radial,b=(i+1)*Math.PI*2/radial;
      verts.push(0,tip,0,r*Math.cos(a),eave,r*Math.sin(a),r*Math.cos(b),eave,r*Math.sin(b));idx.push(i%2);
      const rib=bar(wood,[x,tip-.013,z],[x+r*Math.cos(a),eave-.009,z+r*Math.sin(a)],.009);
      rib.receiveShadow=true;
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    geo.computeVertexNormals();idx.forEach((k,i)=>geo.addGroup(i*3,3,k));
    const shades=[accent.clone(),white.clone()];for(const m of shades)m.side=T.DoubleSide;
    mesh(geo,shades,x,0,z);
  }
  furnish(()=>parasol(11.81,-6.21,sky,ivory));furnish(()=>parasol(14.16,-6.34,coral,ivory));
  // A clear, flat piece of artificial beach, with the towel off its edge.
  box(sky,16.68,.008,-6.81,1.22,.014,.57);
  for(let i=0;i<7;i++)box(ivory,16.28+i*.132,.017,-6.81,.043,.002,.57);
  for(const [x,z,scale] of [[17.38,-6.97,.92],[17.50,-5.71,.70],[11.56,-6.88,.69],[17.53,-4.65,.63]]){
    mesh(new T.CylinderGeometry(.19*scale,.145*scale,.29*scale,11),teal,x,.15*scale,z);
    const leaf=mat(0x577b62,.96);
    for(let i=0;i<8;i++){
      const o=mesh(new T.ConeGeometry(.070*scale,(.33+.07*(i%3))*scale,5),leaf,x+.10*Math.cos(i*2.4),.39*scale,z+.10*Math.sin(i*2.4));
      o.rotation.set(.48*Math.cos(i),i,.48*Math.sin(i));
    }
  }
  // Small emissive lights instead of full shadow maps. Warm bollards contrast
  // with the turquoise basin and violet far edge.
  const lampM=new T.MeshBasicMaterial({color:0xffbd73,transparent:true,opacity:0,depthWrite:false});
  const aquaM=new T.MeshBasicMaterial({color:0x53e8ff,transparent:true,opacity:0,depthWrite:false});
  const violetM=new T.MeshBasicMaterial({color:0xa795ff,transparent:true,opacity:0,depthWrite:false});
  const fixtures=[];
  function bollard(x,z){
    box(wood,x,.17,z,.101,.34,.101);
    box(steel,x,.343,z,.126,.035,.125);
    fixtures.push(box(lampM,x,.298,z,.102,.064,.103));
  }
  for(const z of [-2.38,-.92,.63,1.90])bollard(8.28,z);
  for(const site of [[10.95,-4.07],[11.25,-6.0],[14.89,-7.1],[17.58,-.20],[17.55,-4.16]])bollard(...site);
  for(const side of [-1,1]){
    const z=side<0?z0+.065:z1-.065;
    fixtures.push(box(side<0?violetM:aquaM,cx,-.099,z,w-.15,.019,.012));
    for(let i=0;i<5;i++)fixtures.push(box(side<0?violetM:aquaM,11.9+i*1.15,-.239,z,.133,.073,.012));
  }
  const lamps=[new T.PointLight(0x60cfff,0,8.9,2),new T.PointLight(0xa99aff,0,8.0,2),new T.PointLight(0xffc985,0,7,2)];
  lamps[0].position.set(13.0,.46,-1.14);lamps[1].position.set(16.43,.58,-3.48);lamps[2].position.set(14.16,1.08,-5.17);g.add(...lamps);
  // Procedural caustic lace and a moving surface, with no textures to fetch.
  const waterMat=new T.ShaderMaterial({
    uniforms:{clock:{value:0},night:{value:0}},transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`varying vec2 uvp;
    void main(){uvp=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`varying vec2 uvp; uniform float clock; uniform float night;
    void main(){
      vec2 p=uvp*vec2(6.2,3.4);
      float a=sin(p.x*10.0+p.y*7.0-clock*2.0+1.6*cos(p.y*5.2+clock*.83));
      float b=sin(p.x*5.0-p.y*15.0+clock*1.86+1.3*sin(p.x*5.0-clock*.72));
      float foam=pow(1.0-abs(a*b),11.0)*.30;
      vec3 day=mix(vec3(.10,.63,.72),vec3(.31,.79,.78),.50+.5*sin(p.x*1.35+p.y));
      float edge=pow(abs(uvp.y-.50)*2.0,2.3);
      vec3 lamp=mix(vec3(.04,.26,.46),mix(vec3(.17,.78,1.0),vec3(.47,.33,.89),uvp.y),.34+.64*edge);
      vec3 rgb=mix(day,lamp,night)+foam*mix(vec3(.65,.82,.74),vec3(.26,.62,.98),night);
      gl_FragColor=vec4(rgb,.52+foam*.48+night*.17);
    }`
  });
  const surface=mesh(new T.PlaneGeometry(w-.018,d-.018),waterMat,cx,y,cz);
  surface.rotation.x=-Math.PI/2;surface.renderOrder=4;
  const ring=new T.RingGeometry(.90,1,32);
  const wakes=Array.from({length:16},()=>{const q=mesh(ring,new T.MeshBasicMaterial({color:0xc8ffff,side:T.DoubleSide,transparent:true,depthWrite:false,opacity:0}),0,y+.005,0);q.rotation.x=-Math.PI/2;q.renderOrder=5;q.visible=false;return q;});
  const balls=[],sprayMat=new T.MeshBasicMaterial({color:0xc5f3ff,transparent:true,opacity:.65,depthWrite:false});
  const drop=new T.SphereGeometry(.018,6,4);
  for(let i=0;i<20;i++){const o=mesh(drop,sprayMat,0,0,0);o.renderOrder=6;o.visible=false;balls.push(o);}
  let time=0;
  function draw(dt,night,visible,leila,dog,peer,peerDog){
    const sources=[leila,dog,peer,peerDog];
    time+=dt;g.visible=visible;const dusk=T.MathUtils.smoothstep(night,.24,.83);
    waterMat.uniforms.clock.value=time;waterMat.uniforms.night.value=dusk;
    lampM.opacity=dusk;violetM.opacity=dusk*.92;aquaM.opacity=dusk*.98;
    for(const o of fixtures)o.visible=dusk>.01;
    lamps[0].intensity=2.9*dusk;lamps[1].intensity=2.3*dusk;lamps[2].intensity=1.96*dusk;
    for(const [i,q] of wakes.entries()){
      const a=sources[i>>2];const k=(time*.88+i*.203)%1,size=.09+.40*k;
      q.visible=!!a&&a.x>x0+size&&a.x<x1-size&&a.z>z0+size&&a.z<z1-size;
      if(!q.visible)continue;
      q.material.opacity=(1-k)*.54;q.scale.set(size,size*.73,1);
      q.position.set(a.x-.18*k,y+.007,a.z+.045*Math.sin(i+time*4));
    }
    for(const [i,o] of balls.entries()){
      const a=sources[Math.floor(i/5)],u=(time*2.5+i*.173)%1,side=i%2?-1:1;
      o.visible=!!a&&a.x>x0+.18&&a.x<x1-.18&&a.z>z0+.19&&a.z<z1-.19;
      if(!o.visible)continue;
      o.position.set(a.x+.11*Math.sin(i*2.4+u*4),y+.19*Math.sin(u*Math.PI),a.z+side*(.07+.13*u));
      o.scale.setScalar(1-u*.68);
    }
  }
  return {g,draw,surface,lamps,occluders};
}
