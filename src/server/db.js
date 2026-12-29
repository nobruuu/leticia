import Mongoose from 'mongoose';

import { mongoDataUrl, mongoUserUrl } from './constants.js';

// Keep unused collections lazy as in Mongoose 5. Schema indexes remain enabled.
export const dataDb = Mongoose.createConnection(mongoDataUrl, { autoCreate: false });
export const userDb = Mongoose.createConnection(mongoUserUrl, { autoCreate: false });
