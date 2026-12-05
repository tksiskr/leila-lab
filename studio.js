import {captureKey, loadCapture} from './studio-capture.js?v=0.5';
import {emptyProject, emptyClip, loadStudio, saveStudio, validateProject, newPart, partTree, copyPartTree, partRotation, partTurnTime, adjustPartRotation, partPosition, adjustPartPosition, addPoseEdit, placeMoveSpan} from './studio-data.js?v=0.16';

const el = id => document.getElementById(id);
const launch = new URLSearchParams(location.search);
const embedded = launch.get('embedded') === '1' && window.parent !== window;
const captureToken = launch.get('capture');
let recording = loadCapture(captureToken);
const frame = el('preview');
const status = el('status');
const timeline = el('time');
const playButton = el('play');
const fullscreen = el('fullscreen');
const names = {
  pelvis: '骨盤', abdomen: 'お腹', chest: '胸', neck: '首', head: '頭',
  upper: '上腕', shoulder: '肩', elbow: '肘', fore: '前腕', hand: '手',
  thigh: '太もも', knee: '膝', shin: 'すね', foot: '足', dog: '犬'
};

let preview, current, placing = false, focusingPart = false, position = 0, playing = false, previousTime = null, animation = 0;
let loadingTimer, pathMove;
let project = emptyProject(), selected = '', tool = 'move', comparing = false, drag;
let rangeStart = 0, rangeEnd = 0, draftWrite = Promise.resolve(), draftRevision = 0;
let embeddedActive = true, appliedWrite = Promise.resolve(), nudgeHold;
if (embedded) {
  window.leilaStudioHost = {
    flush() {
      finishNudge();
      return Promise.all([draftWrite, appliedWrite]);
    },
    setActive(active) {
      embeddedActive = active;
      if (!active) { stopFrameHold(); pause(); }
      preview?.setRendering(active);
      if (active) updateCapture();
    }
  };
}
const past = [], future = [];
const getClip = () => project.clips[current?.id] ?? emptyClip();
const message = text => { el('save-status').textContent = text; };

function label(key) {
  if (key === 'root') return 'レイラ全体';
  if (key === 'dog') return '犬全体';
  if (key.startsWith('dog/')) {
    const part = key.slice(4);
    const paw = /^(upper|knee|paw)([0-3])$/.exec(part);
    if (paw) return '犬・' + ['右前', '左前', '右後ろ', '左後ろ'][paw[2]] +
      ({upper: '脚の付け根', knee: '脚の関節', paw: '足先'})[paw[1]];
    return '犬・' + ({head: '頭', body: '胴', tail: 'しっぽ'})[part];
  }
  const side = key.match(/[PN]$/)?.[0];
  const name = names[side ? key.slice(0, -1) : key];
  return name ? (side === 'P' ? '左' : side === 'N' ? '右' : '') + name : key;
}

function keepDraft() {
  const snapshot = project;
  const revision = ++draftRevision;
  draftWrite = draftWrite.catch(() => {}).then(() => saveStudio(snapshot)).then(() => {
    if (revision === draftRevision) message('自動保存しました。');
  }).catch(error => {
    if (revision === draftRevision) message('自動保存できません。ファイルに書き出してください。' + error.message);
  });
  return draftWrite;
}

function commit(next) {
  try { validateProject(next); }
  catch (error) { message(error.message); return; }
  pathMove = null;
  past.push(project);
  if (past.length > 35) past.shift();
  future.length = 0;
  project = next;
  refreshEdit();
  keepDraft();
}

function revise(fn) {
  finishNudge();
  if (drag) return;
  const next = structuredClone(project);
  const clip = next.clips[current.id] ??= emptyClip();
  fn(clip, next);
  commit(next);
}

function workingRange() {
  if (el('scope').value === 'hold') return {start:partTurnTime(position), end:3600, fade:0, hold:true};
  if (el('scope').value === 'all') return current.captured ? {start: 0, end: 3599, fade: 0} :
    {start: 0, end: current.duration, fade: 0};
  if (el('scope').value === 'range') return {
    start: Math.min(rangeStart, rangeEnd), end: Math.max(rangeStart, rangeEnd), fade: .3
  };
  return {start: position, end: position, fade: .45};
}

function addOffset(next, target, kind, offset, range) {
  const clip = next.clips[current.id] ??= emptyClip();
  addPoseEdit(clip.edits, target, kind, offset, range);
}

function setPartFocus(enabled) {
  focusingPart = enabled;
  el('part-focus').setAttribute('aria-pressed', String(enabled));
  preview.setPartFocus(enabled);
}

el('part-focus').onclick = () => setPartFocus(!focusingPart);

function setSelection(key) {
  if (pathMove && key !== pathMove.target) cancelPathMove();
  finishNudge();
  if (placing) setPlacement(false);
  selected = key ?? '';
  preview.select(selected);
  updateSelection();
}

const pickerRefresh = new Map();

function options(select, rows, value) {
  select.replaceChildren(...rows.map(([id, name]) => new Option(name, id)));
  select.value = value;
  pickerRefresh.get(select)?.();
}

function partOf(clip = getClip()) { return clip.parts.find(part => part.id === selected); }

function propOptions(parts) {
  function list(parent, depth) {
    return parts.filter(part => part.parent === parent).flatMap(part => [
      [part.id, '　'.repeat(depth) + part.label], ...list(part.id, depth + 1)
    ]);
  }
  return list('', 0);
}

function groupList() {
  return [...preview.anchors, 'dog/body', 'dog/head', 'dog/tail',
    ...Array.from({length: 4}, (_, i) => ['upper', 'knee', 'paw'].map(key => 'dog/' + key + i)).flat()];
}

