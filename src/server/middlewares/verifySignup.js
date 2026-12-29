// Adapted from https://bezkoder.com/node-js-mongodb-auth-jwt/
import db from '../models/index.js';

const ROLES = db.ROLES;
const User = db.user;

const checkDuplicateUsername = async (req, res, next) => {
  // User stores usernames. Manual signup checks the email in Credential.
  try {
    const user = await User.findOne({ username: req.body.username }).exec();
    if (user) {
      return res.status(400).send({ message: 'Failed! Username is already in use!' });
    }
  }
  catch {
    return res.status(500).send({ message: 'Registration failed' });
  }

  next();
};

const checkRolesExisted = (req, res, next) => {
  if (req.body.roles) {
    for (let i = 0; i < req.body.roles.length; i++) {
      if (!ROLES.includes(req.body.roles[i])) {
        res.status(400).send({
          message: `Failed! Role ${req.body.roles[i]} does not exist!`
        });

        return;
      }
    }
  }

  next();
};

const verifySignup = {
  checkDuplicateUsername,
  checkRolesExisted
};

export default verifySignup;