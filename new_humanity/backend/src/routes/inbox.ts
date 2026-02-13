import { Router, Response } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { AuthRequest, authenticate, requireWorkspace } from '../middleware/auth';
import { sendMessage } from '../services/communication';

const router = Router();

router.use(authenticate);
router.use(requireWorkspace);

// Get all conversations
router.get('/conversations', async (req: AuthRequest, res: Response) => {
  try {
    const { status, channel, page = '1', limit = '20' } = req.query as {
      status?: string;
      channel?: string;
      page?: string;
      limit?: string;
    };
    
    const where: any = {
      workspaceId: req.user!.workspaceId!,
    };
    
    if (status) {
      where.status = status;
    }
    
    if (channel) {
      where.channel = channel;
    }
    
    const [conversations, total] = await Promise.all([
      prisma.conversation.findMany({
        where,
        include: {
          contact: true,
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
        orderBy: [{ lastMessageAt: 'desc' }, { createdAt: 'desc' }],
        skip: (parseInt(page) - 1) * parseInt(limit),
        take: parseInt(limit),
      }),
      prisma.conversation.count({ where }),
    ]);
    
    res.json({
      conversations,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    console.error('Get conversations error:', error);
    res.status(500).json({ error: 'Failed to get conversations' });
  }
});

// Get single conversation with messages
router.get('/conversations/:id', async (req: AuthRequest, res: Response) => {
  try {
    const conversation = await prisma.conversation.findUnique({
      where: { id: req.params.id },
      include: {
        contact: true,
        messages: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    
    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found' });
    }
    
    // Mark as read
    await prisma.conversation.update({
      where: { id: req.params.id },
      data: { unreadCount: 0 },
    });
    
    res.json({ conversation });
  } catch (error) {
    console.error('Get conversation error:', error);
    res.status(500).json({ error: 'Failed to get conversation' });
  }
});

// Send message in conversation
router.post('/conversations/:id/messages', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      content: z.string().min(1),
      channel: z.enum(['EMAIL', 'SMS']).optional(),
    });
    
    const data = schema.parse(req.body);
    
    const conversation = await prisma.conversation.findUnique({
      where: { id: req.params.id },
      include: { contact: true },
    });
    
    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found' });
    }
    
    // Create message
    const message = await prisma.message.create({
      data: {
        conversationId: req.params.id,
        senderType: 'STAFF',
        senderId: req.user!.id,
        content: data.content,
        isAutomated: false,
      },
    });
    
    // Update conversation
    await prisma.conversation.update({
      where: { id: req.params.id },
      data: {
        lastMessageAt: new Date(),
        status: 'IN_PROGRESS',
      },
    });
    
    // Send via integration if channel specified
    if (data.channel) {
      await sendMessage({
        workspaceId: req.user!.workspaceId!,
        channel: data.channel,
        to: conversation.contact.email || conversation.contact.phone,
        subject: conversation.subject,
        content: data.content,
      });
    }
    
    res.status(201).json({ message });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Send message error:', error);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

// Update conversation status
router.patch('/conversations/:id/status', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      status: z.enum(['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED']),
      staffAssignedId: z.string().uuid().optional().nullable(),
    });
    
    const data = schema.parse(req.body);
    
    const conversation = await prisma.conversation.update({
      where: { id: req.params.id },
      data,
    });
    
    res.json({ conversation });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Update conversation status error:', error);
    res.status(500).json({ error: 'Failed to update conversation status' });
  }
});

// Get unread count
router.get('/unread-count', async (req: AuthRequest, res: Response) => {
  try {
    const unreadCount = await prisma.conversation.count({
      where: {
        workspaceId: req.user!.workspaceId!,
        unreadCount: { gt: 0 },
      },
    });
    
    res.json({ unreadCount });
  } catch (error) {
    console.error('Get unread count error:', error);
    res.status(500).json({ error: 'Failed to get unread count' });
  }
});

export default router;