function updateSelection() {
  if (!current) return;
  updatePathControls();
  const clip = getClip(), part = partOf(clip);
  if (selected.startsWith('part-') && !part) {
    if (placing) setPlacement(false);
    selected = '';
    preview.select('');
  }
  el('selection').textContent = selected ? part?.label ?? label(selected) : '選択なし';
  el('body-target').value = groupList().includes(selected) ? selected : '';
  pickerRefresh.get(el('body-target'))?.();
  el('reset-target').disabled = !clip.edits.some(edit => edit.target === selected);
  for (const button of el('nudges').querySelectorAll('button')) button.disabled = !selected || comparing;
  el('mesh-visible').disabled = !preview.anchors.includes(selected) || comparing;
  el('mesh-visible').textContent = clip.hidden.includes(selected) ? '選んだ装甲を表示' : '選んだ装甲を隠す';
  options(el('part-list'), [['', '選択なし'], ...propOptions(clip.parts)], part?.id ?? '');
  el('part-controls-selected').hidden = !part;
  el('delete-part').disabled = !part;
  el('part-focus').disabled = comparing;
  el('delete-part').textContent = part?.shape === 'group' ? '小道具を外す' : '外す';
  if (!part) {
    if (focusingPart) setPartFocus(false);
    setTransformPopup(false);
    return;
  }
  el('transform-target').textContent = part.label;
  keepTransformOnScreen();
  options(el('anchor'), [['world', 'その場に置く'], ['root', 'レイラ全体'], ['dog', '犬全体'],
    ...groupList().map(key => [key, label(key)])], part.anchor);
  const descendants = new Set(partTree(clip.parts, part).map(p => p.id));
  options(el('parent-part'), [['', 'なし'], ...clip.parts.filter(p => !descendants.has(p.id))
    .map(p => [p.id, p.label])], part.parent);
  renderPartSize(part);
  renderPartFields(part);
  updatePartTurns();
}

function refreshEdit() {
  if (!current) return;
  const clip = getClip();
  preview.setClip(comparing ? null : (pathMove ? pathDraft() : clip));
  el('motion-speed').value = String(clip.speed);
  el('motion-speed').disabled = Boolean(current.captured);
  el('undo').disabled = !past.length;
  el('redo').disabled = !future.length;
  el('reset-clip').disabled = !Object.hasOwn(project.clips, current.id);
  const roots = project.library.filter(part => !part.parent);
  const selectedLibrary = el('library').value;
  const library = roots.some(part => part.id === selectedLibrary) ? selectedLibrary : roots.at(-1)?.id ?? '';
  options(el('library'), [['', '選択なし'], ...roots.map(p => [p.id, p.label])], library);
  updateLibraryButtons();
  updateSelection();
}

function updateLibraryButtons() {
  el('reuse-part').disabled = el('delete-library').disabled = !el('library').value;
}

function setCompare(enabled) {
  finishNudge();
  if (enabled) pathMove = null;
  comparing = enabled;
  el('compare').setAttribute('aria-pressed', String(enabled));
  el('compare').textContent = enabled ? '修正後を見る' : '修正前を見る';
  if (enabled) setCameraMode(true);
  refreshEdit();
}

function seek(time) {
  const next = Math.max(current.start ?? 0, Math.min(current.duration, time));
  if (pathMove && partTurnTime(next) !== partTurnTime(position)) {
    pathMove.to = null;
  }
  position = next;
  if (pathMove) preview.setClip(pathDraft());
  preview.seek(position);
  updateTimeline();
}

function updateTimeline() {
  timeline.value = position;
  updatePathControls();
  updatePartTurns();
  el('timecode').textContent = position.toFixed(2) + ' / ' + current.duration.toFixed(2) + ' 秒';
}

function pause() {
  playing = false;
  previousTime = null;
  cancelAnimationFrame(animation);
  playButton.textContent = '再生';
}

function tick(now) {
  if (!playing) return;
  if (previousTime !== null) {
    const elapsed = Math.min(.1, (now - previousTime) / 1000) * Number(el('speed').value) * (comparing ? 1 : getClip().speed);
    const next = position + elapsed;
    if (next >= current.duration && el('loop').getAttribute('aria-pressed') === 'true') {
      const start = current.start ?? 0;
      seek(start + (next - start) % (current.duration - start));
    } else {
      seek(next);
      if (position >= current.duration) {
        pause();
        return;
      }
    }
  }
  previousTime = now;
  animation = requestAnimationFrame(tick);
}

function open(id) {
  stopFrameHold();
  finishNudge();
  pathMove = null;
  pause();
  if (placing) setPlacement(false);
  drag = null;
  current = catalog.find(clip => clip.id === id);
  preview.open(id);
  timeline.min = current.start ?? 0;
  timeline.max = current.duration;
  updateCaptureNote();
  selected = '';
  position = rangeStart = current.start ?? 0;
  rangeEnd = current.duration;
  updateRange();
  updateTimeline();
  setCompare(false);
}

function updateCaptureNote() {
  const note = el('capture-note');
  note.hidden = !current?.captured;
  note.textContent = recording?.complete !== false
    ? 'この回の記録は終了しました。修正はLABで同じ条件の行動が発動したときに反映されます。'
    : embedded
      ? '続きを撮るには「LABに戻る」を押し、行動が終わってから「編集に戻る」を押してください。'
      : 'LABから追加の姿勢を受信できます。動きが止まっていたら、LABのタブに戻って行動が終わるまで待ってください。';
}

function updateCapture() {
  if (!catalog || !captureToken) return;
  const latest = loadCapture(captureToken);
  if (!latest || latest.motion !== recording?.motion) return;
  recording = latest;
  const updated = preview.addCapture(latest);
  catalog = catalog.map(item => item.id === updated.id ? updated : item);
  if (current?.id !== updated.id) return;
  const endFollowed = Math.abs(rangeEnd - current.duration) < .001;
  current = updated;
  timeline.max = current.duration;
  if (endFollowed) rangeEnd = current.duration;
  updateTimeline();
  updateRange();
  updateCaptureNote();
}

let catalog;
window.addEventListener('storage', event => {
  if (event.key === captureKey) updateCapture();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) updateCapture();
});

