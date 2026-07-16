const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

// Merkt sich, wer in welchem Raum ist: { raumName: Set(socketId) }
const rooms = new Map();
// Merkt sich Anzeigenamen: { socketId: name }
const names = new Map();

io.on('connection', (socket) => {

  socket.on('join-room', ({ room, name }) => {
    socket.join(room);
    names.set(socket.id, name || 'Unbekannt');

    if (!rooms.has(room)) rooms.set(room, new Set());
    const roomSet = rooms.get(room);

    // Liste der bereits im Raum befindlichen Nutzer an den neuen Nutzer schicken
    const existingUsers = Array.from(roomSet).map((id) => ({
      id,
      name: names.get(id),
    }));
    socket.emit('existing-users', existingUsers);

    roomSet.add(socket.id);
    socket.data.room = room;

    // Allen anderen im Raum mitteilen, dass ein neuer Nutzer da ist
    socket.to(room).emit('user-joined', { id: socket.id, name: names.get(socket.id) });
  });

  // WebRTC-Signalisierung (Angebote, Antworten, ICE-Kandidaten) einfach weiterreichen
  socket.on('signal', ({ targetId, data }) => {
    io.to(targetId).emit('signal', { from: socket.id, data });
  });

  socket.on('chat-message', ({ room, message }) => {
    io.to(room).emit('chat-message', {
      from: names.get(socket.id) || 'Unbekannt',
      message,
      time: Date.now(),
    });
  });

  socket.on('disconnect', () => {
    const room = socket.data.room;
    if (room && rooms.has(room)) {
      rooms.get(room).delete(socket.id);
      if (rooms.get(room).size === 0) rooms.delete(room);
    }
    socket.to(room).emit('user-left', { id: socket.id });
    names.delete(socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server läuft auf http://localhost:${PORT}`);
});
