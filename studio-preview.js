import {partWeight, partRotation, partPosition} from './studio-data.js?v=0.16';
import {captureObjects} from './studio-capture.js';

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
    overlay, stagePet, dogBondPoint, T, root, camera, scene, orbit, renderer, groups, parts, rigKeys, shepherd,
    updateCutaway, stageDance, stageCapoeira, stageBed, stageSofa,
    danceClips, capoeiraClips, restClips, bedCenter, sofaSeat, capoeiraCenter, furnitureSitTime, placementSurfaces
  } = runtime;
  const clips = new Map();
  function add(id, group, label, source, focus, sample) {
    clips.set(id, {id, group, label, duration: source.duration, fps: source.fps, focus, sample});
  }

  const pet = {duration: 12.5, fps: 30};
  add('dog/pet', '犬とのふれあい', '右手で犬を撫でる', pet, dogBondPoint, time => stagePet(time, -1));
  add('dog/pet-left', '犬とのふれあい', '左手で犬を撫でる', pet, dogBondPoint, time => stagePet(time, 1));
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
  const skeleton = new T.LineSegments(new T.BufferGeometry(),
    new T.LineBasicMaterial({color: 0xffcf82, depthTest: false}));
  const links = Object.values(groups).filter(joint => joint.parent !== root)
    .map(joint => [joint.parent, joint]);
  const skeletonPositions = new T.BufferAttribute(new Float32Array((links.length + 10) * 6), 3);
  skeleton.geometry.setAttribute('position', skeletonPositions);
  skeleton.renderOrder = 99;
  skeleton.frustumCulled = false;
  skeleton.visible = false;
  scene.add(skeleton);

  function updateSkeleton() {
    const position = new T.Vector3();
    let index = 0;
    function segment(from, to) {
      for (const joint of [from, to]) {
        joint.getWorldPosition(position);
        skeletonPositions.setXYZ(index++, position.x, position.y, position.z);
      }
    }
    for (const [from, to] of links) segment(from, to);
    const bones = shepherd.studioBones;
    if (bones) {
      segment(bones.body, bones.head);
      segment(bones.body, bones.tail);
      for (let i = 0; i < 4; i++) {
        segment(bones['upper' + i], bones['knee' + i]);
        segment(bones['knee' + i], bones['paw' + i]);
      }
    }
    skeleton.geometry.setDrawRange(0, index);
    skeletonPositions.needsUpdate = true;
  }
  const dogPosition = new T.Vector3();
  let clip, time = 0, selected = null, tool = 'move', cameraMode = true;
  let dirty = true, dogWasReady = false, overlayGeneration = -1, edits, drag;
  const emit = (name, detail) => {
    window.parent.dispatchEvent(new window.parent.CustomEvent('leila-studio-' + name, {detail}));
  };

  orbit.enableDamping = false;
  orbit.addEventListener('change', () => { dirty = true; });
  new ResizeObserver(() => { dirty = true; }).observe(canvas.parentElement);

  function view(direction) {
    if (!clip) return;
    if (clip.captured) sample();
    const center = clip.focus ?? root.position;
    orbit.target.copy(center);
    orbit.target.y = (clip.captured ? center.y : 0) + (clip.group === 'ベッド' ? .65 : .58);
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
    dirty = true;
  }

  function addCapture(recording) {
    const {motion, label, frames} = recording;
    const first = frames[0].time, last = frames.at(-1).time;
    const position = new T.Vector3(), rotation = new T.Quaternion();
    const captured = {id: motion, group: 'LABから取り込んだ動き', label,
      start: first, duration: Math.max(first + .001, last), fps: 15, captured: true,
      sample(at) {
        let i = frames.findIndex(frame => frame.time >= at);
        if (i < 0) i = frames.length - 1;
        const a = frames[Math.max(0, i - 1)], b = frames[i];
        const span = b.time - a.time;
        const weight = span > 0 ? T.MathUtils.clamp((at - a.time) / span, 0, 1) : 0;
        for (const [key, joint] of Object.entries(captureObjects(root, groups, shepherd))) {
          const from = a.pose[key] ?? b.pose[key], to = b.pose[key] ?? from;
          if (!from) continue;
          joint.position.fromArray(from).lerp(position.fromArray(to), weight);
          joint.quaternion.fromArray(from, 3).normalize().slerp(rotation.fromArray(to, 3).normalize(), weight);
        }
      }
    };
    if (clip?.id === motion) {
      clip = captured;
      dirty = true;
    }
    clips.set(motion, captured);
    return captured;
  }

  function sample() {
    overlay.restore();
    dog.position.copy(dogPosition);
    dog.rotation.y = -.55;
    clip.sample(time);
    if (shepherd.ready && !clip.captured && !clip.id.startsWith('dog/pet')) {
      shepherd.time = time;
      shepherd.pose(0, 0, null);
    }
    overlay.draw(edits, time);
  }

  let placement, placementPress;
  const floor = new T.Plane(new T.Vector3(0, 1, 0), 0);

  function open(id) {
    placement = placementPress = null;
    if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id);
    drag = null;
    overlay.restore();
    edits = null;
    clip = clips.get(id);
    if (!clip) return;
    selected = null;
    time = clip.start ?? 0;
    clip.sample(time);
    const center = clip.focus ?? root.position;
    const dogOffset = new T.Vector3(.72, 0, clip.group === 'ソファー' ? .72 : .30)
      .applyAxisAngle(new T.Vector3(0, 1, 0), root.rotation.y);
    dogPosition.copy(center).add(dogOffset).y = 0;
    view('front');
  }

  function selectedObject() { return selected && (overlay.part(selected) ?? overlay.target(selected)); }

  function setRay(event) {
    const bounds = canvas.getBoundingClientRect();
    camera.updateWorldMatrix(true, false);
    ray.setFromCamera(new T.Vector2(
      2 * (event.clientX - bounds.left) / bounds.width - 1,
      1 - 2 * (event.clientY - bounds.top) / bounds.height
    ), camera);
  }

  function partFor(object) {
    while (object) {
      if (object.userData.studioPart) return object.userData.studioPart;
      object = object.parent;
    }
    return null;
  }

  function visible(object) {
    while (object) {
      if (!object.visible) return false;
      object = object.parent;
    }
    return true;
  }

  function actorFor(hit) {
    if (hit.object !== shepherd.studioMesh) return rigKeys.get(hit.object.parent) ?? null;
    let key = 'dog', distance = .18 ** 2;
    for (const [name, bone] of Object.entries(shepherd.studioBones)) {
      const next = bone.getWorldPosition(new T.Vector3()).distanceToSquared(hit.point);
      if (next < distance) { distance = next; key = 'dog/' + name; }
    }
    return key;
  }

  function pick(event) {
    setRay(event);
    const candidates = [...parts, ...boneMarkers.filter(Boolean), ...overlay.pickables()];
    if (shepherd.studioMesh) candidates.push(shepherd.studioMesh);
    const hit = ray.intersectObjects(candidates, true).find(hit => visible(hit.object));
    return hit ? partFor(hit.object) ?? actorFor(hit) : null;
  }

  function place(event) {
    if (dirty) sample();
    scene.updateMatrixWorld(true);
    setRay(event);
    const excluded = new Set(placement);
    const candidates = [...parts, ...overlay.pickables(), ...placementSurfaces];
    if (shepherd.studioMesh) candidates.push(shepherd.studioMesh);
    const hit = ray.intersectObjects(candidates, true)
      .find(item => visible(item.object) && !excluded.has(partFor(item.object)));
    const point = hit?.point ?? ray.ray.intersectPlane(floor, new T.Vector3());
    if (!point || point.length() > 75) return;
    const parent = hit ? partFor(hit.object) ?? '' : '';
    const anchor = hit && !parent ? actorFor(hit) ?? 'world' : 'world';
    emit('place', {anchor, parent, point:point.toArray()});
  }

  let lockedPartDrag = null;
  canvas.addEventListener('pointerdown', event => {
    if (cameraMode || !clip || event.button !== 0 || drag) return;
    if (placement) {
      if (placementPress) return;
      placementPress = {id:event.pointerId, x:event.clientX, y:event.clientY};
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    // A selected whole-body target stays selected when dragging on its actor.
    if (lockedPartDrag) {
      // Drag the selected prop even if the finger lands on a child or just misses it.
      if (!overlay.part(lockedPartDrag)) return;
      selected = lockedPartDrag;
      setRay(event);
    } else {
      const hit = pick(event);
      if (!(selected === 'root' && hit && overlay.target(hit) && !hit.startsWith('dog')) &&
          !(selected === 'dog' && hit?.startsWith('dog'))) selected = hit;
      emit('selection', selected);
    }
    dirty = true;
    const object = selectedObject();
    if (!object) return;
    const part = overlay.part(selected);
    const plane = new T.Plane().setFromNormalAndCoplanarPoint(
      camera.getWorldDirection(new T.Vector3()), object.getWorldPosition(new T.Vector3())
    );
    const start = ray.ray.intersectPlane(plane, new T.Vector3());
    if (!start) return;
    const point = part ? part.parent.worldToLocal(start.clone()) : start;
    drag = {id: event.pointerId, key: selected, plane, point, x: event.clientX, y: event.clientY,
      inverse: root.getWorldQuaternion(new T.Quaternion()).invert(), part: Boolean(part)};
    canvas.setPointerCapture(event.pointerId);
    emit('edit-start', {target: selected, tool});
  });

  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    setRay(event);
    const point = ray.ray.intersectPlane(drag.plane, new T.Vector3());
    if (!point) return;
    if (drag.part) overlay.part(drag.key)?.parent.worldToLocal(point);
    const delta = point.sub(drag.point);
    if (!drag.part) delta.applyQuaternion(drag.inverse);
    const offset = tool === 'turn'
      ? [(event.clientY - drag.y) * .008, (event.clientX - drag.x) * .008, 0] : delta.toArray();
    emit('edit-change', offset.map(value => T.MathUtils.clamp(value, -2, 2)));
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, event => {
      if (placementPress?.id === event.pointerId) {
        const {x,y} = placementPress;
        placementPress = null;
        if (placement && type === 'pointerup' && Math.hypot(event.clientX - x, event.clientY - y) < 12) place(event);
        return;
      }
      if (drag?.id !== event.pointerId) return;
      drag = null;
      emit('edit-end', type === 'pointerup');
    });
  }

  let focusPart = false;
  const ghostMaterial = new T.MeshBasicMaterial({
    name: 'Studio preview surroundings',
    color: 0xa7b6c6, opacity: .13, transparent: true, depthWrite: false
  });
  const editorMeshes = new Set([marker, ...boneMarkers]);

  function renderFocus(part) {
    const unchanged = new Set();
    part.traverse(node => unchanged.add(node));
    const materials = new Map(), mirrors = [];
    scene.traverseVisible(node => {
      if (!node.isMesh || unchanged.has(node) || editorMeshes.has(node)) return;
      if (node.isReflector) {
        mirrors.push(node);
        node.visible = false;
        return;
      }
      const original = node.material;
      const fade = material => material?.visible && material.opacity > ghostMaterial.opacity ? ghostMaterial : material;
      materials.set(node, original);
      node.material = Array.isArray(original) ? original.map(fade) : fade(original);
    });
    try {
      renderer.render(scene, camera);
    } finally {
      for (const [node, material] of materials) node.material = material;
      for (const mirror of mirrors) mirror.visible = true;
    }
  }

  let rendering = true;
  renderer.setAnimationLoop(() => {
    if (!rendering) return;
    if (shepherd.ready !== dogWasReady || overlay.generation !== overlayGeneration) {
      dogWasReady = shepherd.ready;
      overlayGeneration = overlay.generation;
      emit('asset-state', overlay.failures);
      dirty = true;
    }
    if (!dirty || !clip) return;
    dirty = false;
    sample();
    const object = selectedObject();
    marker.visible = Boolean(object);
    if (object) {
      object.getWorldPosition(marker.position);
      if (selected === 'dog' || selected === 'root') marker.position.y += .45;
    }
    if (skeleton.visible) updateSkeleton();
    updateCutaway();
    const part = focusPart && overlay.part(selected);
    if (part) renderFocus(part);
    else renderer.render(scene, camera);
  });

  window.leilaStudioPreview = {
    catalog: [...clips.values()].map(({id, group, label, duration, fps}) => ({id, group, label, duration, fps})),
    anchors: Object.keys(groups),
    open, seek, view, addCapture,
    setPartFocus(value) { focusPart = value; dirty = true; },
    setRendering(active) { rendering = active; dirty = true; },
    setClip(value) { edits = value; dirty = true; },
    lockPartDrag(value) { lockedPartDrag = value; },
    setPlacement(excluded) {
      placement = excluded;
      placementPress = null;
    },
    partTransform(spec, anchor, parent, point) {
      if (!clip || !edits) return null;
      if (dirty) sample();
      const part = overlay.part(spec.id);
      const next = overlay.mount(parent) ?? overlay.target(anchor) ?? overlay.world;
      if (!part) return null;
      part.updateWorldMatrix(true, false);
      next.updateWorldMatrix(true, false);
      const matrix = next.matrixWorld.clone().invert().multiply(part.matrixWorld);
      const position = new T.Vector3(), rotation = new T.Quaternion(), scale = new T.Vector3();
      matrix.decompose(position, rotation, scale);
      if (point) next.worldToLocal(position.fromArray(point));
      position.addScaledVector(new T.Vector3().fromArray(spec.extension), -partWeight(spec, time));
      const activePosition = partPosition(spec, time);
      position.sub(new T.Vector3().fromArray(activePosition).sub(new T.Vector3().fromArray(spec.position)));
      const currentRotation = partRotation(spec, time);
      const rotationOffset = currentRotation.map((value, axis) => value - spec.rotation[axis]);
      const baseRotation = new T.Euler().setFromQuaternion(rotation).toArray().slice(0, 3)
        .map((value, axis) => T.MathUtils.euclideanModulo(value - rotationOffset[axis] + Math.PI, 2 * Math.PI) - Math.PI);
      return {
        position: position.toArray(),
        rotation: baseRotation,
        scale: scale.toArray().map(value => Math.max(.001, value))
      };
    },
    select(key) { selected = key; dirty = true; },
    setTool(value) { tool = value; },
    cameraMode(value) { orbit.enabled = cameraMode = value; },
    bones(visible) {
      for (const dot of boneMarkers) if (dot) dot.visible = visible;
      skeleton.visible = visible;
      dirty = true;
    }
  };
  window.parent.dispatchEvent(new window.parent.Event('leila-studio-ready'));
}