window.addEventListener('leila-studio-ready', async () => {
  preview = frame.contentWindow.leilaStudioPreview;
  if (!preview) return;
  clearTimeout(loadingTimer);
  preview.setRendering(embeddedActive);
  recording = loadCapture(captureToken) ?? recording;
  const captured = recording && preview.addCapture(recording);
  catalog = captured ? [captured, ...preview.catalog] : preview.catalog;
  if (!catalog.length) {
    status.textContent = 'モーション素材が見つかりません。更新して再試行してください。';
    return;
  }
  const categories = new Map();
  for (const clip of catalog) {
    if (!categories.has(clip.group)) {
      const category = document.createElement('optgroup');
      category.label = clip.group;
      categories.set(clip.group, category);
      el('motion').append(category);
    }
    categories.get(clip.group).append(new Option(clip.label, clip.id));
  }
  options(el('body-target'), [['', '部位を選ぶ'], ...groupList().map(key => [key, label(key)])], '');
  try {
    project = await loadStudio() ?? emptyProject();
    if (await loadStudio('applied')) message('この端末の通常版に保存済みの修正があります。');
  } catch (error) { message('自動保存を読み込めません。' + error.message); }
  const requested = launch.get('motion');
  const inherited = catalog.find(clip => clip.id === requested);
  open(inherited?.id ?? preview.catalog.find(clip => clip.id === 'dog/pet')?.id ?? preview.catalog[0].id);
  if (inherited) {
    const time = Number(launch.get('time'));
    if (Number.isFinite(time)) seek(time);
    if (inherited.captured) preview.view('front');
    setCameraMode(false);
  }
  el('motion').value = current.id;
  pickerRefresh.get(el('motion'))?.();
  for (const id of ['transport', 'view-controls', 'pose-controls', 'part-controls', 'save-controls', 'fullscreen', 'workshop-open']) {
    el(id).disabled = false;
  }
  status.hidden = true;
  updateCapture();
  if (captureToken && !captured) message('LABの動きを読み込めませんでした。LABから開き直してください。');
});

window.addEventListener('leila-studio-selection', ({detail}) => {
  if (current) setSelection(detail);
});

el('motion').addEventListener('change', event => open(event.target.value));
timeline.addEventListener('input', () => { pause(); seek(Number(timeline.value)); });
playButton.addEventListener('click', () => {
  if (playing) { pause(); return; }
  if (pathMove) cancelPathMove();
  if (position >= current.duration) seek(current.start ?? 0);
  playing = true;
  playButton.textContent = '一時停止';
  animation = requestAnimationFrame(tick);
});

