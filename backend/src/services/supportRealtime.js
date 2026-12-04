const { Server } = require('socket.io');
const { verifyToken, getUserById } = require('./auth.service');
const env = require('../config/env');

const roomFor = id => `support:user:${id}`;
const adminRoom = 'support:admins';

function attachSupportRealtime(server) {
  const io = new Server(server, {
    maxHttpBufferSize: 4096,
    serveClient: false,
    allowRequest(req, callback) {
      const { origin, host } = req.headers;
      callback(null, !origin || origin === `https://${host}` || origin === `http://${host}` || env.corsOrigins.includes(origin));
    },
  });
  io.use(async (socket, next) => {
    try {
      const payload = verifyToken(socket.handshake.auth.token);
      const user = await getUserById(payload.sub);
      if (!user || user.blocked || (user.role !== 'admin' && user.activeSessionId && payload.sid !== user.activeSessionId)) {
        return next(new Error('Sign in to support chat.'));
      }
      socket.data.room = user.role === 'admin' ? adminRoom : roomFor(user._id);
      return next();
    } catch {
      return next(new Error('Sign in to support chat.'));
    }
  });
  io.on('connection', socket => socket.join(socket.data.room));
  return io;
}

function notifySupportMessage(io, thread) {
  // Send a refresh hint only. Reading messages and files still requires HTTP authorization.
  io?.to(roomFor(thread.user)).emit('support:message');
  io?.to(adminRoom).emit('support:message', String(thread._id));
}

module.exports = { attachSupportRealtime, notifySupportMessage };
