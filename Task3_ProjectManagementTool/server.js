require('dotenv').config();
const http = require('http');
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const Project = require('./models/Project');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.set('io', io);

app.use(express.json());
app.use(express.static('public'));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/projects', require('./routes/projects'));
app.use('/api/tasks', require('./routes/tasks'));

// Only logged-in users can connect to sockets
io.use((socket, next) => {
  try {
    const payload = jwt.verify(socket.handshake.auth.token, process.env.JWT_SECRET);
    socket.userId = payload.id;
    next();
  } catch {
    next(new Error('Unauthorized'));
  }
});

io.on('connection', socket => {
  // Personal room for notifications
  socket.join('user:' + socket.userId);

  // Join a project room only if the user is a member
  socket.on('join-project', async projectId => {
    try {
      const project = await Project.findById(projectId);
      if (project && project.members.some(m => String(m) === socket.userId)) {
        socket.join('project:' + projectId);
      }
    } catch (err) {
      console.log('JOIN ERROR:', err.message);
    }
  });
});

const PORT = process.env.PORT || 5000;

mongoose.connect(process.env.MONGO_URI)
  .then(() => {
    console.log('MongoDB connected');
    server.listen(PORT, () => console.log(`Server: http://localhost:${PORT}`));
  })
  .catch(err => console.error('Database error:', err.message));