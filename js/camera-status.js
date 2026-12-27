// Is a camera on air? One small request for its playlist, without playing anything.
import { STREAM_BASE, STATUS_TIMEOUT_MS } from './config.js';

/**
 * 'live', 'ended' (the playlist has #EXT-X-ENDLIST), an HTTP error code (e.g. 404), or null when there was no answer:
 * that says more about our network than about the camera.
 */
export async function checkStream(id) {
  try {
    const r = await fetch(`${STREAM_BASE}${id}.m3u8`, { cache: 'no-store', signal: AbortSignal.timeout?.(STATUS_TIMEOUT_MS) });
    if (!r.ok) return r.status;
    return (await r.text()).includes('#EXT-X-ENDLIST') ? 'ended' : 'live';
  } catch { return null; }
}