// A press advances once immediately; holding repeats without a trailing click.
let frameHold;
function stepFrame(direction) {
  pause();
  const framePosition = position * current.fps;
  const nearest = Math.round(framePosition);
  const target = Math.abs(framePosition - nearest) < 1e-6
    ? nearest + direction : direction > 0 ? Math.ceil(framePosition) : Math.floor(framePosition);
  const before = position;
  seek(target / current.fps);
  return Math.abs(position - before) > 1e-8;
}
function stopFrameHold() {
  if (!frameHold) return;
  const {button,pointer,timer} = frameHold;
  frameHold = null;
  clearTimeout(timer);
  button.classList.remove('frame-held');
  if (button.hasPointerCapture(pointer)) button.releasePointerCapture(pointer);
}
function repeatFrame() {
  if (!frameHold) return;
  if (stepFrame(frameHold.direction)) frameHold.timer = setTimeout(repeatFrame,65);
}
for (const [id,direction] of [['previous',-1],['next',1]]) {
  const button = el(id);
  button.addEventListener('pointerdown',event => {
    if (!current || frameHold || button.matches(':disabled') || event.button !== 0 || event.isPrimary === false) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    button.classList.add('frame-held');
    frameHold = {button, pointer:event.pointerId, direction};
    if (stepFrame(direction)) frameHold.timer = setTimeout(repeatFrame,340);
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    button.addEventListener(type,event => {
      if (frameHold?.pointer === event.pointerId) stopFrameHold();
    });
  }
  button.addEventListener('click',event => {
    // Keyboard and assistive action; touch/mouse already stepped on pointerdown.
    if (current && event.detail === 0 && !event.pointerType) stepFrame(direction);
  });
  button.addEventListener('contextmenu', event => event.preventDefault());
}
window.addEventListener('blur',stopFrameHold);
document.addEventListener('visibilitychange',() => { if (document.hidden) stopFrameHold(); });

const tapFeedback = new WeakMap();
function showPress(event) {
  if (event.type === 'pointerdown' && (event.button !== 0 || event.isPrimary === false)) return;
  if (event.type === 'click' && event.detail > 0) return;
  const button = event.target.closest?.('button');
  if (!button || button.matches(':disabled')) return;
  clearTimeout(tapFeedback.get(button));
  button.classList.add('studio-tapped');
  tapFeedback.set(button,setTimeout(() => button.classList.remove('studio-tapped'),240));
}
document.addEventListener('pointerdown',showPress,true);
document.addEventListener('click',showPress,true);

function toggle(button) {
  const enabled = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', String(enabled));
  return enabled;
}
el('loop').addEventListener('click', event => toggle(event.currentTarget));
el('bones').addEventListener('click', event => preview.bones(toggle(event.currentTarget)));
for (const button of document.querySelectorAll('[data-view]')) {
  button.addEventListener('click', () => preview.view(button.dataset.view));
}
function setCameraMode(enabled) {
  if (placing) setPlacement(false);
  preview.cameraMode(enabled);
  el('camera').setAttribute('aria-pressed', String(enabled));
  el('pick').setAttribute('aria-pressed', String(!enabled));
  el('guide').textContent = enabled ? '1本指で回転、2本指で拡大・移動できます。'
    : '直したい部位を触り、そのまま指で動かします。';
}
el('camera').addEventListener('click', () => setCameraMode(true));
el('pick').addEventListener('click', () => {
  pause();
  if (comparing) setCompare(false);
  setCameraMode(false);
});

function setFullscreen(enabled) {
  document.body.classList.toggle('fullscreen', enabled);
  fullscreen.textContent = enabled ? '全画面を閉じる' : '全画面';
}
fullscreen.addEventListener('click', () => setFullscreen(!document.body.classList.contains('fullscreen')));
let workshopScroll = 0, previousPartsOpen = false;
function setWorkshop(enabled) {
  pause();
  if (placing) setPlacement(false);
  setTransformPopup(false);
  const partsPanel = el('parts-panel');
  if (enabled) {
    workshopScroll = window.scrollY;
    previousPartsOpen = partsPanel.open;
    partsPanel.open = true;
  } else {
    partsPanel.open = previousPartsOpen;
  }
  document.body.classList.toggle('workshop', enabled);
  el('studio-heading').hidden = el('workshop-open').hidden = enabled;
  el('workshop-heading').hidden = el('workshop-close').hidden = !enabled;
  el('workspace').setAttribute('aria-label', enabled ? '小道具づくりの操作' : 'モーション操作');
  if (enabled) {
    el('workspace').scrollTop = 0;
    el('workshop-close').focus({preventScroll:true});
  } else {
    window.scrollTo(0, workshopScroll);
    el('workshop-open').focus({preventScroll:true});
  }
}
el('workshop-open').onclick = () => setWorkshop(true);
el('workshop-close').onclick = () => setWorkshop(false);
window.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (pathMove) cancelPathMove();
  else if (placing) setPlacement(false);
  else if (!el('transform-popup').hidden) setTransformPopup(false, true);
  else if (document.body.classList.contains('fullscreen')) setFullscreen(false);
  else if (document.body.classList.contains('workshop')) setWorkshop(false);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
el('refresh').addEventListener('click', async () => {
  await draftWrite;
  const url = new URL(location.href);
  url.searchParams.set('_update', String(Date.now()));
  location.replace(url);
});

function editSelection(key) {
  pause();
  if (comparing) setCompare(false);
  setCameraMode(false);
  setSelection(key);
}
for (const key of ['root', 'dog']) el(key).onclick = () => editSelection(key);
el('body-target').onchange = event => editSelection(event.target.value);
el('part-list').onchange = event => editSelection(event.target.value);

for (const kind of ['move', 'turn']) el(kind).onclick = () => {
  finishNudge();
  tool = kind;
  preview.setTool(tool);
  for (const key of ['move', 'turn']) el(key).setAttribute('aria-pressed', String(key === tool));
  const captions = kind === 'turn'
    ? ['左に向く', '右に向く', '上を向く', '下を向く', '右に傾く', '左に傾く']
    : ['左', '右', '上', '下', '手前', '奥'];
  [...el('nudges').children].forEach((button, index) => { button.textContent = captions[index]; });
};

function updateRange() {
  el('range').hidden = el('scope').value !== 'range';
  el('range-label').textContent = Math.min(rangeStart, rangeEnd).toFixed(2) + '〜' +
    Math.max(rangeStart, rangeEnd).toFixed(2) + ' 秒';
}
el('scope').onchange = updateRange;
el('range-start').onclick = () => { rangeStart = position; updateRange(); };
el('range-end').onclick = () => { rangeEnd = position; updateRange(); };

function selectedTurnTime() {
  return el('turn-from-here').checked || el('scope').value === 'hold' ? position : null;
}

function updatePartTurns() {
  const part = partOf();
  const time = partTurnTime(position);
  const turns = part?.turns ?? [];
  el('turn-key-remove').disabled = !turns.some(key => key.time === time);
  el('turn-key-count').textContent = turns.length ? '角度の切り替え ' + turns.length + '件' : '';
  if (!part) return;
  const rotation = partRotation(part, position);
  const translation = part.id === pathMove?.target && afterPathStart() ? pathMove.to ?? pathMove.from : partPosition(part, position);
  for (const input of el('part-fields').querySelectorAll('[data-part-angle], [data-part-position]')) {
    if (input !== document.activeElement) {
      const value = input.dataset.partAngle !== undefined
        ? rotation[Number(input.dataset.partAngle)] * 180 / Math.PI
        : translation[Number(input.dataset.partPosition)] * 100;
      input.value = Number(value.toFixed(3));
    }
  }
}
el('turn-key-remove').onclick = () => updatePart(part => {
  const time = partTurnTime(position);
  part.turns = part.turns.filter(key => key.time !== time);
});

const afterPathStart = () => pathMove && partTurnTime(position) > pathMove.start;
function pathDraft(point = pathMove.to ?? pathMove.from) {
  const clip = getClip();
  if (!afterPathStart()) return clip;
  const parts = clip.parts.map(p => {
    if (p.id !== pathMove.target) return p;
    const sample = partPosition(p, position);
    return {...p, position: p.position.map((v, i) => v + point[i] - sample[i])};
  });
  return {...clip, parts};
}
function updatePathControls() {
  const added = Boolean(pathMove);
  preview?.lockPartDrag?.(pathMove?.target ?? null);
  el('part-move-start').hidden = added;
  el('part-move-start').disabled = !partOf() || comparing || position >= current.duration - .00005;
  el('part-move-end').hidden = !added;
  const changed = pathMove?.to?.some((v, i) => Math.abs(v - pathMove.from[i]) > 1e-5);
  el('part-move-end').disabled = !afterPathStart() || !changed;
  el('part-move-cancel').hidden = !added;
  el('part-move-note').textContent = !added
    ? '開始フレームで「ここから動かす」。'
    : !afterPathStart()
      ? '次に、時間バーを進めて到着フレームを選んでください。'
      : 'フレーム差 ' + Math.max(1, Math.round((position - pathMove.start) * current.fps)) +
        '。' + (changed ? 'よければ「ここまで」を押してください。' : 'プレビューを指でなぞって、選んだパーツを到着位置へ動かしてください。');
}
function cancelPathMove() {
  pathMove = null;
  preview.setClip(comparing ? null : getClip());
  updateTimeline();
}
function setPathDestination(point) {
  if (!afterPathStart()) return;
  const part = partOf();
  pathMove.to = point.map((v,i) => part.position[i] + Math.max(-100, Math.min(100, v - part.position[i])));
  preview.setClip(pathDraft());
  updatePathControls();
}
el('part-move-start').onclick = () => {
  const part = partOf();
  if (!part || comparing || drag) return;
  pause();
  finishNudge();
  if (placing) setPlacement(false);
  el('move').click();
  setCameraMode(false);
  pathMove = {target:part.id, start:partTurnTime(position), from:[...partPosition(part, position)], to:null};
  updatePathControls();
};
el('part-move-end').onclick = () => {
  if (el('part-move-end').disabled || !pathMove) return;
  const {start,from,to} = pathMove;
  const end = partTurnTime(position);
  updatePart(part => placeMoveSpan(part,start,from,end,to));
};
el('part-move-cancel').onclick = cancelPathMove;

function applyDelta(next, target, kind, delta, range, turnTime = selectedTurnTime()) {
  const part = next.clips[current.id]?.parts.find(p => p.id === target);
  if (!part) {
    addOffset(next, target, kind, delta, range);
  } else if (kind === 'turn') {
    adjustPartRotation(part, delta, turnTime);
  } else {
    adjustPartPosition(part, delta, range.hold ? range.start : null);
  }
}

window.addEventListener('leila-studio-edit-start', ({detail}) => {
  if (!current || comparing) return;
  pause();
  if (pathMove && detail.tool === 'move' && detail.target === pathMove.target) {
    if (afterPathStart()) drag = {path:true, start:[...(pathMove.to ?? pathMove.from)], point:null};
    return;
  }
  drag = {...detail, range: workingRange(), turnTime:selectedTurnTime(), next: null};
});
window.addEventListener('leila-studio-edit-change', ({detail: delta}) => {
  if (!drag) return;
  if (drag.path) {
    if (!pathMove) return;
    drag.point = drag.start.map((v, i) => v + delta[i]);
    preview.setClip(pathDraft(drag.point));
    return;
  }
  drag.next = structuredClone(project);
  applyDelta(drag.next, drag.target, drag.tool, delta, drag.range, drag.turnTime);
  preview.setClip(drag.next.clips[current.id]);
});
window.addEventListener('leila-studio-edit-end', ({detail: finished}) => {
  if (drag?.path) {
    const point = drag.point;
    drag = null;
    if (pathMove && finished && point) setPathDestination(point);
    else refreshEdit();
    updatePartTurns();
    return;
  }
  const next = drag?.next;
  drag = null;
  if (finished && next) commit(next);
  else refreshEdit();
});
window.addEventListener('leila-studio-asset-state', ({detail}) => {
  el('asset-status').textContent = detail.length ? '読み込めないGLBがあります。画像とバッファを内蔵したGLBを選んでください。' : '';
});

const nudgeDelay = 300, nudgeInterval = 70;
function nudgeOffset(button) {
  const [axis, sign] = button.dataset.nudge.split(',').map(Number);
  const offset = [0, 0, 0];
  if (tool === 'turn') offset[[1, 0, 2][axis]] = sign * .05;
  else offset[axis] = sign * .01;
  return offset;
}

function tickNudge() {
  if (!nudgeHold) return;
  const {next, target, kind, offset, range, turnTime} = nudgeHold;
  if (nudgeHold.path && pathMove) {
    setPathDestination((pathMove.to ?? pathMove.from).map((v, i) => v + offset[i]));
    updatePartTurns();
    return;
  }
  applyDelta(next, target, kind, offset, range, turnTime);
  preview.setClip(next.clips[current.id]);
}

function finishNudge() {
  if (!nudgeHold) return;
  const {timer, next, button, pointer, path} = nudgeHold;
  nudgeHold = undefined;
  clearTimeout(timer);
  button.classList.remove('is-repeating');
  if (button.hasPointerCapture(pointer)) button.releasePointerCapture(pointer);
  if (!path) commit(next);
}

function scheduleNudge(delay) {
  nudgeHold.timer = setTimeout(() => {
    tickNudge();
    if (nudgeHold) scheduleNudge(nudgeInterval);
  }, delay);
}

const nudges = el('nudges');
for (const button of nudges.querySelectorAll('button')) {
  button.onpointerdown = event => {
    if (event.button !== 0 || button.disabled || !selected || comparing || drag || nudgeHold) return;
    // Run the first step here and suppress Safari's compatibility mouse events.
    event.preventDefault();
    pause();
    const pointer = event.pointerId;
    button.setPointerCapture(pointer);
    nudgeHold = {button, pointer, next:structuredClone(project), target:selected,
      kind:tool, offset:nudgeOffset(button), range:workingRange(), turnTime:selectedTurnTime(),
      path:Boolean(pathMove && selected === pathMove.target && tool === 'move')};
    button.classList.add('is-repeating');
    tickNudge();
    scheduleNudge(nudgeDelay);
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, event => {
      if (nudgeHold?.pointer === event.pointerId) finishNudge();
    });
  }
  button.onclick = event => {
    // Keyboard and assistive activation still produce a single step.
    if (event.detail !== 0 || event.pointerType || !selected || comparing || nudgeHold) return;
    pause();
    if (pathMove && selected === pathMove.target && tool === 'move') {
      const offset = nudgeOffset(button);
      setPathDestination((pathMove.to ?? pathMove.from).map((v, i) => v + offset[i]));
      updatePartTurns();
      return;
    }
    revise((_, next) => applyDelta(next, selected, tool, nudgeOffset(button), workingRange()));
  };
}
for (const event of ['contextmenu', 'selectstart', 'dragstart']) {
  nudges.addEventListener(event, e => e.preventDefault());
}
window.addEventListener('blur', finishNudge);
document.addEventListener('visibilitychange', () => { if (document.hidden) finishNudge(); });

