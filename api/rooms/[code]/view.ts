import { handleHosted } from '../../../src/server/hosted.js';

export async function GET(request: Request) {
  return handleHosted(request);
}
