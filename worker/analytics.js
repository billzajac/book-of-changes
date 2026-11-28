// POST /api/e: anonymous usage events into D1 (binding ANALYTICS_DB, schema worker/analytics-schema.sql). (Core.)
// Only names in the pack's event list are stored. No IP and no user-agent string: a device class and a
// two-letter country only. Every field is clipped, so a client cannot store long text. Nothing is stored for a
// request that says Do Not Track or Global Privacy Control, that comes from another site, or that is over the
// per-IP limit (binding EVENTS_LIMIT).
import { readCapped } from './body.js';

export const MAX_BODY = 4000; // bytes
export const MAX_EVENTS = 20;

const INSERT = 'INSERT INTO events (ts, vid, sid, ev, path, prev, detail, country, device, standalone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';
// The default shape of a path that the router sends ('/', '/journal', '/h/12'): one lowercase word and an
// optional number of one or two digits. The client sends 'unknown' for any other fragment; an old or a
// changed client might send the raw fragment, which can hold typed words, so the Worker checks it too.
export const ROUTE_PATH = /^\/(?:[a-z]+(?:\/\d{1,2})?)?$/;
/** A path as stored: null when there is none, the path when it has route shape, else 'unknown'. */
const routePath = (v, shape) => (typeof v !== 'string' ? null : (v === 'unknown' || shape.test(v) ? v : 'unknown'));
const clip = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, n) : null);

/** @returns {'phone' | 'tablet' | 'desktop'} */
export function device(ua = '') {
  if (/iPad|Tablet/i.test(ua)) return 'tablet';
  if (/Mobi|iPhone|Android/i.test(ua)) return 'phone';
  return 'desktop';
}

const dropped = () => new Response(null, { status: 204 });

/**
 * @param {Request} request  one event object, or a list of them
 * @param {{ANALYTICS_DB?: object, ORIGIN?: string, EVENTS_LIMIT?: object}} env
 * @param {{events: Set<string>, route?: RegExp}} o  the event names this app sends; the shape of its route paths
 */
export async function recordEvents(request, env, { events, route = ROUTE_PATH }) {
  const db = env.ANALYTICS_DB;
  if (!db) return dropped();
  // The client sends nothing under DNT or GPC; a browser or tool may set only the header, so check it here too.
  if (request.headers.get('dnt') === '1' || request.headers.get('sec-gpc') === '1') return dropped();
  const origin = request.headers.get('origin');
  // A page of this app always sends Origin (fetch and sendBeacon both do) or at least Sec-Fetch-Site.
  if (origin ? origin !== env.ORIGIN : request.headers.get('sec-fetch-site') !== 'same-origin') return dropped();
  // Per-IP limit (the IP is used for counting only, never stored). Without the binding the events are stored:
  // analytics fails open, unlike sync, because a lost limit costs only junk rows, never a journal.
  if (env.EVENTS_LIMIT?.limit) {
    const { success } = await env.EVENTS_LIMIT.limit({ key: request.headers.get('cf-connecting-ip') || 'unknown' });
    if (!success) return dropped();
  }
  const body = await readCapped(request, MAX_BODY);
  if (body === null) return new Response(null, { status: 413 });
  let list;
  try { list = JSON.parse(body); } catch { return new Response(null, { status: 400 }); }
  if (!Array.isArray(list)) list = [list];
  const ts = Date.now();
  const dev = device(request.headers.get('user-agent') || '');
  const country = clip(request.cf?.country, 2);
  const rows = list.slice(0, MAX_EVENTS).filter((e) => e && events.has(e.ev)).map((e) => db.prepare(INSERT)
    .bind(ts, clip(e.vid, 40), clip(e.sid, 40), e.ev, clip(routePath(e.path, route), 80), clip(routePath(e.prev, route), 80), clip(e.detail, 64), country, dev, e.standalone ? 1 : 0));
  if (rows.length) await db.batch(rows);
  return new Response(null, { status: 204 });
}