el('compare').onclick = () => setCompare(!comparing);
el('motion-speed').onchange = event => revise(clip => { clip.speed = Number(event.target.value); });
el('reset-target').onclick = () => revise(clip => { clip.edits = clip.edits.filter(edit => edit.target !== selected); });
el('reset-clip').onclick = () => {
  if (confirm('このモーションの姿勢・パーツ・速度を元に戻しますか？')) {
    revise((_, next) => { delete next.clips[current.id]; });
  }
};
el('mesh-visible').onclick = () => revise(clip => {
  if (clip.hidden.includes(selected)) clip.hidden = clip.hidden.filter(key => key !== selected);
  else clip.hidden.push(selected);
});
el('undo').onclick = () => {
  if (pathMove) cancelPathMove();
  finishNudge();
  if (!past.length || drag) return;
  future.push(project);
  project = past.pop();
  refreshEdit();
  keepDraft();
};
el('redo').onclick = () => {
  if (pathMove) cancelPathMove();
  finishNudge();
  if (!future.length || drag) return;
  past.push(project);
  project = future.pop();
  refreshEdit();
  keepDraft();
};

function updatePart(fn) { revise(clip => { const part = partOf(clip); if (part) fn(part); }); }
for (const [id, factor] of [['smaller', 1 / 1.1], ['larger', 1.1]]) {
  el(id).onclick = () => updatePart(part => {
    part.scale = part.scale.map(value => Math.min(100, Math.max(.001, value * factor)));
  });
}
el('appear-here').onclick = () => updatePart(part => {
  part.start = position;
  part.end = Math.max(part.end, position);
});
el('hide-here').onclick = () => updatePart(part => {
  part.end = position;
  part.start = Math.min(part.start, position);
});
function setPlacement(enabled) {
  const part = partOf();
  if (enabled && !part) return;
  if (enabled) {
    pause();
    if (comparing) setCompare(false);
    setCameraMode(false);
  }
  placing = enabled;
  el('place-part').setAttribute('aria-pressed', String(enabled));
  el('placement-guide').hidden = !enabled;
  preview.setPlacement(enabled ? partTree(getClip().parts, part).map(item => item.id) : null);
}
el('place-part').onclick = () => setPlacement(!placing);
el('cancel-placement').onclick = () => setPlacement(false);
window.addEventListener('leila-studio-place', ({detail}) => {
  if (!placing) return;
  setPlacement(false);
  attachPart(detail.anchor, detail.parent, detail.point);
});

