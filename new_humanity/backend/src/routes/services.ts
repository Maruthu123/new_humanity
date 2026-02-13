import { Router, Response } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { AuthRequest, authenticate, requireWorkspace } from '../middleware/auth';

const router = Router();

router.use(authenticate);
router.use(requireWorkspace);

// Get all services
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const services = await prisma.service.findMany({
      where: { workspaceId: req.user!.workspaceId! },
      include: {
        availabilities: {
          orderBy: { dayOfWeek: 'asc' },
        },
        _count: {
          select: { bookings: true },
        },
      },
      orderBy: { name: 'asc' },
    });
    
    res.json({ services });
  } catch (error) {
    console.error('Get services error:', error);
    res.status(500).json({ error: 'Failed to get services' });
  }
});

// Get single service
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const service = await prisma.service.findUnique({
      where: { id: req.params.id },
      include: {
        availabilities: true,
        _count: {
          select: { bookings: true },
        },
      },
    });
    
    if (!service) {
      return res.status(404).json({ error: 'Service not found' });
    }
    
    res.json({ service });
  } catch (error) {
    console.error('Get service error:', error);
    res.status(500).json({ error: 'Failed to get service' });
  }
});

// Create service
router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      name: z.string().min(1),
      description: z.string().optional(),
      duration: z.number().int().positive().default(60),
      locationType: z.enum(['ONLINE', 'IN_PERSON', 'PHONE']).default('ONLINE'),
      location: z.string().optional(),
      price: z.number().nonnegative().optional(),
      currency: z.string().default('USD'),
      color: z.string().optional(),
      availabilities: z.array(
        z.object({
          dayOfWeek: z.number().int().min(0).max(6),
          startTime: z.string(),
          endTime: z.string(),
          isAvailable: z.boolean().default(true),
          location: z.string().optional(),
        })
      ).optional(),
    });
    
    const data = schema.parse(req.body);
    
    const service = await prisma.service.create({
      data: {
        workspaceId: req.user!.workspaceId!,
        name: data.name,
        description: data.description,
        duration: data.duration,
        locationType: data.locationType,
        location: data.location,
        price: data.price,
        currency: data.currency,
        color: data.color,
        availabilities: data.availabilities
          ? {
              create: data.availabilities.map((a) => ({
                dayOfWeek: a.dayOfWeek,
                startTime: a.startTime,
                endTime: a.endTime,
                isAvailable: a.isAvailable,
                location: a.location,
              })),
            }
          : undefined,
      },
      include: { availabilities: true },
    });
    
    res.status(201).json({ service });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Create service error:', error);
    res.status(500).json({ error: 'Failed to create service' });
  }
});

// Update service
router.patch('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      name: z.string().min(1).optional(),
      description: z.string().optional().nullable(),
      duration: z.number().int().positive().optional(),
      locationType: z.enum(['ONLINE', 'IN_PERSON', 'PHONE']).optional(),
      location: z.string().optional().nullable(),
      price: z.number().nonnegative().optional().nullable(),
      color: z.string().optional().nullable(),
      isActive: z.boolean().optional(),
    });
    
    const data = schema.parse(req.body);
    
    const service = await prisma.service.update({
      where: { id: req.params.id },
      data,
    });
    
    res.json({ service });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Update service error:', error);
    res.status(500).json({ error: 'Failed to update service' });
  }
});

// Update service availability
router.patch('/:id/availability', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      availabilities: z.array(
        z.object({
          id: z.string().uuid().optional(),
          dayOfWeek: z.number().int().min(0).max(6),
          startTime: z.string(),
          endTime: z.string(),
          isAvailable: z.boolean().default(true),
          location: z.string().optional(),
        })
      ),
    });
    
    const { availabilities } = schema.parse(req.body);
    
    // Delete existing availabilities
    await prisma.availability.deleteMany({
      where: { serviceId: req.params.id },
    });
    
    // Create new availabilities
    const service = await prisma.service.update({
      where: { id: req.params.id },
      data: {
        availabilities: {
          create: availabilities.map((a) => ({
            dayOfWeek: a.dayOfWeek,
            startTime: a.startTime,
            endTime: a.endTime,
            isAvailable: a.isAvailable,
            location: a.location,
          })),
        },
      },
      include: { availabilities: true },
    });
    
    res.json({ service });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Update availability error:', error);
    res.status(500).json({ error: 'Failed to update availability' });
  }
});

// Delete service
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    await prisma.service.delete({
      where: { id: req.params.id },
    });
    
    res.json({ message: 'Service deleted successfully' });
  } catch (error) {
    console.error('Delete service error:', error);
    res.status(500).json({ error: 'Failed to delete service' });
  }
});

// Toggle service active status
router.patch('/:id/toggle-active', async (req: AuthRequest, res: Response) => {
  try {
    const service = await prisma.service.findUnique({
      where: { id: req.params.id },
    });
    
    if (!service) {
      return res.status(404).json({ error: 'Service not found' });
    }
    
    const updated = await prisma.service.update({
      where: { id: req.params.id },
      data: { isActive: !service.isActive },
    });
    
    res.json({ 
      service: updated,
      message: `Service ${updated.isActive ? 'activated' : 'deactivated'}`,
    });
  } catch (error) {
    console.error('Toggle service error:', error);
    res.status(500).json({ error: 'Failed to toggle service status' });
  }
});

export default router;
