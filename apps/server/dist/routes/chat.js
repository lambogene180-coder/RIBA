import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
const prisma = new PrismaClient();
function authMiddleware(req, res, next) {
    const header = req.headers.authorization;
    if (!header)
        return res.status(401).json({ error: 'missing_auth' });
    const [, token] = header.split(' ');
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'dev_secret');
        const sub = typeof decoded === 'object' && decoded && 'sub' in decoded ? decoded.sub : undefined;
        const userId = typeof sub === 'string' ? parseInt(sub, 10) : sub;
        if (!userId || Number.isNaN(userId))
            return res.status(401).json({ error: 'invalid_token' });
        req.userId = userId;
        next();
    }
    catch (e) {
        return res.status(401).json({ error: 'invalid_token' });
    }
}
const createConversationSchema = z.object({
    participantIds: z.array(z.number()).min(1),
});
const sendMessageSchema = z.object({
    conversationId: z.number(),
    text: z.string().optional(),
    attachmentUrl: z.string().url().optional(),
    replyToId: z.number().optional(),
});
export default function chatRouter(io) {
    const router = Router();
    router.use(authMiddleware);
    router.post('/conversations', async (req, res) => {
        const parsed = createConversationSchema.safeParse(req.body);
        if (!parsed.success)
            return res.status(400).json(parsed.error);
        const userId = req.userId;
        const participantIds = Array.from(new Set([userId, ...parsed.data.participantIds]));
        const conversation = await prisma.conversation.create({
            data: {
                participants: {
                    create: participantIds.map((pid) => ({ userId: pid })),
                },
            },
            include: { participants: true },
        });
        res.json(conversation);
    });
    router.get('/conversations', async (req, res) => {
        const userId = req.userId;
        const conversations = await prisma.conversation.findMany({
            where: { participants: { some: { userId } } },
            include: {
                participants: { include: { user: true } },
                messages: { orderBy: { createdAt: 'desc' }, take: 1 },
            },
        });
        res.json(conversations);
    });
    router.post('/messages', async (req, res) => {
        const parsed = sendMessageSchema.safeParse(req.body);
        if (!parsed.success)
            return res.status(400).json(parsed.error);
        const userId = req.userId;
        const { conversationId, text, attachmentUrl, replyToId } = parsed.data;
        const message = await prisma.message.create({
            data: { conversationId, senderId: userId, text, attachmentUrl, replyToId },
            include: { sender: true },
        });
        io.to(`conversation:${conversationId}`).emit('message:new', message);
        // auto-mark read for sender
        await prisma.messageRead.create({ data: { messageId: message.id, userId } });
        res.json(message);
    });
    router.get('/messages/:conversationId', async (req, res) => {
        const userId = req.userId;
        const conversationId = Number(req.params.conversationId);
        const isParticipant = await prisma.conversationParticipant.findFirst({
            where: { conversationId, userId },
        });
        if (!isParticipant)
            return res.status(403).json({ error: 'forbidden' });
        const messages = await prisma.message.findMany({
            where: { conversationId },
            orderBy: { createdAt: 'desc' },
            take: 50,
        });
        res.json(messages);
    });
    router.post('/messages/:conversationId/read', async (req, res) => {
        const userId = req.userId;
        const conversationId = Number(req.params.conversationId);
        const lastMessageId = Number(req.body.lastMessageId || 0);
        if (!lastMessageId)
            return res.status(400).json({ error: 'missing_lastMessageId' });
        const messageIds = (await prisma.message.findMany({
            where: { conversationId, id: { lte: lastMessageId }, senderId: { not: userId } },
            select: { id: true },
        })).map(m => m.id);
        if (messageIds.length) {
            await prisma.messageRead.createMany({
                data: messageIds.map(id => ({ messageId: id, userId })),
            });
            io.to(`conversation:${conversationId}`).emit('message:read', { userId, lastMessageId });
        }
        res.json({ ok: true, count: messageIds.length });
    });
    router.post('/messages/:messageId/react', async (req, res) => {
        const userId = req.userId;
        const messageId = Number(req.params.messageId);
        const emoji = String(req.body.emoji || '👍');
        const reaction = await prisma.messageReaction.upsert({
            where: { messageId_userId_emoji: { messageId, userId, emoji } },
            create: { messageId, userId, emoji },
            update: {},
        });
        res.json(reaction);
    });
    router.post('/presence/join', async (req, res) => {
        const userId = req.userId;
        const conversationId = Number(req.body.conversationId);
        const room = `conversation:${conversationId}`;
        io.sockets.sockets.forEach((s) => {
            if (s.userId === userId)
                s.join(room);
        });
        res.json({ ok: true });
    });
    // typing indicators via socket namespace
    io.on('connection', (socket) => {
        socket.on('typing:start', ({ conversationId }) => {
            socket.to(`conversation:${conversationId}`).emit('typing', { userId: socket.userId, isTyping: true });
        });
        socket.on('typing:stop', ({ conversationId }) => {
            socket.to(`conversation:${conversationId}`).emit('typing', { userId: socket.userId, isTyping: false });
        });
    });
    return router;
}