function attachPart(anchor, parent, point) {
  const spec = partOf();
  if (!spec) return;
  if (placing) setPlacement(false);
  if (comparing) setCompare(false);
  const transform = preview.partTransform(spec, anchor, parent, point);
  if (!transform) return;
  updatePart(part => Object.assign(part, transform, {anchor, parent}));
}
el('anchor').onchange = event => attachPart(event.target.value, '');
el('parent-part').onchange = event => attachPart(partOf().anchor, event.target.value);
el('delete-part').onclick = () => revise(clip => {
  const part = partOf(clip);
  if (part.shape === 'group') {
    const ids = new Set(partTree(clip.parts, part).map(item => item.id));
    clip.parts = clip.parts.filter(item => !ids.has(item.id));
    return;
  }
  clip.parts = clip.parts.filter(p => p.id !== part.id);
  for (const p of clip.parts) if (p.parent === part.id) p.parent = '';
});

el('save-part').onclick = () => {
  const clip = getClip(), part = partOf(clip);
  if (!part) return;
  const tree = copyPartTree(clip.parts, part);
  if (project.library.length + tree.length > 80) {
    message('素材ライブラリーに保存できるパーツは合計80個までです。');
    return;
  }
  revise((_, next) => { next.library.push(...tree); });
  el('library').value = tree[0].id;
  pickerRefresh.get(el('library'))?.();
  updateLibraryButtons();
};
el('library').onchange = updateLibraryButtons;
el('delete-library').onclick = () => revise((_, next) => {
  const root = next.library.find(part => part.id === el('library').value);
  if (!root) return;
  const ids = new Set(partTree(next.library, root).map(part => part.id));
  next.library = next.library.filter(part => !ids.has(part.id));
});
el('reuse-part').onclick = () => {
  const saved = project.library.find(part => part.id === el('library').value);
  if (!saved) return;
  const tree = copyPartTree(project.library, saved);
  const end = current.duration;
  for (const part of tree) {
    part.start = Math.min(part.start, end);
    part.end = part.end === saved.end ? end : Math.min(part.end, end);
    part.open = Math.min(part.open, end);
    part.close = Math.min(part.close, end);
  }
  insertParts(tree);
};

function insertParts(parts) {
  if (drag) return;
  if (getClip().parts.length + parts.length > 80) {
    message('このモーションに追加できるパーツは80個までです。');
    return;
  }
  revise(clip => { clip.parts.push(...parts); });
  editSelection(parts[0].id);
}

function assemblyOfSelection(clip = getClip()) {
  let part = partOf(clip);
  while (part && part.shape !== 'group') part = clip.parts.find(item => item.id === part.parent);
  return part;
}

function addShape(shape, name, data) {
  const assembly = shape !== 'group' && assemblyOfSelection();
  const anchor = groupList().includes(selected) || ['root', 'dog'].includes(selected) ? selected : 'root';
  const part = newPart(shape, name, current.duration, anchor, data);
  if (assembly) {
    part.parent = assembly.id;
    const siblings = getClip().parts.filter(item => item.parent === assembly.id).length;
    part.position = [Math.min(siblings, 5) * .1, 0, 0];
  }
  insertParts([part]);
}

el('new-prop').onclick = () => {
  if (!document.body.classList.contains('workshop')) setWorkshop(true);
  addShape('group', '新しい小道具');
};
el('add-part').onclick = () => {
  const selector = el('shape');
  addShape(selector.value, selector.selectedOptions[0].textContent);
};
el('import-glb').onclick = () => el('glb-file').click();
el('glb-file').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  const clipId = current.id;
  try {
    if (file.size > 20_000_000) throw new Error('20MB以下のGLBを選んでください。');
    const header = new DataView(await file.slice(0, 12).arrayBuffer());
    if (header.byteLength < 12 || header.getUint32(0, true) !== 0x46546c67 ||
        header.getUint32(4, true) !== 2 || header.getUint32(8, true) !== file.size) throw new Error('GLB 2.0ファイルを選んでください。');
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.replace(/^data:[^,]*,/, 'data:model/gltf-binary;base64,'));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    if (current.id !== clipId) throw new Error('読み込み中にモーションが変わりました。GLBを選び直してください。');
    addShape('glb', file.name.slice(0, 80), data);
  } catch (error) { message(error.message); }
};

