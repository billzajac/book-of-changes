// POST /api/e: anonymous usage events into D1 (binding ANALYTICS_DB, schema worker/analytics-schema.sql). (Core.)
// Only names in the pack's event list are stored. No IP and no user-agent string: a device class and a
// two-letter country only. Every field is clipped, so a client cannot store long text.
import { readCapped } from './body.js';

export const MAX_BODY = 4000; // bytes
export const MAX_EVENTS = 20;

const INSERT = 'INSERT INTO events (ts, vid, sid, ev, path, prev, detail, country, device, standalone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';
const clip = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, n) : null);

/** @returns {'phone' | 'tablet' | 'desktop'} */
export function device(ua = '') {
  if (/iPad|Tablet/i.test(ua)) return 'tablet';
  if (/Mobi|iPhone|Android/i.test(ua)) return 'phone';
  return 'desktop';
}

/**
 * @param {Request} request  one event object, or a list of them
 * @param {{ANALYTICS_DB?: object}} env
 * @param {{events: Set<string>}} o  the event names this app sends
 */
export async function recordEvents(request, env, { events }) {
  const db = env.ANALYTICS_DB;
  if (!db) return new Response(null, { status: 204 });
  const body = await readCapped(request, MAX_BODY);
  if (body === null) return new Response(null, { status: 413 });
  let list;
  try { list = JSON.parse(body); } catch { return new Response(null, { status: 400 }); }
  if (!Array.isArray(list)) list = [list];
  const ts = Date.now();
  const dev = device(request.headers.get('user-agent') || '');
  const country = clip(request.cf?.country, 2);
  const rows = list.slice(0, MAX_EVENTS).filter((e) => e && events.has(e.ev)).map((e) => db.prepare(INSERT)
    .bind(ts, clip(e.vid, 40), clip(e.sid, 40), e.ev, clip(e.path, 80), clip(e.prev, 80), clip(e.detail, 64), country, dev, e.standalone ? 1 : 0));
  if (rows.length) await db.batch(rows);
  return new Response(null, { status: 204 });
}
