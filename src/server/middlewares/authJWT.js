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

  jwt.verify(token, config.secret, (err, decoded) => {
    if (err) {
      return res.status(401).send({ message: 'Unauthorized!' });
    }
    req.userId = decoded.id;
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