function renderPartSize(part) {
  const clipId = current.id;
  const multiplier = ['glb', 'group'].includes(part.shape);
  const unit = multiplier ? '倍' : 'cm';
  const factor = multiplier ? 1 : 100;
  const format = value => (value * factor).toLocaleString('ja-JP', {maximumFractionDigits: 3}) + ' ' + unit;

  const rows = ['横', '縦', '奥行き'].map((axis, index) => {
    const label = document.createElement('label');
    const caption = document.createElement('span');
    caption.textContent = axis;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '1000';
    input.step = '1';
    // A logarithmic range gives small details more room while still allowing large props.
    input.value = Math.round((Math.log10(part.scale[index]) + 3) * 200);
    input.disabled = comparing;
    input.setAttribute('aria-label', axis + 'の寸法');
    const output = document.createElement('span');
    output.className = 'size-value';
    const scaleAtThumb = () => 10 ** (Number(input.value) / 200 - 3);
    const isCurrent = () => current?.id === clipId && selected === part.id && container.contains(input);
    function showValue(value) {
      output.textContent = format(value);
      input.setAttribute('aria-valuetext', output.textContent);
    }
    showValue(part.scale[index]);

    input.oninput = () => {
      if (!isCurrent() || comparing) return;
      const value = scaleAtThumb();
      const clip = getClip();
      const parts = clip.parts.map(item => item.id !== part.id ? item : {
        ...item, scale: item.scale.map((size, i) => i === index ? value : size)
      });
      showValue(value);
      preview.setClip({...clip, parts});
    };
    input.onchange = () => {
      if (!isCurrent() || comparing) return;
      const restoreFocus = document.activeElement === input;
      updatePart(item => { item.scale[index] = scaleAtThumb(); });
      if (restoreFocus) container.querySelectorAll('input')[index]?.focus({preventScroll:true});
    };
    input.onpointercancel = () => {
      if (isCurrent()) {
        preview.setClip(comparing ? null : getClip());
        updateSelection();
      }
    };
    label.append(caption, input, output);
    return label;
  });
  const container = el('size-controls');
  container.replaceChildren(...rows);
}

function renderPartFields(part) {
  const container = el('part-fields');
  const degrees = 180 / Math.PI;
  const fields = [];
  function field(title, type, value, change, min, max, step) {
    const label = document.createElement('label');
    label.textContent = title;
    const input = document.createElement('input');
    input.type = type;
    if (type === 'checkbox') input.checked = value;
    else input.value = value;
    if (type === 'number') {
      input.min = min;
      input.max = max;
      input.step = step;
    }
    if (type === 'text') input.maxLength = 80;
    input.onchange = () => {
      if (type === 'number' && (!input.value || !input.validity.valid)) {
        input.value = value;
        return;
      }
      if (input.dataset.partPosition !== undefined && pathMove) {
        const point = [...(pathMove.to ?? pathMove.from)];
        point[Number(input.dataset.partPosition)] = Number(input.value) / 100;
        setPathDestination(point);
        updatePartTurns();
        return;
      }
      updatePart(p => change(p, type === 'number' ? Number(input.value) : type === 'checkbox' ? input.checked : input.value));
    };
    label.append(input);
    fields.push(label);
    return input;
  }
  field('名前', 'text', part.label, (p, value) => { p.label = value; });
  field('表示', 'checkbox', part.visible, (p, value) => { p.visible = value; });
  if (part.shape !== 'group') {
    field('色', 'color', part.color, (p, value) => { p.color = value; });
    field('不透明度', 'number', part.opacity, (p, value) => { p.opacity = value; }, 0, 1, 'any');
    field('発光', 'number', part.glow, (p, value) => { p.glow = value; }, 0, 5, 'any');
  }
  ['横', '縦', '奥行き'].forEach((axis, index) => {
    const input = field('角度・' + axis + ' °', 'number', 0, (p, value) => {
      const delta = [0,0,0];
      delta[index] = value / degrees - partRotation(p, position)[index];
      adjustPartRotation(p, delta, selectedTurnTime());
    }, -100 * degrees, 100 * degrees, 'any');
    input.dataset.partAngle = index;
  });
  ['横', '縦', '奥行き'].forEach((axis, index) => {
    const input = field('位置・' + axis + ' cm', 'number', 0, (p, value) => {
      const delta = [0,0,0];
      delta[index] = value / 100 - partPosition(p, position)[index];
      const range = workingRange();
      adjustPartPosition(p, delta, range.hold ? range.start : null);
    }, -10000, 10000, 'any');
    input.dataset.partPosition = index;
  });
  for (const [key, title, unit] of [
    ['pivot', '支点', 100], ['deploy', '展開時の回転', degrees], ['extension', '展開時の移動', 100]
  ]) {
    const suffix = unit === degrees ? ' °' : unit === 100 ? ' cm' : ' 倍';
    ['横', '縦', '奥行き'].forEach((axis, index) => {
      field(title + '・' + axis + suffix, 'number', Number((part[key][index] * unit).toFixed(3)),
        (p, value) => { p[key][index] = value / unit; }, -100 * unit, 100 * unit, 'any');
    });
  }
  for (const [key, title, min, max] of [
    ['start', '出現する秒', 0, part.end], ['end', '消える秒', part.start, Math.max(part.end, current.duration)],
    ['open', '展開する秒', 0, part.close], ['close', '収納する秒', part.open, Math.max(part.close, current.duration)],
    ['fade', '展開・収納にかける秒', 0, 30]
  ]) field(title, 'number', Number(part[key].toFixed(4)), (p, value) => { p[key] = value; }, min, max, 'any');
  container.replaceChildren(...fields);
}

async function storageAction(action) {
  try { await action(); }
  catch (error) { message('保存データを扱えません。' + error.message); }
}
el('save').onclick = () => storageAction(async () => {
  await draftWrite;
  await saveStudio(project, 'manual');
  message('手動保存しました。');
});
el('restore').onclick = () => storageAction(async () => {
  const saved = await loadStudio('manual');
  if (!saved) { message('手動保存はまだありません。'); return; }
  commit(saved);
});
function queueApplied(action) {
  appliedWrite = appliedWrite.then(() => storageAction(action));
}
el('apply').onclick = () => {
  finishNudge();
  const snapshot = project;
  queueApplied(async () => {
    await draftWrite;
    await saveStudio(snapshot, 'applied');
    try { localStorage.setItem('leila-studio-applied', Date.now().toString()); } catch {}
    message(embedded ? '通常版に反映しました。「LABに戻る」で動きを確認できます。'
      : '通常版に反映しました。LABのタブに戻って動きを確認できます。');
  });
};
el('unapply').onclick = () => queueApplied(async () => {
  await saveStudio(emptyProject(), 'applied');
  try { localStorage.setItem('leila-studio-applied', Date.now().toString()); } catch {}
  message('通常版への反映を解除しました。');
});
el('export').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(project, null, 2)], {type: 'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'leila-studio-' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
};
el('import').onclick = () => el('project-file').click();
el('project-file').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  await storageAction(async () => {
    if (file.size > 100_000_000) throw new Error('100MB以下のバックアップを選んでください。');
    const restored = validateProject(JSON.parse(await file.text()));
    pause();
    commit(restored);
  });
};

