import { useEffect } from 'react';
import type { Controls, User } from './auth';
import { useAcademic } from './study';
import type { components } from './generated/api';

export type Settings = components['schemas']['PreferenceDto'];
export const changed = 'afterbell:settings-saved';
const deviceKey = 'afterbell.online.feedback.v1';
const deviceEvent = 'afterbell:device-feedback';

export function applyAppearance(data:Settings) {
  const {dataset} = document.body;
  if (Number(dataset.preferenceRevision ?? -1)>data.revision) return;
  dataset.preferenceRevision = String(data.revision);
  dataset.density = data.density;
  dataset.eyeCare = data.eyeCare ? 'on' : 'off';
}

export function useSettings(auth: Controls) {
  const result = useAcademic<Settings>(auth,'/community/preference-get',{});
  const { data, reload } = result;
  useEffect(() => {
    if (data) applyAppearance(data);
  },[data]);
  useEffect(() => {
    window.addEventListener(changed, reload);
    return () => window.removeEventListener(changed, reload);
  }, [reload]);
  return result;
}

export function readFeedback(personal: boolean) {
  if (document.body.dataset.interactionFeedback) return document.body.dataset.interactionFeedback === 'on';
  try { return personal && localStorage.getItem(deviceKey) === 'on'; } catch { return false; }
}

export function changeFeedback(personal: boolean, enabled: boolean) {
  window.dispatchEvent(new CustomEvent(deviceEvent,{detail:enabled}));
  if (!personal) return true;
  try {
    if (enabled) localStorage.setItem(deviceKey,'on');
    else localStorage.removeItem(deviceKey);
    return true;
  } catch { return false; }
}

export function PreferenceEffects({auth,user}: {auth:Controls;user:User}) {
  const {reload} = useSettings(auth);
  useEffect(() => {
    // Refresh only the applied appearance on resume. Don't replace an
    // unsaved form in another tab with a newer account version.
    const {dataset} = document.body;
    const resume = () => { if (!document.hidden) reload(); };
    document.addEventListener('visibilitychange',resume);
    return () => {
      document.removeEventListener('visibilitychange',resume);
      delete dataset.preferenceRevision;
      delete dataset.density;
      delete dataset.eyeCare;
    };
  }, [reload]);
  useEffect(() => {
    const {dataset} = document.body;
    dataset.interactionFeedback = readFeedback(user.personal) ? 'on' : 'off';
    let audio: AudioContext | undefined;
    function update(event: Event) {
      dataset.interactionFeedback = (event as CustomEvent<boolean>).detail ? 'on' : 'off';
    }
    function play(event: MouseEvent) {
      if (dataset.interactionFeedback !== 'on' || !event.isTrusted ||
        !(event.target instanceof Element) || !event.target.closest('button:not(:disabled)')) return;
      try {
        navigator.vibrate?.(8);
        if (!window.AudioContext) return;
        audio ??= new AudioContext();
        const oscillator = audio.createOscillator();
        const volume = audio.createGain();
        const start = audio.currentTime;
        oscillator.frequency.value = 720;
        volume.gain.setValueAtTime(0.025,start);
        volume.gain.exponentialRampToValueAtTime(0.0001,start+0.045);
        oscillator.connect(volume).connect(audio.destination);
        oscillator.start(start);
        oscillator.stop(start+0.05);
      } catch { /* System or browser policy may suppress feedback. */ }
    }
    window.addEventListener(deviceEvent,update);
    document.addEventListener('click',play,true);
    return () => {
      window.removeEventListener(deviceEvent,update);
      document.removeEventListener('click',play,true);
      delete dataset.interactionFeedback;
      void audio?.close().catch(()=>{});
    };
  },[user.personal]);
  return null;
}

// Operate on individual GET requests in this application's static cache.
// Never delete a bucket, clear HTTP storage, touch IndexedDB or walk a queue
// of user attachments that may also contain images.
export async function staticAssets(clear = false) {
  if (!('caches' in window)) throw new Error();
  let count = 0, bytes = 0;
  for (const name of await caches.keys()) {
    if (!/^afterbell-static(?:-v\d+)?$/.test(name)) continue;
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      const {origin,pathname,search} = new URL(request.url);
      if (request.method !== 'GET' || origin !== location.origin || search ||
        !/^\/(?:assets|student-assets)\/(?:[\w-]+\/)*[\w.-]+\.(?:webp|png|jpe?g|svg|woff2?)$/i.test(pathname)) continue;
      const response = await cache.match(request);
      if (!response) continue;
      if (clear && await cache.delete(request)) continue;
      count++;
      bytes += (await response.blob()).size;
    }
  }
  return {count,bytes};
}
