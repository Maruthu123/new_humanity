import { Router, Response } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import prisma from '../lib/prisma';
import { AuthRequest, authenticate, requireWorkspace } from '../middleware/auth';
import { createAutomationEvent } from '../services/automation';

const router = Router();

router.use(authenticate);
router.use(requireWorkspace);

// Get all bookings
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const { 
      status, 
      serviceId, 
      startDate, 
      endDate, 
      page = '1', 
      limit = '20' 
    } = req.query as {
      status?: string;
      serviceId?: string;
      startDate?: string;
      endDate?: string;
      page?: string;
      limit?: string;
    };
    
    const where: any = {
      workspaceId: req.user!.workspaceId!,
    };
    
    if (status) {
      where.status = status;
    }
    
    if (serviceId) {
      where.serviceId = serviceId;
    }
    
    if (startDate || endDate) {
      where.startTime = {};
      if (startDate) where.startTime.gte = new Date(startDate);
      if (endDate) where.startTime.lte = new Date(endDate);
    }
    
    const [bookings, total] = await Promise.all([
      prisma.booking.findMany({
        where,
        include: {
          service: true,
          contact: true,
          formSubmissions: {
            include: { form: true },
          },
        },
        orderBy: { startTime: 'desc' },
        skip: (parseInt(page) - 1) * parseInt(limit),
        take: parseInt(limit),
      }),
      prisma.booking.count({ where }),
    ]);
    
    res.json({
      bookings,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    console.error('Get bookings error:', error);
    res.status(500).json({ error: 'Failed to get bookings' });
  }
});

// Get single booking
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: req.params.id },
      include: {
        service: {
          include: {
            availabilities: true,
          },
        },
        contact: true,
        formSubmissions: {
          include: { form: true },
        },
      },
    });
    
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found' });
    }
    
    res.json({ booking });
  } catch (error) {
    console.error('Get booking error:', error);
    res.status(500).json({ error: 'Failed to get booking' });
  }
});

