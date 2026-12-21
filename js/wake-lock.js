// Screen Wake Lock: keeps the screen on while at least one stream plays, like YouTube or Twitch do.
// Browsers keep the screen on by themselves only for a video with sound; our videos are muted, so we ask.
// No wake lock API (older browsers, plain http): nothing happens. The browser releases the lock itself when
// the tab goes to the background, so it is requested again when the tab comes back.
// It only stops the screen from dimming and turning off; a manual lock or a system policy still wins.

const wakeLockSupported = 'wakeLock' in navigator;
let wakeWanted = false;     // at least one stream plays
let wakeSentinel = null;    // the lock we hold, or null
let wakeBusy = false;       // a request() or release() is in progress
let wakeReleaseTimer = null;
// A stream that rebuffers for a moment must not let a screen that has been idle for a while turn off at once
const WAKE_RELEASE_DELAY_MS = 30_000;

/** Called whenever the tiles change state: true while any stream is playing. */
export function setScreenAwake(on) {
  if (on) {
    clearTimeout(wakeReleaseTimer);
    wakeReleaseTimer = null;
    wakeWanted = true;
    syncWakeLock();
  } else if (wakeWanted && !wakeReleaseTimer) {
    wakeReleaseTimer = setTimeout(() => {
      wakeReleaseTimer = null;
      wakeWanted = false;
      syncWakeLock();
    }, WAKE_RELEASE_DELAY_MS);
  }
}

async function syncWakeLock() {
  if (!wakeLockSupported || wakeBusy) return;
  wakeBusy = true;
  try {
    if (wakeWanted && !wakeSentinel && document.visibilityState === 'visible') {
      const s = await navigator.wakeLock.request('screen');
      // The tab went to the background while we waited, and the browser has already released the lock:
      // keep nothing, the next visibilitychange asks again
      if (s.released) return;
      // Released by us or by the browser (tab hidden, battery saver): forget it
      s.addEventListener('release', () => { if (wakeSentinel === s) wakeSentinel = null; });
      wakeSentinel = s;
    } else if (!wakeWanted && wakeSentinel) {
      const s = wakeSentinel;
      wakeSentinel = null;
      await s.release();
    } else {
      return;
    }
  } catch {
    // Refused (e.g. battery saver, permissions policy): leave the screen to the system, try again on the next change
    return;
  } finally {
    wakeBusy = false;
  }
  // Streams may have started or stopped while we waited
  syncWakeLock();
}

document.addEventListener('visibilitychange', syncWakeLock);
