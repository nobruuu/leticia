import { jwtKey } from '../constants.js';

if (!jwtKey || Buffer.byteLength(jwtKey.trim()) < 32) {
  throw new Error('Set a private JWT_KEY of at least 32 bytes in the server environment');
}

export default { secret: jwtKey };
