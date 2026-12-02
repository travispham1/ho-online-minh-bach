import { get, put, BlobPreconditionFailedError } from '@vercel/blob';
import { handler } from '../server/service.js';

const path = id => 'rooms/' + id + '.json';
export default handler({
  async read(id) {
    // Compressed responses carry a weak ETag that Blob rejects on conditional writes.
    const blob = await get(path(id), { access: 'private', useCache: false,
      headers: { 'Accept-Encoding': 'identity' } });
    if (!blob) return null;
    if (!blob.blob.etag || blob.blob.etag.startsWith('W/')) throw new Error('Missing strong Blob ETag');
    return { room: await new Response(blob.stream).json(), version: blob.blob.etag };
  },
  async write(id, room, version) {
    try {
      await put(path(id), JSON.stringify(room), { access: 'private', contentType: 'application/json',
        addRandomSuffix: false, allowOverwrite: Boolean(version), ...(version ? { ifMatch: version } : {}) });
      return true;
    } catch (err) {
      if (err instanceof BlobPreconditionFailedError) return false;
      // A repeat first write may race with the original create request.
      if (!version && await this.read(id)) return false;
      throw err;
    }
  },
});
