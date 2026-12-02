// Each beat is the coordinated pair [Leila gesture, dog response, seconds].
// Bath beats keep the dog in the shallows: "dip" touches the surface, not a dive.
// Beach beats are for the open sand, not the walkway or any of the water edges.
export const bath = [
  {id:'bath-tiny-splash',label:'ちゃぷん、とお返し',beats:[
    ['offer','sniff',1.05],['splash','paw',1.20],['dodge','wag',0.90],['laugh','settle',1.35]
  ]},
  {id:'bath-paddle-lesson',label:'犬かきの先生',beats:[
    ['point','tilt',0.90],['sway','paddle',1.65],['sway','paddle',1.30],['nod','wag',1.15]
  ]},
  {id:'bath-steam-peek',label:'湯けむりのいないいないばあ',beats:[
    ['hide','peek',1.10],['wave','tilt',0.80],['hide','peek',0.85],['wave','wag',0.90],['laugh','settle',1.15]
  ]},
  {id:'bath-ripple-trail',label:'波紋をたどって',beats:[
    ['look','dip',1.18],['point','peek',0.85],['lean','paddle',1.42],['nod','dip',1.12]
  ]},
  {id:'bath-warm-palm',label:'ぬくぬく鼻タッチ',beats:[
    ['offer','sniff',1.20],['offer','nose',1.00],['dodge','peek',0.75],['offer','nose',0.90],['rub','settle',1.35]
  ]},
  {id:'bath-wet-paw',label:'濡れたお手をひとつ',beats:[
    ['offer','tilt',1.02],['reach','paw',1.32],['lean','paw',0.90],['pat','wag',1.20]
  ]},
  {id:'bath-splash-guard',label:'水しぶき、よけられる？',beats:[
    ['feint','peek',0.80],['dodge','shake',1.10],['hide','tilt',0.85],['look','nose',0.95],['laugh','wag',1.25]
  ]},
  {id:'bath-bobbing-duet',label:'ちゃぷちゃぷ二重奏',beats:[
    ['splash','dip',0.85],['splash','paw',0.75],['sway','scoot',1.12],['splash','paddle',1.45],['bow','wag',1.12]
  ]},
  {id:'bath-steam-shoulder',label:'湯けむりの肩寄せ',beats:[
    ['look','peek',1.10],['lean','scoot',1.36],['rub','nose',1.30],['lean','settle',1.60]
  ]},
  {id:'bath-underwater-mystery',label:'水面のむこうに何がある？',beats:[
    ['point','dip',1.42],['bow','peek',0.95],['reach','dip',1.05],['dodge','paw',0.85],['laugh','wag',1.20]
  ]}
];

export const beach = [
  {id:'beach-ring-around',label:'砂浜くるり追いかけっこ',beats:[
    ['feint','bow',0.90],['dodge','orbit',1.42],['sway','orbit',1.65],['lean','nose',1.03],['laugh','wag',1.16]
  ]},
  {id:'beach-dig-discovery',label:'砂の下、なにかある？',beats:[
    ['point','sniff',1.22],['lean','paw',1.35],['dodge','paw',0.86],['look','peek',1.08],['laugh','wag',1.22]
  ]},
  {id:'beach-invitation-bow',label:'砂浜のおじぎ合戦',beats:[
    ['bow','tilt',1.15],['look','bow',1.12],['bow','bounce',1.00],['wave','wag',1.12]
  ]},
  {id:'beach-sidestep-duet',label:'右へ左へ、どっちだ',beats:[
    ['feint','tilt',0.82],['dodge','scoot',1.05],['feint','peek',0.87],['sway','bounce',1.18],['laugh','wag',1.12]
  ]},
  {id:'beach-nose-finish-line',label:'鼻先がゴール',beats:[
    ['offer','peek',0.98],['hide','scoot',1.02],['offer','nose',1.30],['pat','wag',1.25]
  ]},
  {id:'beach-sand-shake',label:'砂はらいの大騒ぎ',beats:[
    ['rub','settle',1.22],['dodge','shake',1.22],['hide','peek',0.85],['pat','wag',1.28]
  ]},
  {id:'beach-call-and-return',label:'おいで、からのＵターン',beats:[
    ['wave','orbit',1.44],['point','scoot',1.02],['bow','bow',1.11],['offer','nose',1.20]
  ]},
  {id:'beach-hop-reply',label:'ぴょん、はいもう一回',beats:[
    ['nod','bounce',0.90],['feint','bow',0.93],['nod','bounce',1.12],['laugh','paw',1.08],['pat','settle',1.10]
  ]},
  {id:'beach-parallel-shadows',label:'ふたりぶんの足跡',beats:[
    ['look','sniff',1.15],['sway','scoot',1.42],['reach','tilt',1.08],['lean','scoot',1.16],['pat','settle',1.33]
  ]},
  {id:'beach-catching-breath',label:'砂浜でひと息、もうひと遊び',beats:[
    ['lean','settle',1.33],['rub','wag',1.30],['look','peek',0.92],['dodge','bounce',1.06],['laugh','bow',1.20]
  ]}
];
