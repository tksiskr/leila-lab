const el = id => document.getElementById(id);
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

let preview, current, position = 0, playing = false, previousTime = null, animation = 0;
let loadingTimer;

function seek(time) {
  position = Math.max(0, Math.min(current.duration, time));
  preview.seek(position);
  updateTimeline();
}

function updateTimeline() {
  timeline.value = position;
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
    const elapsed = Math.min(.1, (now - previousTime) / 1000) * Number(el('speed').value);
    const next = position + elapsed;
    if (next >= current.duration && el('loop').getAttribute('aria-pressed') === 'true') {
      seek(next % current.duration);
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
  pause();
  current = preview.catalog.find(clip => clip.id === id);
  preview.open(id);
  timeline.max = current.duration;
  el('selection').textContent = '選択なし';
  position = 0;
  updateTimeline();
}

window.addEventListener('leila-studio-ready', () => {
  preview = frame.contentWindow.leilaStudioPreview;
  if (!preview) return;
  clearTimeout(loadingTimer);
  if (!preview.catalog.length) {
    status.textContent = 'モーション素材が見つかりません。更新して再試行してください。';
    return;
  }
  const categories = new Map();
  for (const clip of preview.catalog) {
    if (!categories.has(clip.group)) {
      const category = document.createElement('optgroup');
      category.label = clip.group;
      categories.set(clip.group, category);
      el('motion').append(category);
    }
    categories.get(clip.group).append(new Option(clip.label, clip.id));
  }
  open(preview.catalog.find(clip => clip.id === 'sofa/sit')?.id ?? preview.catalog[0].id);
  el('motion').value = current.id;
  el('transport').disabled = el('view-controls').disabled = fullscreen.disabled = false;
  status.hidden = true;
});

window.addEventListener('leila-studio-selection', ({detail}) => {
  const side = detail?.match(/[PN]$/)?.[0];
  const name = detail && names[side ? detail.slice(0, -1) : detail];
  el('selection').textContent = name ? (side === 'P' ? '左' : side === 'N' ? '右' : '') + name : '選択なし';
});

el('motion').addEventListener('change', event => open(event.target.value));
timeline.addEventListener('input', () => { pause(); seek(Number(timeline.value)); });
playButton.addEventListener('click', () => {
  if (playing) { pause(); return; }
  if (position >= current.duration) seek(0);
  playing = true;
  playButton.textContent = '一時停止';
  animation = requestAnimationFrame(tick);
});

for (const [id, direction] of [['previous', -1], ['next', 1]]) {
  el(id).addEventListener('click', () => {
    pause();
    const framePosition = position * current.fps;
    const nearest = Math.round(framePosition);
    const target = Math.abs(framePosition - nearest) < 1e-6
      ? nearest + direction : direction > 0 ? Math.ceil(framePosition) : Math.floor(framePosition);
    seek(target / current.fps);
  });
}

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
  preview.cameraMode(enabled);
  el('camera').setAttribute('aria-pressed', String(enabled));
  el('pick').setAttribute('aria-pressed', String(!enabled));
  el('guide').textContent = enabled ? '1本指で回転、2本指で拡大・移動できます。'
    : 'レイラや犬に触れると、選んだ部位が光ります。';
}
el('camera').addEventListener('click', () => setCameraMode(true));
el('pick').addEventListener('click', () => { pause(); setCameraMode(false); });

function setFullscreen(enabled) {
  document.body.classList.toggle('fullscreen', enabled);
  fullscreen.textContent = enabled ? '全画面を閉じる' : '全画面';
}
fullscreen.addEventListener('click', () => setFullscreen(!document.body.classList.contains('fullscreen')));
window.addEventListener('keydown', event => { if (event.key === 'Escape') setFullscreen(false); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
el('refresh').addEventListener('click', () => {
  const url = new URL(location.href);
  url.searchParams.set('_update', String(Date.now()));
  location.replace(url);
});

loadingTimer = setTimeout(() => {
  status.textContent = '3D表示の読み込みに時間がかかっています。表示されない場合は「更新」を押してください。';
}, 12000);
const previewUrl = new URL('./index.html', location.href);
previewUrl.searchParams.set('studio-preview', '');
const update = new URL(location.href).searchParams.get('_update');
if (update) previewUrl.searchParams.set('_update', update);
frame.src = previewUrl.href;