loadingTimer = setTimeout(() => {
  status.textContent = '3D表示の読み込みに時間がかかっています。表示されない場合は「更新」を押してください。';
}, 12000);
// These lists expand into the inspector so the same scroll area can reach every option.
for (const id of ['part-list', 'anchor', 'parent-part', 'library', 'body-target', 'motion']) {
  const select = el(id);
  const name = select.getAttribute('aria-label') ?? 'モーション';
  let wrapper = select.parentElement;
  if (!wrapper.classList.contains('picker-field')) {
    wrapper = document.createElement('div');
    wrapper.className = 'picker-field';
    select.before(wrapper);
    wrapper.append(select);
  }
  const button = document.createElement('button');
  const list = document.createElement('div');
  button.type = 'button';
  list.id = id + '-options';
  list.className = 'picker-options';
  list.hidden = true;
  button.setAttribute('aria-controls', list.id);
  button.setAttribute('aria-expanded', 'false');
  function refreshPicker() {
    const caption = select.selectedOptions[0]?.textContent?.trim() || '選択なし';
    button.textContent = caption;
    button.setAttribute('aria-label', name + '：' + caption);
    if (list.hidden) return;
    let group;
    const elements = [];
    for (const option of select.options) {
      const parent = option.parentElement;
      if (parent.tagName === 'OPTGROUP' && parent !== group) {
        group = parent;
        const heading = document.createElement('p');
        heading.className = 'picker-option-heading';
        heading.textContent = parent.label;
        elements.push(heading);
      }
      const item = document.createElement('button');
      item.type = 'button';
      item.textContent = option.textContent;
      item.setAttribute('aria-pressed', String(option.selected));
      item.onclick = () => {
        select.value = option.value;
        setOpen(false);
        select.dispatchEvent(new Event('change', {bubbles:true}));
        button.focus({preventScroll:true});
      };
      elements.push(item);
    }
    list.replaceChildren(...elements);
  }
  function setOpen(open) {
    list.hidden = !open;
    wrapper.classList.toggle('is-expanded', open);
    button.setAttribute('aria-expanded', String(open));
    refreshPicker();
  }
  button.onclick = () => setOpen(list.hidden);
  list.onkeydown = event => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    setOpen(false);
    button.focus();
  };
  select.addEventListener('change', refreshPicker);
  select.hidden = true;
  select.after(button, list);
  pickerRefresh.set(select, refreshPicker);
  refreshPicker();
}

const transformPopup = el('transform-popup'), transformHandle = el('transform-handle');
let popupPosition, popupDrag;
function moveTransformPopup(x, y) {
  const viewport = window.visualViewport;
  const left = viewport?.offsetLeft ?? 0, top = viewport?.offsetTop ?? 0;
  const width = viewport?.width ?? window.innerWidth, height = viewport?.height ?? window.innerHeight;
  const edge = 8;
  const minX = left + edge, minY = top + edge;
  const maxX = left + width - transformPopup.offsetWidth - edge;
  const maxY = top + height - transformPopup.offsetHeight - edge;
  popupPosition = {x:Math.max(minX, Math.min(maxX, x)), y:Math.max(minY, Math.min(maxY, y))};
  transformPopup.style.left = popupPosition.x + 'px';
  transformPopup.style.top = popupPosition.y + 'px';
}

function setTransformPopup(open, restoreFocus = false) {
  if (open === !transformPopup.hidden) return;
  if (open && !partOf()) return;
  const opener = el('transform-open');
  opener.setAttribute('aria-expanded', String(open));
  if (open) {
    el('transform-content').append(el('transform-mode'), el('nudges'), el('part-motion'), el('part-turn-controls'));
    transformPopup.hidden = false;
    moveTransformPopup(popupPosition?.x ?? 12, popupPosition?.y ?? 64);
    transformHandle.focus({preventScroll:true});
  } else {
    finishNudge();
    popupDrag = null;
    transformPopup.hidden = true;
    el('transform-mode-home').append(el('transform-mode'));
    el('nudge-home').append(el('nudges'));
    el('part-motion-home').append(el('part-motion'));
    el('part-turn-home').append(el('part-turn-controls'));
    if (restoreFocus) opener.focus({preventScroll:true});
  }
}
el('transform-open').onclick = () => setTransformPopup(transformPopup.hidden, true);
el('transform-close').onclick = () => setTransformPopup(false, true);
transformHandle.onpointerdown = event => {
  if (event.button !== 0) return;
  popupDrag = {id:event.pointerId, x:event.clientX - popupPosition.x, y:event.clientY - popupPosition.y};
  transformHandle.setPointerCapture(event.pointerId);
};
transformHandle.onpointermove = event => {
  if (popupDrag?.id === event.pointerId) moveTransformPopup(event.clientX - popupDrag.x, event.clientY - popupDrag.y);
};
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  transformHandle.addEventListener(type, event => {
    if (popupDrag?.id === event.pointerId) popupDrag = null;
  });
}
transformHandle.onkeydown = event => {
  const direction = {ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1]}[event.key];
  if (!direction) return;
  event.preventDefault();
  moveTransformPopup(popupPosition.x + 16 * direction[0], popupPosition.y + 16 * direction[1]);
};
function keepTransformOnScreen() {
  if (!transformPopup.hidden) moveTransformPopup(popupPosition.x, popupPosition.y);
}
window.addEventListener('resize', keepTransformOnScreen);
window.visualViewport?.addEventListener('resize', keepTransformOnScreen);
window.visualViewport?.addEventListener('scroll', keepTransformOnScreen);

const previewUrl = new URL('./index.html', location.href);
previewUrl.searchParams.set('studio-preview', '0.16');
const update = new URL(location.href).searchParams.get('_update');
if (update) previewUrl.searchParams.set('_update', update);
frame.src = previewUrl.href;
