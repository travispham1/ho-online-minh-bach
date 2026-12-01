import { get, put, BlobPreconditionFailedError } from '@vercel/blob';
import { handler } from '../server/service.js';

const path = id => 'rooms/' + id + '.json';
export default handler({
  async read(id) {
    const blob = await get(path(id), { access: 'private', useCache: false });
    if (!blob) return null;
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
