// This schema is shared by the editor, exported backups and the game.
export const emptyProject = () => ({version: 1, clips: {}, library: []});
const vector = (value, limit = 100) => Array.isArray(value) && value.length === 3 &&
  value.every(n => Number.isFinite(n) && Math.abs(n) <= limit);
const number = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const name = value => typeof value === 'string' && /^[\w/-]{1,80}$/.test(value) &&
  !value.split('/').some(key => ['constructor', '__proto__', 'prototype'].includes(key));
const clipName = value => typeof value === 'string' && /^(dance\/\d{2}|capoeira\/[A-Za-z0-9 ]+|bed\/(lounge|sleep|sleepAlternate)|sofa\/(sit|seated)|dog\/pet(?:-left)?|live\/[\w-]+(?:\/[\w-]+)*)$/.test(value);
const color = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const glb = /^data:model\/gltf-binary;base64,[A-Za-z0-9+/]+={0,2}$/;

function validPartKeys(turns, allowGlide = false) {
  return turns === undefined || (Array.isArray(turns) && turns.length <= 2400 &&
    turns.every((key,i) => key && number(key.time, 0, 3600) && vector(key.offset) &&
      (key.glide === undefined || (allowGlide && typeof key.glide === 'boolean')) &&
      (i === 0 || key.time > turns[i - 1].time)));
}

export const partTurnTime = time => Math.round(time * 10000) / 10000;

function keyAt(keys, time) {
  time = partTurnTime(time);
  if (keys) for (let i = keys.length - 1; i >= 0; i--) {
    if (keys[i].time <= time) return keys[i];
  }
  return null;
}

function samplePartTrack(part, property, track, time) {
  const key = keyAt(part[track], time);
  return key ? part[property].map((value,axis) => value + key.offset[axis]) : part[property];
}
export const partRotation = (part, time) => samplePartTrack(part, 'rotation', 'turns', time);
export function partPosition(part, time) {
  const frame = partTurnTime(time);
  const a = keyAt(part.moves, frame);
  if (!a) return part.position;
  const b = part.moves[part.moves.indexOf(a) + 1];
  const f = b?.glide ? (frame - a.time) / (b.time - a.time) : 0;
  return part.position.map((v, i) => v + a.offset[i] + (f ? (b.offset[i] - a.offset[i]) * f : 0));
}

// The destination key opts in to interpolation. Old switches remain hard cuts.
export function placeMoveSpan(part, start, from, end, to) {
  start = partTurnTime(start);
  end = partTurnTime(end);
  if (start >= end) return false;
  const keys = part.moves ?? [];
  const afterOrAt = keys.find(k => k.time >= start);
  const before = keys.filter(k => k.time < start);
  const after = keys.filter(k => k.time > end);
  const entry = p => addDelta(p, part.position.map(x => -x), 100);
  if (afterOrAt?.glide && before.length) {
    before.push({time:start, offset:entry(from), glide:true});
  } else {
    before.push({time:start, offset:entry(from)});
  }
  part.moves = [...before, {time:end, offset:entry(to), glide:true}, ...after];
  return true;
}

function addDelta(source, delta, limit) {
  return source.map((value,axis) => Math.max(-limit, Math.min(limit, value + delta[axis])));
}

function adjustPartTrack(part, property, track, delta, time) {
  if (time === null) {
    part[property] = addDelta(part[property], delta, 100);
    return;
  }
  const frame = partTurnTime(time);
  const last = keyAt(part[track], frame);
  const original = track === 'moves' ? partPosition(part, frame).map((v, i) => v - part.position[i]) : last?.offset ?? [0,0,0];
  const offset = addDelta(original, delta, 100);
  if (last?.time === frame) {
    last.offset = offset;
  } else {
    part[track] ??= [];
    const index = part[track].findIndex(key => key.time > frame);
    const glide = track === 'moves' && last && part[track][index]?.glide;
    part[track].splice(index < 0 ? part[track].length : index, 0, {time:frame, offset, ...(glide ? {glide:true} : {})});
  }
}
export const adjustPartRotation = (part, delta, time = null) =>
  adjustPartTrack(part, 'rotation', 'turns', delta, time);
export const adjustPartPosition = (part, delta, time = null) =>
  adjustPartTrack(part, 'position', 'moves', delta, time);

export function latestHeldEdits(edits, time) {
  const active = new Map();
  const frame = partTurnTime(time);
  for (const edit of edits) {
    if (!edit.hold || edit.start > frame) continue;
    const key = edit.target + ':' + edit.tool;
    if (!active.has(key) || active.get(key).start <= edit.start) active.set(key, edit);
  }
  return active;
}

export function addPoseEdit(edits, target, tool, delta, range) {
  const previous = edits.find(edit => edit.target === target && edit.tool === tool &&
    Boolean(edit.hold) === Boolean(range.hold) &&
    edit.start === range.start && edit.end === range.end && edit.fade === range.fade);
  if (previous) {
    previous.offset = addDelta(previous.offset, delta, 10);
    return;
  }
  const last = range.hold && latestHeldEdits(edits, range.start).get(target + ':' + tool);
  edits.push({target, tool, ...range, offset:addDelta(last?.offset ?? [0,0,0], delta, 10)});
}

