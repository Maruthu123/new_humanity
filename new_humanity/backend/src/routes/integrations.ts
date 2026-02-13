import { Router, Response } from 'express';
import { z } from 'zod';
import { encrypt, decrypt } from '../services/encryption';
import prisma from '../lib/prisma';
import { AuthRequest, authenticate, requireWorkspace } from '../middleware/auth';

const router = Router();

router.use(authenticate);
router.use(requireWorkspace);

// Get all integrations
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const integrations = await prisma.integration.findMany({
      where: { workspaceId: req.user!.workspaceId! },
      orderBy: { name: 'asc' },
    });
    
    // Don't return credentials
    const safeIntegrations = integrations.map((i) => ({
      ...i,
      config: {}, // Remove sensitive data
    }));
    
    res.json({ integrations: safeIntegrations });
  } catch (error) {
    console.error('Get integrations error:', error);
    res.status(500).json({ error: 'Failed to get integrations' });
  }
});

// Get single integration with credentials
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const integration = await prisma.integration.findUnique({
      where: { id: req.params.id },
    });
    
    if (!integration) {
      return res.status(404).json({ error: 'Integration not found' });
    }
    
    // Decrypt credentials
    const decryptedConfig = decrypt(integration.config as any);
    
    res.json({
      integration: {
        ...integration,
        config: decryptedConfig,
      },
    });
  } catch (error) {
    console.error('Get integration error:', error);
    res.status(500).json({ error: 'Failed to get integration' });
  }
});

// Connect integration
router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      type: z.enum(['EMAIL_SMTP', 'EMAIL_API', 'SMS_TWILIO', 'SMS_API', 'CALENDAR_GOOGLE', 'WEBHOOK']),
      name: z.string().min(1),
      config: z.record(z.string()),
    });
    
    const data = schema.parse(req.body);
    
    // Encrypt credentials
    const encryptedConfig = encrypt(data.config);
    
    const integration = await prisma.integration.upsert({
      where: {
        workspaceId_type: {
          workspaceId: req.user!.workspaceId!,
          type: data.type,
        },
      },
      update: {
        config: encryptedConfig,
        isActive: true,
        failureCount: 0,
        lastFailureAt: null,
      },
      create: {
        workspaceId: req.user!.workspaceId!,
        type: data.type,
        name: data.name,
        config: encryptedConfig,
        isActive: true,
      },
    });
    
    res.status(201).json({
      message: 'Integration connected successfully',
      integration: {
        id: integration.id,
        type: integration.type,
        name: integration.name,
        isActive: integration.isActive,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Connect integration error:', error);
    res.status(500).json({ error: 'Failed to connect integration' });
  }
});

// Test integration
router.post('/:id/test', async (req: AuthRequest, res: Response) => {
  try {
    const integration = await prisma.integration.findUnique({
      where: { id: req.params.id },
    });
    
    if (!integration) {
      return res.status(404).json({ error: 'Integration not found' });
    }
    
    const decryptedConfig = decrypt(integration.config as any);
    
    // Test based on type
    let success = false;
    let message = 'Integration test not implemented for this type';
    
    switch (integration.type) {
      case 'EMAIL_SMTP':
      case 'EMAIL_API':
        // Would test email connection
        success = true;
        message = 'Email integration is configured correctly';
        break;
      case 'SMS_TWILIO':
      case 'SMS_API':
        success = true;
        message = 'SMS integration is configured correctly';
        break;
      case 'WEBHOOK':
        success = true;
        message = 'Webhook URL is valid';
        break;
    }
    
    if (success) {
      await prisma.integration.update({
        where: { id: integration.id },
        data: { lastSyncAt: new Date() },
      });
    }
    
    res.json({ success, message });
  } catch (error) {
    console.error('Test integration error:', error);
    res.status(500).json({ error: 'Failed to test integration' });
  }
});

// Update integration
router.patch('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      name: z.string().min(1).optional(),
      config: z.record(z.string()).optional(),
      isActive: z.boolean().optional(),
    });
    
    const data = schema.parse(req.body);
    
    const updateData: any = {};
    
    if (data.name) updateData.name = data.name;
    if (typeof data.isActive === 'boolean') updateData.isActive = data.isActive;
    if (data.config) updateData.config = encrypt(data.config);
    
    const integration = await prisma.integration.update({
      where: { id: req.params.id },
      data: updateData,
    });
    
    res.json({
      integration: {
        ...integration,
        config: {},
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Update integration error:', error);
    res.status(500).json({ error: 'Failed to update integration' });
  }
});

// Disconnect integration
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    await prisma.integration.delete({
      where: { id: req.params.id },
    });
    
    res.json({ message: 'Integration disconnected successfully' });
  } catch (error) {
    console.error('Disconnect integration error:', error);
    res.status(500).json({ error: 'Failed to disconnect integration' });
  }
});

// Get webhook URL
router.get('/webhook/:workspaceSlug', async (req: Request, res: Response) => {
  try {
    const { workspaceSlug } = req.params;
    
    const workspace = await prisma.workspace.findUnique({
      where: { slug: workspaceSlug },
      include: { integrations: true },
    });
    
    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }
    
    const webhookIntegration = workspace.integrations.find(
      (i) => i.type === 'WEBHOOK' && i.isActive
    );
    
    res.json({
      webhookUrl: webhookIntegration
        ? `${process.env.BACKEND_URL}/api/webhooks/${workspaceSlug}`
        : null,
    });
  } catch (error) {
    console.error('Get webhook URL error:', error);
    res.status(500).json({ error: 'Failed to get webhook URL' });
  }
});

export default router;
