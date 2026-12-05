import {editWeight, partWeight, partRotation, partPosition, latestHeldEdits} from './studio-data.js?v=0.15';

// Both players apply this layer after the original animation has posed the models.
export function createStudioOverlay({T, root, groups, parts, rigKeys, shepherd, scene, GLTFLoader, reachHand, solveLeg}) {
  const objects = new Map(), failures = new Set();
  const world = new T.Group();
  world.name = 'LEILA STUDIO';
  scene.add(world);
  const originals = new Map(), visibility = new Map();
  const position = new T.Vector3(), offset = new T.Vector3(), rotation = new T.Quaternion();
  const vertical = new T.Vector3(0, 1, 0);
  const manager = new T.LoadingManager();
  manager.setURLModifier(url => {
    if (url.startsWith('blob:') || url.startsWith('data:')) return url;
    throw new Error('GLBの画像やバッファはファイル内に含めてください。');
  });
  const loader = new GLTFLoader(manager);
  let active, generation = 0;

  function remember(object) {
    if (!originals.has(object)) originals.set(object, [object.position.clone(), object.quaternion.clone()]);
  }

  function restore() {
    for (const [object, [p, q]] of originals) {
      object.position.copy(p);
      object.quaternion.copy(q);
    }
    for (const [mesh, visible] of visibility) mesh.visible = visible;
    originals.clear();
    visibility.clear();
  }

  function target(key) {
    if (key === 'root') return root;
    if (key === 'dog') return shepherd.object;
    if (key.startsWith('dog/')) return shepherd.studioBones?.[key.slice(4)];
    return Object.hasOwn(groups, key) ? groups[key] : null;
  }

  // Shepherd's mesh uses flat skin bones. Solve the paw triangle in model space
  // and update all three bones together before rendering the skinned mesh.
  function moveDogLimb(limb, delta) {
    const [, kind, index] = limb;
    const hip = target('dog/upper' + index);
    const knee = target('dog/knee' + index);
    const paw = target('dog/paw' + index);
    if (!hip || !knee || !paw) return;
    const parent = hip.parent;
    const goal = paw.position.clone();
    const bend = knee.position.clone().sub(hip.position);
    const worldDelta = delta.clone().applyQuaternion(root.getWorldQuaternion(rotation));
    const localDelta = parent.worldToLocal(parent.getWorldPosition(position).add(worldDelta));
    if (kind === 'paw') goal.add(localDelta);
    else if (kind === 'knee') bend.add(localDelta);
    const first = knee.position.clone().sub(hip.position);
    if (kind === 'upper') hip.position.add(localDelta);
    const second = paw.position.clone().sub(knee.position);
    const upper = first.length(), lower = second.length();
    const axis = goal.sub(hip.position);
    if (Math.min(upper, lower, axis.length()) < .002) return;
    const length = T.MathUtils.clamp(axis.length(), Math.abs(upper - lower) + .001, upper + lower - .001);
    axis.normalize();
    bend.addScaledVector(axis, -bend.dot(axis));
    if (bend.lengthSq() < .000001) {
      bend.set(0, 0, index < 2 ? -1 : 1);
      bend.addScaledVector(axis, -bend.dot(axis));
    }
    bend.normalize();
    const along = (upper ** 2 - lower ** 2 + length ** 2) / (2 * length);
    const middle = bend.multiplyScalar(Math.sqrt(Math.max(0, upper ** 2 - along ** 2))).addScaledVector(axis, along);
    const end = axis.multiplyScalar(length);
    hip.quaternion.premultiply(rotation.setFromUnitVectors(first.normalize(), middle.clone().normalize()));
    knee.quaternion.premultiply(rotation.setFromUnitVectors(second.normalize(), end.clone().sub(middle).normalize()));
    knee.position.copy(hip.position).add(middle);
    paw.position.copy(hip.position).add(end);
  }

  function applyPose(edits, time) {
    const totals = new Map();
    const held = latestHeldEdits(edits, time);
    for (const edit of edits) {
      const id = edit.target + ':' + edit.tool;
      const weight = edit.hold ? Number(held.get(id) === edit) : editWeight(edit, time);
      if (!weight) continue;
      if (!totals.has(id)) totals.set(id, {...edit, delta: new T.Vector3()});
      totals.get(id).delta.addScaledVector(offset.fromArray(edit.offset), weight);
    }
    const ordered = [...totals.values()].sort((a, b) =>
      Number(['root', 'dog'].includes(b.target)) - Number(['root', 'dog'].includes(a.target)) ||
      Number(b.tool === 'turn') - Number(a.tool === 'turn'));
    for (const edit of ordered) {
      const joint = target(edit.target);
      if (!joint || !edit.delta.lengthSq()) continue;
      const dogLimb = /^dog\/(upper|knee|paw)([0-3])$/.exec(edit.target);
      if (edit.tool === 'move' && dogLimb) {
        for (const key of ['upper', 'knee', 'paw']) remember(target('dog/' + key + dogLimb[2]));
        moveDogLimb(dogLimb, edit.delta);
        continue;
      }
      const limb = /^(hand|fore|elbow|upper|foot|shin|knee|thigh)([PN])$/.exec(edit.target);
      if (edit.tool === 'move' && limb) {
        const [, type, side] = limb;
        const arm = ['hand', 'fore', 'elbow', 'upper'].includes(type);
        const keys = arm ? ['upper', 'elbow', 'fore', 'hand'] : ['thigh', 'knee', 'shin', 'foot'];
        const [upper, middle, , end] = keys.map(key => groups[key + side]);
        for (const key of keys) remember(groups[key + side]);
        const endPosition = end.getWorldPosition(new T.Vector3());
        const endRotation = end.getWorldQuaternion(new T.Quaternion());
        const frame = root.getWorldQuaternion(new T.Quaternion());
        const delta = edit.delta.clone().applyQuaternion(frame);
        const bend = middle.getWorldPosition(new T.Vector3()).sub(upper.getWorldPosition(position));
        if (type === 'hand' || type === 'foot') endPosition.add(delta);
        else bend.add(delta);
        if (arm) {
          bend.applyQuaternion(groups.chest.getWorldQuaternion(rotation).invert());
          reachHand(side, endPosition, endRotation, 1, false, bend, true);
        } else {
          const kneeHeading = Math.hypot(bend.x, bend.z) > .005 ? Math.atan2(bend.x, bend.z) : root.rotation.y;
          const hip = upper.getWorldPosition(new T.Vector3());
          const ray = endPosition.sub(hip);
          if (ray.lengthSq() < .000001) ray.copy(bend).negate();
          const minReach = Math.abs(middle.position.length() - end.position.length()) + .002;
          endPosition.copy(ray.setLength(Math.max(minReach, ray.length())).add(hip));
          solveLeg(side, endPosition, root.rotation.y, 0, kneeHeading);
          end.quaternion.copy(end.parent.getWorldQuaternion(rotation).invert().multiply(endRotation));
        }
      } else {
        remember(joint);
        if (edit.tool === 'turn') {
          const euler = new T.Euler(...edit.delta.toArray(), 'YXZ');
          joint.quaternion.multiply(rotation.setFromEuler(euler));
        } else {
          const worldDelta = edit.delta.clone().applyQuaternion(root.getWorldQuaternion(rotation));
          const origin = joint.getWorldPosition(position);
          joint.position.copy(joint.parent.worldToLocal(origin.add(worldDelta)));
        }
      }
    }
  }

  function release(object) {
    object.removeFromParent();
    const disposed = new Set();
    object.traverse(node => {
      for (const item of [node.geometry, ...[node.material].flat()]) {
        if (!item || disposed.has(item)) continue;
        disposed.add(item);
        for (const value of Object.values(item)) {
          if (value?.isTexture && !disposed.has(value)) {
            disposed.add(value);
            value.dispose();
            value.image?.close?.();
          }
        }
        item.dispose?.();
      }
    });
  }

  function releasePart(entry) {
    for (const child of [...entry.attachment.children]) world.add(child);
    release(entry.group);
  }

  function createPart(p) {
    const group = new T.Group(), pivot = new T.Group(), model = new T.Group(), attachment = new T.Group();
    group.userData.studioPart = p.id;
    group.add(pivot);
    pivot.add(model);
    model.add(attachment);
    world.add(group);
    const entry = {group, pivot, model, attachment, shape: p.shape, data: p.data, materials: []};
    const register = object => {
      model.add(object);
      object.traverse(node => {
        if (!node.isMesh) return;
        for (const material of [node.material].flat()) {
          entry.materials.push({material, color: material.color?.clone(), opacity: material.opacity,
            transparent: material.transparent, depthWrite: material.depthWrite,
            emissive: material.emissive?.clone(), intensity: material.emissiveIntensity});
        }
      });
      entry.style = '';
      generation++;
    };
    if (p.shape === 'group') return entry;
    if (p.shape === 'glb') {
      fetch(p.data).then(response => response.arrayBuffer()).then(data => loader.parseAsync(data, ''))
        .then(asset => {
          if (objects.get(p.id) === entry) register(asset.scene);
          else release(asset.scene);
        }).catch(error => {
          if (objects.get(p.id) === entry) {
            failures.add(p.id);
            generation++;
            console.warn('LEILA STUDIO GLB:', error);
          }
        });
    } else {
      let geometry;
      switch (p.shape) {
        case 'sphere': geometry = new T.SphereGeometry(.5, 24, 16); break;
        case 'cylinder': geometry = new T.CylinderGeometry(.5, .5, 1, 24); break;
        case 'cone': geometry = new T.ConeGeometry(.5, 1, 24); break;
        case 'ring': geometry = new T.TorusGeometry(.38, .12, 12, 32); break;
        case 'prism': geometry = new T.CylinderGeometry(.5, .5, 1, 3); break;
        default: geometry = new T.BoxGeometry(1, 1, 1);
      }
      register(new T.Mesh(geometry, new T.MeshStandardMaterial()));
    }
    return entry;
  }

  function applyParts(specs, time) {
    const ids = new Set(specs.map(p => p.id));
    for (const [id, entry] of objects) {
      if (ids.has(id)) continue;
      releasePart(entry);
      objects.delete(id);
      failures.delete(id);
    }
    for (const p of specs) {
      const entry = objects.get(p.id);
      if (entry?.shape === p.shape && entry.data === p.data) continue;
      if (entry) releasePart(entry);
      failures.delete(p.id);
      objects.set(p.id, createPart(p));
    }
    for (const p of specs) {
      const entry = objects.get(p.id);
      const {group, pivot, model} = entry;
      const parent = objects.get(p.parent)?.attachment ?? target(p.anchor) ?? world;
      if (group.parent !== parent) parent.add(group);
      group.visible = p.visible && time >= p.start && time <= p.end;
      const deployment = partWeight(p, time);
      group.position.fromArray(partPosition(p, time)).addScaledVector(offset.fromArray(p.extension), deployment);
      group.scale.fromArray(p.scale);
      group.rotation.fromArray(partRotation(p, time));
      pivot.position.fromArray(p.pivot);
      model.position.copy(pivot.position).negate();
      pivot.rotation.set(...p.deploy.map(angle => angle * deployment));
      const style = [p.color, p.opacity, p.glow].join('/');
      if (entry.style !== style) {
        const tint = new T.Color(p.color);
        for (const base of entry.materials) {
          const {material} = base;
          material.color?.copy(base.color).multiply(tint);
          material.opacity = base.opacity * p.opacity;
          material.transparent = base.transparent || material.opacity < 1;
          material.depthWrite = base.depthWrite && material.opacity === 1;
          if (material.emissive) {
            material.emissive.copy(base.emissive).lerp(tint, Math.min(1, p.glow));
            material.emissiveIntensity = p.glow || base.intensity;
          }
          material.needsUpdate = true;
        }
        entry.style = style;
      }
    }
  }

  function draw(clip, time) {
    if (clip) {
      applyPose(clip.edits, time);
      const hidden = new Set(clip.hidden);
      if (hidden.size) for (const mesh of parts) {
        if (!hidden.has(rigKeys.get(mesh.parent))) continue;
        visibility.set(mesh, mesh.visible);
        mesh.visible = false;
      }
    }
    if (clip || active) applyParts(clip?.parts ?? [], time);
    active = clip;
  }

  return {
    draw, restore, target, world,
    part(id) { return objects.get(id)?.group; },
    mount(id) { return objects.get(id)?.attachment; },
    pickables() { return [...objects.values()].map(entry => entry.group).filter(group => group.visible); },
    get generation() { return generation; },
    get failures() { return [...failures]; }
  };
}