// Create booking
router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      serviceId: z.string().uuid(),
      contactId: z.string().uuid(),
      startTime: z.string().datetime(),
      notes: z.string().optional(),
      price: z.number().optional(),
    });
    
    const data = schema.parse(req.body);
    
    // Verify service exists and belongs to workspace
    const service = await prisma.service.findUnique({
      where: { id: data.serviceId },
      include: { availabilities: true },
    });
    
    if (!service || service.workspaceId !== req.user!.workspaceId) {
      return res.status(404).json({ error: 'Service not found' });
    }
    
    // Calculate end time
    const startTime = new Date(data.startTime);
    const endTime = new Date(startTime.getTime() + service.duration * 60000);
    
    // Check for conflicts
    const conflict = await prisma.booking.findFirst({
      where: {
        serviceId: data.serviceId,
        status: { in: ['PENDING', 'CONFIRMED'] },
        OR: [
          {
            AND: [
              { startTime: { lte: startTime } },
              { endTime: { gt: startTime } },
            ],
          },
          {
            AND: [
              { startTime: { lt: endTime } },
              { endTime: { gte: endTime } },
            ],
          },
          {
            AND: [
              { startTime: { gte: startTime } },
              { endTime: { lte: endTime } },
            ],
          },
        ],
      },
    });
    
    if (conflict) {
      return res.status(400).json({ error: 'Time slot is not available' });
    }
    
    // Generate booking code
    const bookingCode = `${service.name.substring(0, 3).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
    
    const booking = await prisma.booking.create({
      data: {
        workspaceId: req.user!.workspaceId!,
        serviceId: data.serviceId,
        contactId: data.contactId,
        bookingCode,
        startTime,
        endTime,
        location: service.location,
        price: data.price || service.price,
        currency: service.currency,
        notes: data.notes,
        status: 'PENDING',
      },
      include: {
        service: true,
        contact: true,
      },
    });
    
    // Create automation event
    await createAutomationEvent({
      workspaceId: req.user!.workspaceId!,
      eventType: 'BOOKING_CREATED',
      eventData: { bookingId: booking.id },
    });
    
    res.status(201).json({ booking });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Create booking error:', error);
    res.status(500).json({ error: 'Failed to create booking' });
  }
});

// Update booking status
router.patch('/:id/status', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      status: z.enum(['PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED', 'NO_SHOW']),
      notes: z.string().optional(),
    });
    
    const data = schema.parse(req.body);
    
    const updateData: any = { status: data.status };
    
    if (data.status === 'CONFIRMED') {
      updateData.confirmedAt = new Date();
    } else if (data.status === 'CANCELLED') {
      updateData.cancelledAt = new Date();
    } else if (data.status === 'COMPLETED') {
      updateData.completedAt = new Date();
    } else if (data.status === 'NO_SHOW') {
      updateData.noShow = true;
    }
    
    if (data.notes) {
      updateData.notes = data.notes;
    }
    
    const booking = await prisma.booking.update({
      where: { id: req.params.id },
      data: updateData,
    });
    
    // Create automation event
    await createAutomationEvent({
      workspaceId: req.user!.workspaceId!,
      eventType: `BOOKING_${data.status}`,
      eventData: { bookingId: booking.id },
    });
    
    res.json({ booking });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Update booking status error:', error);
    res.status(500).json({ error: 'Failed to update booking status' });
  }
});

// Get available time slots
router.get('/availability/:serviceId', async (req: AuthRequest, res: Response) => {
  try {
    const { date } = req.query as { date: string };
    
    if (!date) {
      return res.status(400).json({ error: 'Date is required' });
    }
    
    const service = await prisma.service.findUnique({
      where: { id: req.params.serviceId },
      include: { availabilities: true },
    });
    
    if (!service) {
      return res.status(404).json({ error: 'Service not found' });
    }
    
    const targetDate = new Date(date);
    const dayOfWeek = targetDate.getDay();
    
    // Get availability for this day of week
    const dayAvailability = service.availabilities.filter(
      (a) => a.dayOfWeek === dayOfWeek && a.isAvailable
    );
    
    if (dayAvailability.length === 0) {
      return res.json({ slots: [] });
    }
    
    // Get existing bookings for this date
    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);
    
    const existingBookings = await prisma.booking.findMany({
      where: {
        serviceId: service.id,
        status: { in: ['PENDING', 'CONFIRMED'] },
        startTime: { gte: startOfDay, lte: endOfDay },
      },
      select: { startTime: true, endTime: true },
    });
    
    // Generate available slots
    const slots: { start: string; end: string; available: boolean }[] = [];
    
    for (const availability of dayAvailability) {
      const [startHour, startMin] = availability.startTime.split(':').map(Number);
      const [endHour, endMin] = availability.endTime.split(':').map(Number);
      
      let currentTime = new Date(targetDate);
      currentTime.setHours(startHour, startMin, 0, 0);
      
      const endTime = new Date(targetDate);
      endTime.setHours(endHour, endMin, 0, 0);
      
      while (currentTime < endTime) {
        const slotEnd = new Date(currentTime.getTime() + service.duration * 60000);
        
        // Check if slot conflicts with existing bookings
        const isAvailable = !existingBookings.some(
          (booking) =>
            (currentTime >= booking.startTime && currentTime < booking.endTime) ||
            (slotEnd > booking.startTime && slotEnd <= booking.endTime)
        );
        
        slots.push({
          start: currentTime.toISOString(),
          end: slotEnd.toISOString(),
          available: isAvailable && currentTime > new Date(),
        });
        
        currentTime = slotEnd;
      }
    }
    
    res.json({ slots });
  } catch (error) {
    console.error('Get availability error:', error);
    res.status(500).json({ error: 'Failed to get availability' });
  }
});

// Cancel booking
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    await prisma.booking.update({
      where: { id: req.params.id },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
      },
    });
    
    res.json({ message: 'Booking cancelled successfully' });
  } catch (error) {
    console.error('Cancel booking error:', error);
    res.status(500).json({ error: 'Failed to cancel booking' });
  }
});

// Public booking (no auth)
router.post('/public/:workspaceSlug/book', async (req: Request, res: Response) => {
  try {
    const { workspaceSlug } = req.params;
    
    const schema = z.object({
      serviceId: z.string().uuid(),
      firstName: z.string().min(1),
      lastName: z.string().min(1),
      email: z.string().email().optional(),
      phone: z.string().optional(),
      startTime: z.string().datetime(),
      notes: z.string().optional(),
    });
    
    const data = schema.parse(req.body);
    
    const workspace = await prisma.workspace.findUnique({
      where: { slug: workspaceSlug },
      include: { settings: true },
    });
    
    if (!workspace) {
      return res.status(404).json({ error: 'Business not found' });
    }
    
    if (workspace.status !== 'ACTIVE') {
      return res.status(400).json({ error: 'Business is not accepting bookings' });
    }
    
    // Create or find contact
    let contact = await prisma.contact.findFirst({
      where: {
        workspaceId: workspace.id,
        email: data.email,
      },
    });
    
    if (!contact) {
      contact = await prisma.contact.create({
        data: {
          workspaceId: workspace.id,
          firstName: data.firstName,
          lastName: data.lastName,
          email: data.email,
          phone: data.phone,
          source: 'BOOKING',
          status: 'NEW',
        },
      });
    }
    
    // Create booking
    const service = await prisma.service.findUnique({
      where: { id: data.serviceId },
    });
    
    if (!service) {
      return res.status(404).json({ error: 'Service not found' });
    }
    
    const startTime = new Date(data.startTime);
    const endTime = new Date(startTime.getTime() + service.duration * 60000);
    const bookingCode = `BK-${Date.now().toString(36).toUpperCase()}`;
    
    const booking = await prisma.booking.create({
      data: {
        workspaceId: workspace.id,
        serviceId: data.serviceId,
        contactId: contact.id,
        bookingCode,
        startTime,
        endTime,
        location: service.location,
        price: service.price,
        currency: service.currency,
        notes: data.notes,
        status: 'PENDING',
      },
    });
    
    res.status(201).json({
      message: 'Booking created successfully',
      booking: {
        code: booking.bookingCode,
        startTime: booking.startTime,
        endTime: booking.endTime,
        service: service.name,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Public booking error:', error);
    res.status(500).json({ error: 'Failed to create booking' });
  }
});

export default router;
