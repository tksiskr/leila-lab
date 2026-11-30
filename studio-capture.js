// LAB activities have stable identities. Conditions describe meaningful variants.
export const captureKey = 'leila-studio-latest-capture';
const sampleInterval = 1 / 15;
const maxFrames = 600;
const slug = value => String(value).replace(/[^a-zA-Z0-9_-]/g, '-');

export function activityFrame(id, label, instance, time, conditions = {}) {
  const variants = Object.entries(conditions).sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => slug(key) + '-' + slug(value));
  return ['live/' + [...id.split('/').map(slug), ...variants].join('/'), time, instance, label];
}

export function createCaptureRecorder() {
  let current;

  function publish(run, complete = false) {
    const {token, motion, label, frames} = run;
    const time = frames.at(-1).time;
    localStorage.setItem(captureKey, JSON.stringify({token, motion, label, frames, complete}));
    run.publishedAt = time;
    return {token, motion, time};
  }

  function finish() {
    const run = current;
    current = undefined;
    if (run?.token) {
      try { publish(run, true); } catch (error) { console.warn('Studio capture:', error); }
    }
  }

  function record(motion, time, instance, label, readPose) {
    const previous = current?.frames.at(-1);
    if (current?.motion !== motion || current.instance !== instance || previous?.time > time) {
      finish();
      current = {motion, instance, label, frames: [], interval: sampleInterval};
    } else if (previous && time - previous.time < current.interval) return;
    const run = current;
    run.frames.push({time, pose: readPose()});
    // Long actions keep their beginning and end by reducing the sampling density.
    if (run.frames.length > maxFrames) {
      run.frames = run.frames.filter((_, index) => index % 2 === 0);
      run.interval *= 2;
    }
    if (run.token && time - run.publishedAt >= .65) {
      try { publish(run); } catch (error) {
        run.token = undefined;
        console.warn('Studio capture:', error);
      }
    }
  }

  return {
    clear: finish,
    isWatching() { return Boolean(current?.token); },
    record,
    snapshot() {
      if (!current?.frames.length) return null;
      current.token ??= crypto.randomUUID();
      try { return publish(current); }
      catch (error) { current.token = undefined; throw error; }
    }
  };
}

export function loadCapture(token) {
  if (!token) return null;
  try {
    const data = JSON.parse(localStorage.getItem(captureKey));
    if (data?.token === token && /^live\/[\w-]+(?:\/[\w-]+)*$/.test(data.motion) &&
        typeof data.label === 'string' && Array.isArray(data.frames) && data.frames.length > 0) return data;
  } catch {}
  return null;
}

export function captureObjects(root, groups, dog) {
  return {root, dog: dog.object, ...groups,
    ...Object.fromEntries(Object.entries(dog.studioBones ?? {}).map(([key, value]) => ['dog/' + key, value]))};
}

export function readCapturePose(objects) {
  return Object.fromEntries(Object.entries(objects).map(([key, joint]) => [key,
    [...joint.position.toArray(), ...joint.quaternion.toArray()].map(value => Math.round(value * 10000) / 10000)]));
}
