// Netlify Function: the game API. Rooms are stored in Netlify Blobs.
import { getStore } from '@netlify/blobs';
import { handle } from '../../server/api.js';

function blobStore() {
  const s = getStore({ name: 'rooms', consistency: 'strong' });
  return {
    async get(code) {
      const r = await s.getWithMetadata(code, { type: 'json' });
      return r ? { data: r.data, etag: r.etag } : null;
    },
    async set(code, data, etag) {
      const r = await s.setJSON(code, data, etag ? { onlyIfMatch: etag } : { onlyIfNew: true });
      return r.modified;
    },
    async del(code) { await s.delete(code); },
  };
}

export default async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  let msg;
  try { msg = await req.json(); } catch { return new Response('Bad request', { status: 400 }); }
  const out = await handle(blobStore(), msg);
  return Response.json(out, { headers: { 'Cache-Control': 'no-store' } });
};

export const config = { path: '/api/action' };
