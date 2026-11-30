const { Notification } = require('../models');
const { emitToUser } = require('../socket');

/** Store an in-app notification and push it to the user's open sockets. */
async function notify(userId, type, { title, body, data = {} }) {
  const n = await Notification.create({ user: userId, type, title, body, data });
  emitToUser(userId, 'notification', n.toObject());
  return n;
}

module.exports = { notify };
