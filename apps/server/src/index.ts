import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import jwt from 'jsonwebtoken';
import authRouter from './routes/auth';
import chatRouter from './routes/chat';
import uploadRouter from './routes/upload';

const app = express();
const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: '*',
  },
});

app.use(cors());
app.use(express.json());
import path from 'path';
import fs from 'fs';
const uploadsDir = path.join(process.cwd(), 'uploads');
try { fs.mkdirSync(uploadsDir, { recursive: true }); } catch {}
app.use('/uploads', express.static(uploadsDir));

// request logging
app.use((req: Request, _res: Response, next: NextFunction) => {
  console.log(`${req.method} ${req.path}`);
  next();
});

app.get('/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'riba-server' });
});

app.use('/api/auth', authRouter);
app.use('/api/chat', chatRouter(io));
app.use('/api/upload', uploadRouter);

// authenticate sockets and attach userId
io.use((socket, next) => {
  try {
    const token = (socket.handshake as any)?.auth?.token
      || (socket.handshake.headers?.authorization?.split(' ')[1]);
    if (!token) return next(new Error('unauthorized'));
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'dev_secret');
    const sub = typeof decoded === 'object' && decoded && 'sub' in decoded ? (decoded as any).sub : undefined;
    const userId = typeof sub === 'string' ? parseInt(sub, 10) : sub;
    if (!userId || Number.isNaN(userId)) return next(new Error('unauthorized'));
    (socket as any).userId = userId;
    next();
  } catch {
    next(new Error('unauthorized'));
  }
});

io.on('connection', (socket) => {
  console.log('socket connected', socket.id);
  const userId = (socket as any).userId as number | undefined;
  if (userId) {
    socket.join(`user:${userId}`);
  }

  // WebRTC signaling relayed via conversation rooms
  socket.on('webrtc:offer', ({ conversationId, sdp }) => {
    socket.to(`conversation:${conversationId}`).emit('webrtc:offer', { fromUserId: userId, sdp });
  });
  socket.on('webrtc:answer', ({ conversationId, sdp }) => {
    socket.to(`conversation:${conversationId}`).emit('webrtc:answer', { fromUserId: userId, sdp });
  });
  socket.on('webrtc:candidate', ({ conversationId, candidate }) => {
    socket.to(`conversation:${conversationId}`).emit('webrtc:candidate', { fromUserId: userId, candidate });
  });

  socket.on('disconnect', () => console.log('socket disconnected', socket.id));
});

const port = process.env.PORT || 4000;
server.listen(port, () => {
  console.log(`RIBA server listening on http://localhost:${port}`);
});
