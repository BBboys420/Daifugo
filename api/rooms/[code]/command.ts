import { handleHosted } from '../../../src/server/hosted.js';

export async function POST(request: Request) {
  return handleHosted(request);
}
