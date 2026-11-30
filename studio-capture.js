// Record only the recent pose of the active activity. Corrections use the activity's clock.
export const captureKey = 'leila-studio-latest-capture';
const interval = 1 / 15, windowLength = 12;

export function createCaptureRecorder() {
  let current;
  function record(motion, time, instance, label, readPose) {
    const previous = current?.frames.at(-1);
    if (current?.motion !== motion || current.instance !== instance || previous?.time > time) {
      current = {motion, instance, label, frames: []};
    } else if (previous && time - previous.time < interval) return;
    current.frames.push({time, pose: readPose()});
    while (current.frames[0].time < time - windowLength) current.frames.shift();
  }
  return {
    clear() { current = undefined; },
    record,
    snapshot() {
      if (!current?.frames.length) return null;
      const {motion, label, frames} = current;
      const token = crypto.randomUUID();
      localStorage.setItem(captureKey, JSON.stringify({token, motion, label, frames}));
      return {token, motion, time: frames.at(-1).time};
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
