// server.js
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app    = express();
const server = http.createServer(app);
const io     = new Server(server, {
  cors: { origin: '*' }
});

io.on('connection', socket => {
  // expect ?roomId=1234567890
  const { roomId } = socket.handshake.query;
  console.log(`New socket connection: id=${socket.id}, roomId=${roomId}`);
  if (!roomId) return socket.disconnect(true);

  socket.join(roomId);

  // notify existing peer that a new client has joined
  const room = io.sockets.adapter.rooms.get(roomId);
  if (room && room.size > 1) {
    socket.to(roomId).emit('peer-joined');
  }

  // relay offers → answers
  socket.on('offer', payload => {
    console.log(`Received offer from ${socket.id} for room ${roomId}`, payload);
    socket.to(roomId).emit('offer', payload);
  });
  socket.on('answer', payload => {
    console.log(`Received answer from ${socket.id} for room ${roomId}`, payload);
    socket.to(roomId).emit('answer', payload);
  });

  // when everyone leaves, automatically clean up the room
  socket.on('disconnect', () => {
    const room = io.sockets.adapter.rooms.get(roomId);
    if (!room || room.size === 0) {
      // here you could log or trigger any cleanup logic
      console.log(`Room ${roomId} closed`);
    }
  });
});

const PORT = process.env.PORT || 5004;
server.listen(PORT, () => console.log(`Signaling server running on ${PORT}`));