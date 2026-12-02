/*
 * Real-time layer (bids, order updates, notifications) over Socket.IO.
 * Rooms: `user:<id>` for personal events, `listing:<id>` for everyone viewing a listing.
 */
const { Server } = require('socket.io');
const { userFromToken } = require('./middleware/auth');
const config = require('./config');

let io = null;

function initSocket(httpServer) {
  io = new Server(httpServer, { cors: { origin: config.corsOrigins.length ? config.corsOrigins : '*' } });

  io.use(async (socket, next) => {
    try {
      socket.user = await userFromToken(socket.handshake.auth?.token);
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.user._id}`);
    socket.on('listing:watch', (id) => typeof id === 'string' && socket.join(`listing:${id}`));
    socket.on('listing:unwatch', (id) => typeof id === 'string' && socket.leave(`listing:${id}`));
  });

  return io;
}

function emitToUser(userId, event, payload) {
  io?.to(`user:${userId}`).emit(event, payload);
}

function emitToListing(listingId, event, payload) {
  io?.to(`listing:${listingId}`).emit(event, payload);
}

function closeSocket() {
  io?.close();
  io = null;
}

module.exports = { initSocket, emitToUser, emitToListing, closeSocket };
