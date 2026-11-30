// Runs inside the preview frame. All motion sampling comes from LEILA LAB.
const capoeiraLabels = {
  'Armada': 'アルマーダ',
  'Au To Role': 'アウからホレー',
  'Capoeira idle': 'カポエイラの構え',
  'Capoeira': 'カポエイラの基本動作',
  'Chapa Giratoria 2': 'シャパ・ジラトリア',
  'Chapaeu De Couro': 'シャペウ・ジ・コウロ',
  'Macaco Side': '横向きのマカーコ',
  'Martelo Do Chau Sem Mao': '手をつかないマルテロ',
  'Martelo Do Chau': 'マルテロ・ド・シャオン',
  'Meia Lua De Frente': 'メイアルーア・ジ・フレンチ'
};

export function mountStudioPreview(runtime) {
  const {
    T, root, camera, scene, orbit, renderer, groups, parts, rigKeys, shepherd,
    updateCutaway, stageDance, stageCapoeira, stageBed, stageSofa,
    danceClips, capoeiraClips, restClips, bedCenter, sofaSeat, capoeiraCenter, furnitureSitTime
  } = runtime;
  const clips = new Map();
  function add(id, group, label, source, focus, sample) {
    clips.set(id, {id, group, label, duration: source.duration, fps: source.fps, focus, sample});
  }

  for (const [id, clip] of Object.entries(danceClips)) {
    add('dance/' + id, 'ダンス', 'ダンス ' + id, clip, null, time => stageDance(clip, time));
  }
  for (const [id, clip] of Object.entries(capoeiraClips)) {
    add('capoeira/' + id, 'カポエイラ', capoeiraLabels[id] ?? id, clip, capoeiraCenter,
      time => stageCapoeira(clip, time));
  }
  if (restClips) {
    add('sofa/sit', 'ソファー', 'ソファーに座る',
      {duration: furnitureSitTime, fps: restClips.sit.fps}, sofaSeat,
      time => stageSofa(time / furnitureSitTime, 0));
    add('sofa/seated', 'ソファー', 'ソファーでひと休み', restClips.seated, sofaSeat,
      time => stageSofa(1, time));
    for (const [id, label] of [
      ['lounge', 'ベッドでくつろぐ'], ['sleep', 'ベッドで眠る'], ['sleepAlternate', '反対向きで眠る']
    ]) {
      add('bed/' + id, 'ベッド', label, restClips[id], bedCenter, time => stageBed(id, time));
    }
  }

  const canvas = renderer.domElement;
  const dog = shepherd.object;
  const marker = new T.Mesh(
    new T.SphereGeometry(.018, 12, 8),
    new T.MeshBasicMaterial({color: 0x8ff8d9, depthTest: false})
  );
  marker.renderOrder = 100;
  scene.add(marker);
  marker.visible = false;
  const ray = new T.Raycaster();
  const boneMarkers = Object.values(groups).map(joint =>
    joint.children.find(child => child.isMesh && child.geometry.type === 'SphereGeometry'));
  let clip, time = 0, selected = null, cameraMode = true, dirty = true, dogWasReady = false;

  orbit.enableDamping = false;
  orbit.addEventListener('change', () => { dirty = true; });
  new ResizeObserver(() => { dirty = true; }).observe(canvas.parentElement);

  function view(direction) {
    if (!clip) return;
    const center = clip.focus ?? root.position;
    orbit.target.copy(center);
    orbit.target.y = clip.group === 'ベッド' ? .65 : .58;
    const offsets = {
      front: [0, .48, 2.65], side: [2.65, .48, 0], back: [0, .48, -2.65], top: [0, 3.1, .005]
    };
    const offset = new T.Vector3(...offsets[direction]);
    if (clip.group === 'ベッド' || clip.group === 'ソファー') offset.multiplyScalar(1.20);
    offset.applyAxisAngle(new T.Vector3(0, 1, 0), root.rotation.y);
    camera.position.copy(orbit.target).add(offset);
    orbit.update();
    dirty = true;
  }

  function seek(value) {
    if (!clip) return;
    time = T.MathUtils.clamp(value, 0, clip.duration);
    clip.sample(time);
    dirty = true;
  }

  function open(id) {
    clip = clips.get(id);
    if (!clip) return;
    selected = null;
    seek(0);
    const center = clip.focus ?? root.position;
    const dogOffset = new T.Vector3(.72, 0, clip.group === 'ソファー' ? .72 : .30)
      .applyAxisAngle(new T.Vector3(0, 1, 0), root.rotation.y);
    dog.position.copy(center).add(dogOffset).y = 0;
    dog.rotation.y = -.55;
    view('front');
  }

  canvas.addEventListener('pointerdown', event => {
    if (cameraMode || !clip || event.button !== 0) return;
    const bounds = canvas.getBoundingClientRect();
    root.updateWorldMatrix(true, true);
    dog.updateWorldMatrix(true, true);
    camera.updateWorldMatrix(true, false);
    ray.setFromCamera(new T.Vector2(
      2 * (event.clientX - bounds.left) / bounds.width - 1,
      1 - 2 * (event.clientY - bounds.top) / bounds.height
    ), camera);
    const hits = ray.intersectObjects(parts.filter(mesh => mesh.visible), false);
    const dogHit = shepherd.ready && ray.intersectObjects(shepherd.hitMeshes.filter(mesh => mesh.visible), false)[0];
    selected = dogHit && (!hits[0] || dogHit.distance < hits[0].distance) ?
      'dog' : rigKeys.get(hits[0]?.object.parent) ?? null;
    window.parent.dispatchEvent(new window.parent.CustomEvent('leila-studio-selection', {detail: selected}));
    dirty = true;
  });

  renderer.setAnimationLoop(() => {
    if (shepherd.ready !== dogWasReady) {
      dogWasReady = shepherd.ready;
      dirty = true;
    }
    if (!dirty || !clip) return;
    dirty = false;
    if (shepherd.ready) {
      shepherd.time = time;
      shepherd.pose(0, 0, null);
    }
    marker.visible = Boolean(selected);
    if (selected === 'dog') marker.position.copy(dog.position).y += .55;
    else if (selected) groups[selected].getWorldPosition(marker.position);
    updateCutaway();
    renderer.render(scene, camera);
  });

  window.leilaStudioPreview = {
    catalog: [...clips.values()].map(({id, group, label, duration, fps}) => ({id, group, label, duration, fps})),
    open, seek, view,
    cameraMode(value) { orbit.enabled = cameraMode = value; },
    bones(visible) { for (const dot of boneMarkers) if (dot) dot.visible = visible; dirty = true; }
  };
  window.parent.dispatchEvent(new window.parent.Event('leila-studio-ready'));
}
