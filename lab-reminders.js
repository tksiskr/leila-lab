const storageKey = 'leila.reminders.v1';
const kinds = ['timer', 'notice'];
const labels = { timer: 'タイマー', notice: 'お知らせ' };
const panel = document.getElementById('labReminders');
const banner = document.getElementById('labReminderBanner');
const message = document.getElementById('labReminderMessage');
const controls = Object.fromEntries(kinds.map(kind => {
  const form = panel.querySelector(`[data-reminder="${kind}"]`);
  return [kind, {
    form,
    status: form.querySelector('output'),
    cancel: form.querySelector('[data-cancel]')
  }];
}));
let entries = readEntries();
let wakeup;
const shown = new Set();

function readEntries() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    return Object.fromEntries(kinds.flatMap(kind => {
      const entry = saved?.[kind];
      return Number.isFinite(entry?.deadline) && entry.deadline > 0 &&
        typeof entry.text === 'string' ? [[kind, entry]] : [];
    }));
  } catch {
    return {};
  }
}

function saveEntries() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(entries));
  } catch {
    panel.querySelector('[data-storage]').hidden = false;
  }
}

function remaining(deadline, now) {
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

function dueKinds(now = Date.now()) {
  return kinds.filter(kind => entries[kind]?.deadline <= now);
}

function refresh() {
  clearTimeout(wakeup);
  const now = Date.now();
  const due = dueKinds(now);
  const notices = due.map(kind => {
    const { text } = entries[kind];
    return (kind === 'timer' ? 'タイマーが終了しました。' : 'お知らせの時間です。') +
      (text ? ' ' + text : '');
  }).join(' ');
  banner.hidden = !due.length;
  if (message.textContent !== notices) message.textContent = notices;
  for (const kind of kinds) {
    const { status, cancel } = controls[kind];
    const entry = entries[kind];
    const next = !entry ? '未設定' : due.includes(kind) ? '時間になりました' :
      kind === 'timer' ? '残り ' + remaining(entry.deadline, now) :
      new Date(entry.deadline).toLocaleString('ja-JP', { dateStyle: 'short', timeStyle: 'short' });
    if (status.textContent !== next) status.textContent = next;
    cancel.disabled = !entry;
  }
  const nextNotice = entries.notice?.deadline - now;
  if (entries.timer?.deadline > now || nextNotice > 0) {
    wakeup = setTimeout(refresh, entries.timer?.deadline > now ? 250 : Math.min(nextNotice, 2147483647));
  }
}

function clearEntry(kind) {
  delete entries[kind];
  shown.delete(kind);
}

for (const kind of kinds) {
  const { form, cancel } = controls[kind];
  form.addEventListener('submit', event => {
    event.preventDefault();
    const now = Date.now();
    const when = form.elements.when;
    const deadline = kind === 'timer' ? now + when.valueAsNumber * 60000 :
      new Date(when.value).getTime();
    if (!Number.isFinite(deadline) || deadline <= now) {
      when.setCustomValidity('現在より後の日時を指定してください。');
      when.reportValidity();
      return;
    }
    entries = { ...entries, [kind]: { deadline, text: form.elements.note.value.trim() } };
    shown.delete(kind);
    saveEntries();
    refresh();
  });
  form.elements.when.addEventListener('input', event => event.target.setCustomValidity(''));
  cancel.addEventListener('click', () => {
    clearEntry(kind);
    saveEntries();
    refresh();
  });
}

banner.querySelector('button').addEventListener('click', () => {
  for (const kind of dueKinds()) clearEntry(kind);
  saveEntries();
  refresh();
});
document.addEventListener('visibilitychange', refresh);
window.addEventListener('pageshow', refresh);
window.addEventListener('storage', event => {
  if (event.key !== storageKey && event.key !== null) return;
  const updated = readEntries();
  for (const kind of kinds) {
    if (entries[kind]?.deadline !== updated[kind]?.deadline) shown.delete(kind);
  }
  entries = updated;
  refresh();
});
refresh();

export function takeReminderAction() {
  if (document.hidden) return null;
  const kind = dueKinds().find(kind => !shown.has(kind));
  if (!kind) return null;
  shown.add(kind);
  return kind === 'timer' ? 'labTimerDone' : 'labNoticeDue';
}
