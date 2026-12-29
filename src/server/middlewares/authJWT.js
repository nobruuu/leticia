// Adapted from https://bezkoder.com/node-js-mongodb-auth-jwt/
import jwt from 'jsonwebtoken';

import config from '../config/auth.js';
import db from '../models/index.js';

const User = db.user;
const Role = db.role;

const verifyToken = (req, res, next) => {
  let token = req.headers['x-access-token'];

  if (!token) {
    return res.status(403).send({ message: 'No token provided!' });
  }

  jwt.verify(token, config.secret, { algorithms: ['HS256'] }, (err, decoded) => {
    const id = decoded?.data?.id;
    if (err || typeof id !== 'string' || !/^[a-f0-9]{24}$/i.test(id)) {
      return res.status(401).send({ message: 'Unauthorized!' });
    }
    req.userId = id;
    next();
  });
};

const isAdmin = async (req, res, next) => {
  try {
    const user = await User.findById(req.userId).exec();
    const roles = user ? await Role.find({ _id: { $in: user.roles } }).exec() : [];
    if (!roles.some(role => role.name === 'admin')) {
      return res.status(403).send({ message: 'Require Admin Role!' });
    }
  }
  catch {
    return res.status(500).send({ message: 'Role verification failed' });
  }

  next();
};

const authJwt = {
  verifyToken,
  isAdmin
};

export default authJwt;