function validPart(p) {
  return p && name(p.id) && typeof p.label === 'string' && p.label.length <= 80 &&
    ['box', 'sphere', 'cylinder', 'cone', 'ring', 'prism', 'group', 'glb'].includes(p.shape) &&
    (p.shape !== 'glb' || (typeof p.data === 'string' && p.data.length <= 28_000_000 && glb.test(p.data))) &&
    name(p.anchor) && (p.parent === '' || name(p.parent)) &&
    vector(p.position) && vector(p.rotation) && validPartKeys(p.turns) && validPartKeys(p.moves, true) && vector(p.scale) && p.scale.every(n => n >= .001) &&
    vector(p.pivot) && vector(p.deploy) && vector(p.extension) && color(p.color) &&
    number(p.opacity, 0, 1) && number(p.glow, 0, 5) && typeof p.visible === 'boolean' &&
    number(p.start, 0, 3600) && number(p.end, p.start, 3600) && number(p.open, 0, 3600) &&
    number(p.close, p.open, 3600) && number(p.fade, 0, 30);
}

function validParts(parts) {
  if (!Array.isArray(parts) || parts.length > 80 || !parts.every(validPart)) return false;
  const byId = new Map(parts.map(p => [p.id, p]));
  if (byId.size !== parts.length) return false;
  return parts.every(part => {
    const seen = new Set([part.id]);
    while (part.parent) {
      if (seen.has(part.parent) || !byId.has(part.parent)) return false;
      seen.add(part.parent);
      part = byId.get(part.parent);
    }
    return true;
  });
}

export function validateProject(project) {
  if (project?.version !== 1 || !project.clips || typeof project.clips !== 'object' ||
    Array.isArray(project.clips) || !validParts(project.library)) throw new Error('LEILA STUDIOの保存形式を確認してください。');
  for (const [id, clip] of Object.entries(project.clips)) {
    if (!clipName(id) || !clip || !number(clip.speed, .25, 2) || !validParts(clip.parts) ||
      !Array.isArray(clip.hidden) || clip.hidden.length > 150 || !clip.hidden.every(name) ||
      !Array.isArray(clip.edits) || clip.edits.length > 1500 ||
      !clip.edits.every(e => e && name(e.target) && ['move', 'turn'].includes(e.tool) &&
        vector(e.offset, 10) && number(e.start, 0, 3600) && number(e.end, e.start, 3600) &&
        number(e.fade, 0, 30) && (e.hold === undefined || e.hold === true))) throw new Error('モーションの設定に読み込めない値があります。');
  }
  return project;
}

export const emptyClip = () => ({speed: 1, edits: [], parts: [], hidden: []});

export function newPart(shape, label, end, anchor = 'world', data) {
  return {
    id: 'part-' + crypto.randomUUID(), label, shape, data, anchor, parent: '',
    position: [0, .12, .08], rotation: [0, 0, 0],
    scale: ['glb', 'group'].includes(shape) ? [1, 1, 1] : [.12, .12, .12], pivot: [0, 0, 0],
    deploy: [0, 0, 0], extension: [0, 0, 0], color: '#89cbbf',
    opacity: 1, glow: 0, visible: true, start: 0, end, open: 0, close: end, fade: .25
  };
}

export function partTree(parts, root) {
  const result = [root];
  for (let index = 0; index < result.length; index++) {
    result.push(...parts.filter(part => part.parent === result[index].id));
  }
  return result;
}

export function copyPartTree(parts, root) {
  const tree = partTree(parts, root);
  const ids = new Map(tree.map(part => [part.id, 'part-' + crypto.randomUUID()]));
  return tree.map(part => ({
    ...structuredClone(part), id: ids.get(part.id), parent: ids.get(part.parent) ?? ''
  }));
}

const smooth = n => { n = Math.min(1, Math.max(0, n)); return n * n * (3 - 2 * n); };

export function editWeight(edit, time) {
  if (time < edit.start) return edit.fade ? smooth(1 - (edit.start - time) / edit.fade) : 0;
  if (time > edit.end) return edit.fade ? smooth(1 - (time - edit.end) / edit.fade) : 0;
  return 1;
}

export function partWeight(part, time) {
  if (time < part.open || time > part.close) return 0;
  const fade = Math.min(part.fade, (part.close - part.open) / 2);
  if (!fade) return 1;
  return smooth(Math.min((time - part.open) / fade, (part.close - time) / fade));
}

let database;
function openDatabase() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('leila-studio', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('projects');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { database = undefined; reject(request.error); };
    request.onblocked = () => reject(new Error('保存を開けません。'));
  });
  return database;
}

async function storage(mode, operation) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('projects', mode);
    const request = operation(transaction.objectStore('projects'));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
  });
}

export async function loadStudio(key = 'draft') {
  const project = await storage('readonly', store => store.get(key));
  return project ? validateProject(project) : null;
}

export async function saveStudio(project, key = 'draft') {
  validateProject(project);
  await storage('readwrite', store => store.put(project, key));
}
