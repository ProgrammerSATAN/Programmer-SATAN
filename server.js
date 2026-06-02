const express = require('express');
const http = require('http');
const socketIO = require('socket.io');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = socketIO(server, {
  cors: {
    origin: process.env.PLATFORM_URL || "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/streams', require('./routes/streams'));
app.use('/api/payments', require('./routes/payments'));
app.use('/api/users', require('./routes/users'));
app.use('/api/monetization', require('./routes/monetization'));

const activeStreams = new Map();
const activeUsers = new Map();

io.on('connection', (socket) => {
  console.log(`[${new Date().toISOString()}] User connected: ${socket.id}`);

  socket.on('start-stream', (data) => {
    const { streamId, streamerId, title, description } = data;
    activeStreams.set(streamId, {
      streamerId,
      title,
      description,
      viewers: 0,
      startTime: new Date(),
      totalDonations: 0,
      socketId: socket.id
    });
    io.emit('stream-started', { streamId, title, description, streamerId });
    console.log(`[STREAM] Started: ${streamId}`);
  });

  socket.on('join-stream', (data) => {
    const { streamId, userId, username } = data;
    socket.join(`stream-${streamId}`);
    if (activeStreams.has(streamId)) {
      let stream = activeStreams.get(streamId);
      stream.viewers += 1;
      activeStreams.set(streamId, stream);
    }
    activeUsers.set(socket.id, { userId, username, streamId });
    io.to(`stream-${streamId}`).emit('viewer-joined', { username, viewerCount: activeStreams.get(streamId)?.viewers });
  });

  socket.on('leave-stream', (data) => {
    const { streamId } = data;
    socket.leave(`stream-${streamId}`);
    if (activeStreams.has(streamId)) {
      let stream = activeStreams.get(streamId);
      stream.viewers = Math.max(0, stream.viewers - 1);
      activeStreams.set(streamId, stream);
    }
    io.to(`stream-${streamId}`).emit('viewer-left', { viewerCount: activeStreams.get(streamId)?.viewers });
    activeUsers.delete(socket.id);
  });

  socket.on('chat-message', (data) => {
    const { streamId, message, username, userId } = data;
    io.to(`stream-${streamId}`).emit('new-chat-message', {
      username,
      userId,
      message,
      timestamp: new Date()
    });
  });

  socket.on('send-donation', (data) => {
    const { streamId, amount, message, username, donorId } = data;
    if (activeStreams.has(streamId)) {
      let stream = activeStreams.get(streamId);
      stream.totalDonations += amount;
      activeStreams.set(streamId, stream);
    }
    io.to(`stream-${streamId}`).emit('donation-received', {
      username,
      amount,
      message,
      donorId,
      timestamp: new Date()
    });
    console.log(`[DONATION] ${username} donated $${amount} to stream ${streamId}`);
  });

  socket.on('send-virtual-gift', (data) => {
    const { streamId, giftId, giftName, giftValue, username, userId } = data;
    io.to(`stream-${streamId}`).emit('virtual-gift-received', {
      giftId,
      giftName,
      giftValue,
      username,
      userId,
      timestamp: new Date()
    });
  });

  socket.on('create-poll', (data) => {
    const { streamId, question, options, duration } = data;
    const pollId = `poll-${Date.now()}`;
    io.to(`stream-${streamId}`).emit('poll-created', {
      pollId,
      question,
      options,
      duration,
      createdAt: new Date()
    });
  });

  socket.on('vote-poll', (data) => {
    const { streamId, pollId, optionIndex, userId } = data;
    io.to(`stream-${streamId}`).emit('poll-vote-received', {
      pollId,
      optionIndex,
      userId
    });
  });

  socket.on('submit-question', (data) => {
    const { streamId, question, username, userId } = data;
    io.to(`stream-${streamId}`).emit('new-question', {
      question,
      username,
      userId,
      timestamp: new Date(),
      answered: false
    });
  });

  socket.on('subscribe', (data) => {
    const { streamId, subscriptionTier, username, userId } = data;
    io.to(`stream-${streamId}`).emit('new-subscriber', {
      username,
      userId,
      subscriptionTier,
      timestamp: new Date()
    });
    console.log(`[SUBSCRIPTION] ${username} subscribed to tier: ${subscriptionTier}`);
  });

  socket.on('end-stream', (data) => {
    const { streamId } = data;
    io.to(`stream-${streamId}`).emit('stream-ended', {
      streamId,
      totalViewers: activeStreams.get(streamId)?.viewers,
      totalDonations: activeStreams.get(streamId)?.totalDonations,
      duration: new Date() - activeStreams.get(streamId)?.startTime
    });
    activeStreams.delete(streamId);
    console.log(`[STREAM] Ended: ${streamId}`);
  });

  socket.on('disconnect', () => {
    activeUsers.delete(socket.id);
    console.log(`[${new Date().toISOString()}] User disconnected: ${socket.id}`);
  });
});

process.on('unhandledRejection', (err) => {
  console.error('Unhandled Rejection:', err);
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`🚀 Interactive Streaming Server running on port ${PORT}`);
});

module.exports = { app, io, activeStreams };
