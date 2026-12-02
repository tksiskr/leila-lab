// World-scale furniture and moving parts for the research workshop.
export const facilitySpecs = [
  ['orrery','天球儀台','小さな天球儀のハンドルを回しています',7.3,0x487990],
  ['prism','分光実験台','プリズムを傾け、光を虹に分けています',7.0,0x497a89],
  ['bells','音階ベル台','高さの違うベルを順番に鳴らしています',6.8,0x906540],
  ['gears','歯車調整台','かみ合わせを確かめながら歯車を回しています',6.8,0x5e748a],
  ['sand','砂紋台','砂に弧を描き、模様を整えています',7.5,0x946d50],
  ['loom','卓上織り機','杼を往復させ、小さな布を織っています',8.0,0x7b597a],
  ['post','研究便の仕分け台','届いた封筒を取り出して仕分けています',7.2,0x6e7551],
  ['lens','虹彩カメラ台','絞りを開き、レンズをのぞき込んでいます',7.3,0x54677c],
  ['model','橋の模型試験台','模型に重りを載せ、橋のたわみを見ています',7.3,0x86664d],
  ['wind','風向計の試験台','風を送って風向計が動くか確かめています',7.5,0x527d6c],
];
export function makeFacility(T,id,color){
  const g=new T.Group(), V=(x,y,z)=>new T.Vector3(x,y,z);
  const mat=c=>new T.MeshStandardMaterial({color:c,roughness:.74});
  const accent=mat(color), wood=mat(0x5e4940), trim=mat(0xbe9466), metal=mat(0x334152), ivory=mat(0xe9dcc0);
  const glow=c=>new T.MeshBasicMaterial({color:c,transparent:true,opacity:.84,depthWrite:false,side:T.DoubleSide});
  function mesh(geo,m,x,y,z,p=g){const o=new T.Mesh(geo,m);o.position.set(x,y,z);p.add(o);return o;}
  function box(x,y,z,w,h,d,m,p=g){return mesh(new T.BoxGeometry(w,h,d),m,x,y,z,p);}
  function disk(x,y,z,r,d,m,p=g){const o=mesh(new T.CylinderGeometry(r,r,d,16),m,x,y,z,p);o.rotation.x=Math.PI/2;return o;}
  function sphere(x,y,z,r,m,p=g){return mesh(new T.SphereGeometry(r,12,8),m,x,y,z,p);}
  function hinge(x,y,z){const o=new T.Group();o.position.set(x,y,z);g.add(o);return o;}
  function rod(a,b,r,m,p=g){
    const o=mesh(new T.CylinderGeometry(r,r,a.distanceTo(b),9),m,0,0,0,p);
    o.position.copy(a).lerp(b,.5);o.quaternion.setFromUnitVectors(V(0,1,0),b.clone().sub(a).normalize());return o;
  }
  box(0,.54,0,.70,.06,.40,wood);box(0,.57,.008,.73,.018,.42,trim);
  for(const x of [-.28,.28])for(const z of [-.15,.15])box(x,.26,z,.055,.51,.06,metal);
  box(0,.38,-.162,.61,.258,.036,accent);
  box(0,.07,0,.61,.035,.30,wood);
  const resolve=(x,y,z)=>[x,y,z];
  let fn;
  switch(id){
    case 'orrery':{
      const solar=hinge(-.061,.641,-.065);
      rod(V(0,0,0),V(0,.13,0),.014,metal,solar);
      sphere(0,.129,0,.043,glow(0xffcc71),solar);
      for(const [r,angle,c] of [[.10,.5,0x8fcbd0],[.17,2.7,0xf0a378],[.217,5.4,0xb2a6df]]){
        rod(V(0,.105,0),V(r*Math.cos(angle),.105,r*Math.sin(angle)),.004,trim,solar);
        sphere(r*Math.cos(angle),.113,r*Math.sin(angle),r*.14,mat(c),solar);
      }
      const h=hinge(.145,.669,.10);disk(0,0,0,.052,.021,metal,h);
      box(0,.032,.014,.017,.073,.013,trim,h);disk(0,.064,.029,.019,.036,ivory,h);
      fn=(u,w,k)=>{const a=-k*5.7;h.rotation.z=a;solar.rotation.y=k*10;return resolve(.145-.064*Math.sin(a),.669+.064*Math.cos(a),.169);};break;
    }
    case 'prism':{
      const glass=mesh(new T.CylinderGeometry(.096,.096,.19,3),mat(0x87d8ce),0,.663,.008);
      glass.rotation.z=Math.PI/2;
      box(-.24,.64,-.015,.095,.12,.10,metal);
      disk(-.216,.663,.037,.029,.021,glow(0xfff1c4));
      const bands=[0xff6370,0xffaa65,0xffde7d,0x80e5a8,0x87beff,0xc696f7].map((c,i)=>{
        const m=glow(c), o=rod(V(.011,.662,.033),V(.26,.615+i*.025,-.16),.008,m); return [m,o];
      });
      box(.26,.703,-.17,.046,.24,.046,ivory);
      fn=(u,w,k)=>{const b=Math.sin(Math.PI*k)*w;glass.rotation.y=.69*b;for(const [m,o] of bands){o.visible=b>.02;m.opacity=b*.91;}return resolve(-.019+.071*b,.706,.088);};break;
    }
    case 'bells':{
      box(0,.793,-.12,.54,.033,.047,wood);
      for(const x of [-.285,.285])box(x,.70,-.12,.034,.23,.047,wood);
      const bells=[-.179,0,.179].map((x,i)=>{
        const b=hinge(x,.785,-.093);
        const o=mesh(new T.CylinderGeometry(.034,.052-.006*i,.072-.009*i,14),trim,0,-.049,0,b);
        sphere(0,-.092+i*.007,.005,.012,metal,b);return b;
      });
      fn=(u,w,k)=>{
        const e=(x,a,b)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
        const stops=[.29,.49,.69];
        const tap=stops.reduce((q,n)=>q+e(u,n-.045,n)*(1-e(u,n,n+.07)),0);
        for(let i=0;i<3;i++){const d=u-stops[i];bells[i].rotation.x=d>=0?w*Math.sin(d*78)*Math.exp(-d*14)*.36:0;}
        return resolve(-.179+.179*e(u,.365,.440)+.179*e(u,.565,.640),.724,.091-.062*tap);
      };break;
    }
    case 'gears':{
      const gear=(x,y,r,n,m)=>{
        const h=hinge(x,y,.039);
        disk(0,0,0,r,.021,m,h);
        for(let i=0;i<n;i++){const a=i*2*Math.PI/n;const o=box(Math.sin(a)*r,Math.cos(a)*r,0,.025,.023,.027,m,h);o.rotation.z=-a;}
        disk(0,0,.016,r*.27,.021,metal,h);
        return h;
      };
      box(0,.694,-.018,.50,.20,.071,accent);
      const a=gear(-.116,.710,.089,12,trim),b=gear(.028,.722,.057,8,ivory),c=gear(.144,.683,.063,9,trim);
      disk(.041,0,.039,.014,.033,ivory,a);
      fn=(u,w,k)=>{a.rotation.z=-k*7;b.rotation.z=k*10.5+.19;c.rotation.z=-k*9.33;return resolve(-.116+.041*Math.cos(a.rotation.z),.710+.041*Math.sin(a.rotation.z),.114);};break;
    }
    case 'sand':{
      box(0,.594,.043,.52,.024,.32,wood);box(0,.608,.043,.48,.009,.28,mat(0xdab991));
      const pattern=[];
      for(let i=0;i<32;i++){
        const angle=i/31*4.5,r=.027+i*.0034;
        const x=r*Math.cos(angle),z=.058+r*.49*Math.sin(angle);
        const o=box(x,.614,z,.012,.002,.004,mat(0xa98565));o.rotation.y=-angle+1.57;
        pattern.push(o);
      }
      const stylus=hinge(0,.62,0);rod(V(0,0,0),V(.024,.092,.016),.011,trim,stylus);
      fn=(u,w,k)=>{const a=k*4.5,r=.027+k*.105;stylus.position.set(r*Math.cos(a),.616,.058+r*.49*Math.sin(a));pattern.forEach((p,i)=>p.visible=i/31<=k&&w>.02);return resolve(stylus.position.x+.024,.703,stylus.position.z+.034);};break;
    }
    case 'loom':{
      for(const x of [-.244,.244])box(x,.663,0,.045,.17,.265,wood);
      for(const z of [-.11,.11])rod(V(-.242,.716,z),V(.242,.716,z),.018,trim);
      for(let i=0;i<13;i++)box((i-6)*.028,.720,0,.005,.004,.222,ivory);
      const weave=box(0,.725,-.065,.35,.009,1,accent);
      const edges=[-.168,.168].map(x=>box(x,.731,-.065,.009,.006,1,trim));
      const shuttle=hinge(0,.751,.068);box(0,0,0,.091,.021,.029,wood,shuttle);box(0,.011,0,.035,.013,.018,trim,shuttle);
      fn=(u,w,k)=>{shuttle.position.x=-.165*Math.cos(k*Math.PI*4);shuttle.position.z=.065+.023*Math.sin(k*12);const amount=.052+.141*k;for(const o of [weave,...edges]){o.scale.z=amount;o.position.z=-.103+amount/2;}return resolve(shuttle.position.x,.776,shuttle.position.z+.026);};break;
    }
    case 'post':{
      for(const x of [-.193,0,.193]){
        box(x,.654,-.063,.162,.155,.04,accent);
        box(x,.59,-.012,.166,.019,.144,wood);
      }
      const letter=hinge(-.176,.627,.126);
      box(0,0,0,.112,.073,.006,ivory,letter);
      box(.033,.019,.004,.022,.022,.003,accent,letter);
      box(-.022,-.011,.004,.042,.004,.003,trim,letter);
      const ribbon=box(.156,.603,.125,.079,.024,.071,trim);
      fn=(u,w,k)=>{letter.position.set(-.176+.33*k,.63+.106*Math.sin(k*Math.PI),.126-.111*k);letter.rotation.x=-.94+.97*w;letter.rotation.z=.22*Math.sin(k*Math.PI);ribbon.rotation.y=k*.24;return resolve(letter.position.x-.037,letter.position.y+.028,letter.position.z+.032);};break;
    }
    case 'lens':{
      box(0,.685,-.036,.282,.179,.153,accent);
      const h=hinge(0,.702,.061);disk(0,0,0,.112,.034,metal,h);
      disk(0,0,.024,.086,.016,mat(0x884f7c),h);
      const blades=Array.from({length:7},(_,i)=>{const a=i*Math.PI*2/7;const o=box(Math.sin(a)*.048,Math.cos(a)*.048,.038,.052,.055,.004,metal,h);o.rotation.z=-a+.35;return o;});
      const rim=disk(0,0,.038,.017,.012,glow(0x94dee2),h);
      const dial=hinge(.135,.75,-.014);disk(0,0,0,.031,.041,trim,dial);
      fn=(u,w,k)=>{const q=Math.sin(Math.PI*k)*w;h.rotation.z=.72*q;dial.rotation.z=k*4;rim.scale.setScalar(1+1.6*q);blades.forEach((o,i)=>{const a=i*Math.PI*2/7;o.position.set(Math.sin(a)*(.049+.017*q),Math.cos(a)*(.049+.017*q),.047);});return resolve(.155,.752,.058);};break;
    }
    case 'model':{
      for(const x of [-.207,.207]){
        box(x,.616,-.015,.075,.068,.18,accent);
        box(x,.754,-.069,.022,.279,.019,metal);
        box(x,.754,.039,.022,.279,.019,metal);
      }
      const decks=[],lines=[];
      for(let i=0;i<9;i++){
        const x=(i-4)*.045;decks.push(box(x,.655,-.018,.043,.018,.129,trim));
        lines.push(box(x,.717,-.074,.006,.14,.006,metal));
      }
      const weight=hinge(.215,.612,.134);box(0,0,0,.055,.045,.052,metal,weight);
      rod(V(-.012,.016,0),V(.012,.035,0),.007,trim,weight);
      fn=(u,w,k)=>{const stretch=Math.sin(Math.PI*k), seated=Math.max(0,Math.min(1,(k-.83)*6));weight.position.set(.215*(1-k),.612+.102*stretch+.066*k-.01*seated,.134-.151*k);
        decks.forEach((o,i)=>{const d=.018*seated*Math.sin(i*Math.PI/8);o.position.y=.655-d;lines[i].position.y=.717-d/2;});
        return resolve(weight.position.x+.012,weight.position.y+.038,weight.position.z+.032);};break;
    }
    case 'wind':{
      const rot=hinge(-.148,.733,-.035);
      sphere(0,0,0,.025,trim,rot);disk(0,0,-.019,.126,.032,metal,rot);
      const leaves=hinge(-.148,.733,-.007);
      for(let i=0;i<5;i++){const a=i*Math.PI*2/5;const o=box(-Math.sin(a)*.064,Math.cos(a)*.064,0,.031,.071,.014,accent,leaves);o.rotation.z=a+.25;}
      rod(V(.159,.578,-.041),V(.159,.783,-.041),.014,trim);
      const vane=hinge(.159,.787,-.041);box(0,0,0,.028,.034,.167,ivory,vane);box(0,.014,-.06,.023,.059,.054,accent,vane);
      const dial=hinge(.055,.617,.123);disk(0,0,0,.032,.033,trim,dial);
      fn=(u,w,k)=>{leaves.rotation.z=k*26;vane.rotation.y=.82*w+.22*w*Math.sin(k*20);dial.rotation.z=k*3.2;return resolve(.063,.628,.163);};break;
    }
    default: throw Error('Unknown facility '+id);
  }
  const pad=box(0,.578,.147,.024,.006,.013,glow(color));
  function set(u,w,k){pad.scale.y=1+.65*w;return fn(u,w,k);}
  set(0,0,0);
  return {object:g,set};
}
