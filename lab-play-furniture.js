// Paired, contact-safe sequences for soft furniture. The runner owns the
// support pose and mirrors the side as needed; beats only describe gestures.
export const bed = [
  {id:'bed-pillow-faceoff', label:'おでこを寄せて、にらめっこ', beats:[
    ['look','tilt',1.05], ['lean','nose',1.20], ['dodge','peek',.80], ['laugh','wag',1.35]
  ]},
  {id:'bed-belly-rub-game', label:'おなか、もう一回', beats:[
    ['offer','settle',1.00], ['rub','wag',1.75], ['hide','paw',.85], ['rub','settle',1.55]
  ]},
  {id:'bed-paw-seesaw', label:'おててのシーソー', beats:[
    ['offer','paw',1.10], ['sway','tilt',1.20], ['offer','paw',1.30], ['pat','settle',1.05]
  ]},
  {id:'bed-tail-melody', label:'しっぽのリズムに合わせて', beats:[
    ['look','wag',1.20], ['sway','wag',1.65], ['nod','tilt',.85], ['sway','wag',1.35]
  ]},
  {id:'bed-side-scooch', label:'ごろごろ、あと少しだけ', beats:[
    ['lean','scoot',1.35], ['dodge','peek',.90], ['lean','scoot',1.20], ['pat','settle',1.40]
  ]},
  {id:'bed-follow-the-hand', label:'ベッドの上で、手はどっち？', beats:[
    ['feint','sniff',.85], ['hide','peek',.95], ['wave','tilt',.85], ['offer','nose',1.25], ['laugh','wag',1.05]
  ]},
  {id:'bed-sleepy-hello', label:'寝転んだまま、こんにちは', beats:[
    ['bow','dip',1.10], ['look','tilt',.80], ['bow','dip',1.30], ['pat','settle',1.45]
  ]},
  {id:'bed-ear-itch', label:'耳のうしろ、そこそこ！', beats:[
    ['reach','tilt',1.10], ['rub','tilt',1.50], ['look','shake',.80], ['pat','wag',1.20]
  ]},
  {id:'bed-nose-ambush', label:'油断したところに鼻でつん', beats:[
    ['look','settle',1.35], ['lean','nose',.80], ['dodge','wag',.85], ['laugh','nose',1.20]
  ]},
  {id:'bed-two-slow-nods', label:'まねっこしてたら眠くなった', beats:[
    ['nod','dip',1.25], ['nod','dip',1.35], ['lean','settle',1.75], ['pat','settle',1.20]
  ]},
];

export const sofa = [
  {id:'sofa-chin-visit', label:'ひざのそばに、あごをちょこん', beats:[
    ['look','nose',1.12], ['lean','settle',1.50], ['pat','wag',1.60], ['look','settle',1.20]
  ]},
  {id:'sofa-tiny-high-five', label:'座ったまま、ちいさなハイタッチ', beats:[
    ['offer','tilt',.85], ['offer','paw',1.32], ['laugh','wag',1.05], ['nod','dip',.95]
  ]},
  {id:'sofa-secret-wave', label:'こっそり手を振ったら見つかった', beats:[
    ['hide','peek',.95], ['wave','tilt',1.22], ['hide','sniff',1.05], ['laugh','wag',1.20]
  ]},
  {id:'sofa-armor-boop', label:'横の装甲に鼻でこつん', beats:[
    ['look','sniff',1.15], ['sway','nose',.80], ['lean','tilt',.92], ['pat','wag',1.38]
  ]},
  {id:'sofa-same-direction', label:'ふたりで同じ方を見てみる', beats:[
    ['point','tilt',1.30], ['look','peek',1.40], ['nod','dip',1.05], ['lean','settle',1.35]
  ]},
  {id:'sofa-paw-reminder', label:'前足で、なでての催促', beats:[
    ['pat','settle',1.50], ['look','paw',.95], ['pat','wag',1.65], ['offer','settle',1.05]
  ]},
  {id:'sofa-shoulder-whisper', label:'肩の向こうから、ないしょ話', beats:[
    ['lean','peek',1.30], ['look','sniff',1.15], ['nod','dip',.77], ['laugh','wag',1.22]
  ]},
  {id:'sofa-you-first', label:'お先にどうぞ、ごっこ', beats:[
    ['bow','tilt',1.15], ['offer','dip',1.28], ['bow','dip',.88], ['laugh','wag',1.40]
  ]},
  {id:'sofa-ear-into-palm', label:'手のひらに耳をあずけて', beats:[
    ['reach','tilt',1.25], ['rub','settle',1.65], ['look','shake',.85], ['lean','settle',1.30]
  ]},
  {id:'sofa-spot-the-hand', label:'手のひらを追って、首がかしげる', beats:[
    ['feint','tilt',.82], ['wave','peek',1.15], ['feint','tilt',.91], ['offer','nose',1.30], ['nod','wag',.80]
  ]},
];
