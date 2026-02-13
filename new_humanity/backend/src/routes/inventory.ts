import { Router, Response } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { AuthRequest, authenticate, requireWorkspace } from '../middleware/auth';

const router = Router();

router.use(authenticate);
router.use(requireWorkspace);

// Get all inventory items
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const { lowStock, search } = req.query as {
      lowStock?: string;
      search?: string;
    };
    
    const where: any = {
      workspaceId: req.user!.workspaceId!,
    };
    
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { sku: { contains: search, mode: 'insensitive' } },
      ];
    }
    
    let items = await prisma.inventoryItem.findMany({
      where,
      include: {
        _count: { select: { usageRecords: true } },
      },
      orderBy: { name: 'asc' },
    });
    
    // Filter low stock if requested
    if (lowStock === 'true') {
      items = items.filter((item) => item.currentQuantity <= item.minQuantity);
    }
    
    res.json({ items });
  } catch (error) {
    console.error('Get inventory error:', error);
    res.status(500).json({ error: 'Failed to get inventory' });
  }
});

// Get single inventory item
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const item = await prisma.inventoryItem.findUnique({
      where: { id: req.params.id },
      include: {
        usageRecords: {
          include: {
            booking: {
              include: { contact: true },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });
    
    if (!item) {
      return res.status(404).json({ error: 'Item not found' });
    }
    
    res.json({ item });
  } catch (error) {
    console.error('Get inventory item error:', error);
    res.status(500).json({ error: 'Failed to get inventory item' });
  }
});

// Create inventory item
router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      name: z.string().min(1),
      sku: z.string().optional(),
      description: z.string().optional(),
      currentQuantity: z.number().int().nonnegative().default(0),
      unit: z.string().optional(),
      minQuantity: z.number().int().nonnegative().default(10),
      costPerUnit: z.number().nonnegative().optional(),
    });
    
    const data = schema.parse(req.body);
    
    const item = await prisma.inventoryItem.create({
      data: {
        workspaceId: req.user!.workspaceId!,
        ...data,
      },
    });
    
    res.status(201).json({ item });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Create inventory item error:', error);
    res.status(500).json({ error: 'Failed to create inventory item' });
  }
});

// Update inventory item
router.patch('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      name: z.string().min(1).optional(),
      sku: z.string().optional().nullable(),
      description: z.string().optional().nullable(),
      currentQuantity: z.number().int().nonnegative().optional(),
      unit: z.string().optional().nullable(),
      minQuantity: z.number().int().nonnegative().optional(),
      costPerUnit: z.number().nonnegative().optional().nullable(),
      isActive: z.boolean().optional(),
    });
    
    const data = schema.parse(req.body);
    
    const item = await prisma.inventoryItem.update({
      where: { id: req.params.id },
      data,
    });
    
    // Check for low stock alert
    if (item.currentQuantity <= item.minQuantity) {
      // Log low stock event (automation will handle alerts)
    }
    
    res.json({ item });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Update inventory item error:', error);
    res.status(500).json({ error: 'Failed to update inventory item' });
  }
});

// Record inventory usage
router.post('/:id/usage', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      quantityUsed: z.number().positive(),
      bookingId: z.string().uuid().optional(),
      notes: z.string().optional(),
    });
    
    const data = schema.parse(req.body);
    
    // Update inventory
    const item = await prisma.inventoryItem.update({
      where: { id: req.params.id },
      data: {
        currentQuantity: {
          decrement: data.quantityUsed,
        },
      },
    });
    
    // Create usage record
    const usage = await prisma.inventoryUsage.create({
      data: {
        inventoryItemId: req.params.id,
        bookingId: data.bookingId,
        quantityUsed: data.quantityUsed,
        notes: data.notes,
      },
    });
    
    // Check for low stock
    if (item.currentQuantity - data.quantityUsed <= item.minQuantity) {
      // Trigger low stock automation
    }
    
    res.status(201).json({ item, usage });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Record inventory usage error:', error);
    res.status(500).json({ error: 'Failed to record usage' });
  }
});

// Restock inventory
router.post('/:id/restock', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      quantity: z.number().positive(),
      notes: z.string().optional(),
    });
    
    const data = schema.parse(req.body);
    
    const item = await prisma.inventoryItem.update({
      where: { id: req.params.id },
      data: {
        currentQuantity: {
          increment: data.quantity,
        },
        lastRestockedAt: new Date(),
      },
    });
    
    res.json({ item });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Restock inventory error:', error);
    res.status(500).json({ error: 'Failed to restock' });
  }
});

// Get low stock alerts
router.get('/alerts/low-stock', async (req: AuthRequest, res: Response) => {
  try {
    const items = await prisma.inventoryItem.findMany({
      where: {
        workspaceId: req.user!.workspaceId!,
        currentQuantity: { lte: prisma.inventoryItem.fields.minQuantity },
        isActive: true,
      },
    });
    
    res.json({ items });
  } catch (error) {
    console.error('Get low stock alerts error:', error);
    res.status(500).json({ error: 'Failed to get alerts' });
  }
});

// Delete inventory item
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    await prisma.inventoryItem.delete({
      where: { id: req.params.id },
    });
    
    res.json({ message: 'Item deleted successfully' });
  } catch (error) {
    console.error('Delete inventory item error:', error);
    res.status(500).json({ error: 'Failed to delete item' });
  }
});

export default router;
