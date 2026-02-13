import { Router, Response } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { AuthRequest, authenticate, requireWorkspace } from '../middleware/auth';

const router = Router();

// All routes require authentication
router.use(authenticate);
router.use(requireWorkspace);

// Get workspace details
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const workspace = await prisma.workspace.findUnique({
      where: { id: req.user!.workspaceId! },
      include: {
        settings: true,
        _count: {
          select: {
            contacts: true,
            bookings: true,
            staff: true,
            services: true,
            forms: true,
            inventoryItems: true,
          },
        },
      },
    });
    
    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }
    
    res.json({ workspace });
  } catch (error) {
    console.error('Get workspace error:', error);
    res.status(500).json({ error: 'Failed to get workspace' });
  }
});

// Update workspace
const updateWorkspaceSchema = z.object({
  name: z.string().min(1).optional(),
  address: z.string().optional(),
  timezone: z.string().optional(),
  contactEmail: z.string().email().optional(),
  phoneNumber: z.string().optional(),
  logoUrl: z.string().url().optional(),
  website: z.string().url().optional(),
});

router.patch('/', async (req: AuthRequest, res: Response) => {
  try {
    const data = updateWorkspaceSchema.parse(req.body);
    
    const workspace = await prisma.workspace.update({
      where: { id: req.user!.workspaceId! },
      data,
    });
    
    res.json({ workspace });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Update workspace error:', error);
    res.status(500).json({ error: 'Failed to update workspace' });
  }
});

// Update onboarding step
router.patch('/onboarding/:step', async (req: AuthRequest, res: Response) => {
  try {
    const step = parseInt(req.params.step, 10);
    
    const statusMap: Record<number, string> = {
      2: 'EMAIL_SETUP',
      3: 'FORM_CREATED',
      4: 'BOOKING_SETUP',
      5: 'FORMS_SETUP',
      6: 'INVENTORY_SETUP',
      7: 'STAFF_ADDED',
      8: 'ACTIVE',
    };
    
    const workspace = await prisma.workspace.update({
      where: { id: req.user!.workspaceId! },
      data: {
        onboardingStep: step,
        status: statusMap[step] || 'PENDING',
      },
    });
    
    res.json({ 
      workspace,
      message: `Onboarding step ${step} completed`,
    });
  } catch (error) {
    console.error('Update onboarding step error:', error);
    res.status(500).json({ error: 'Failed to update onboarding step' });
  }
});

// Workspace settings
router.get('/settings', async (req: AuthRequest, res: Response) => {
  try {
    let settings = await prisma.workspaceSettings.findUnique({
      where: { workspaceId: req.user!.workspaceId! },
    });
    
    if (!settings) {
      // Create default settings
      settings = await prisma.workspaceSettings.create({
        data: { workspaceId: req.user!.workspaceId! },
      });
    }
    
    res.json({ settings });
  } catch (error) {
    console.error('Get settings error:', error);
    res.status(500).json({ error: 'Failed to get settings' });
  }
});

const updateSettingsSchema = z.object({
  businessHoursStart: z.string().optional(),
  businessHoursEnd: z.string().optional(),
  workingDays: z.array(z.number()).optional(),
  bookingBuffer: z.number().optional(),
  autoConfirmBookings: z.boolean().optional(),
  reminderHoursBefore: z.number().optional(),
  lowStockThreshold: z.number().optional(),
  dateFormat: z.string().optional(),
  timeFormat: z.string().optional(),
  currency: z.string().optional(),
  notifyNewLead: z.boolean().optional(),
  notifyBookingNew: z.boolean().optional(),
  notifyFormPending: z.boolean().optional(),
  notifyLowStock: z.boolean().optional(),
});

router.patch('/settings', async (req: AuthRequest, res: Response) => {
  try {
    const data = updateSettingsSchema.parse(req.body);
    
    const settings = await prisma.workspaceSettings.upsert({
      where: { workspaceId: req.user!.workspaceId! },
      update: data,
      create: {
        workspaceId: req.user!.workspaceId!,
        ...data,
      },
    });
    
    res.json({ settings });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Update settings error:', error);
    res.status(500).json({ error: 'Failed to update settings' });
  }
});

// Get dashboard data
router.get('/dashboard', async (req: AuthRequest, res: Response) => {
  try {
    const workspaceId = req.user!.workspaceId!;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    // Today's bookings
    const todayBookings = await prisma.booking.findMany({
      where: {
        workspaceId,
        startTime: { gte: today, lt: tomorrow },
      },
      include: {
        service: true,
        contact: true,
      },
      orderBy: { startTime: 'asc' },
    });
    
    // Upcoming bookings (next 7 days)
    const nextWeek = new Date(today);
    nextWeek.setDate(nextWeek.getDate() + 7);
    
    const upcomingBookings = await prisma.booking.findMany({
      where: {
        workspaceId,
        startTime: { gte: tomorrow, lt: nextWeek },
        status: { in: ['PENDING', 'CONFIRMED'] },
      },
      include: {
        service: true,
        contact: true,
      },
      orderBy: { startTime: 'asc' },
      take: 10,
    });
    
    // Booking stats
    const bookingStats = await prisma.booking.groupBy({
      by: ['status'],
      where: { workspaceId },
      _count: { id: true },
    });
    
    // Contact stats
    const contactStats = await prisma.contact.groupBy({
      by: ['status'],
      where: { workspaceId },
      _count: { id: true },
    });
    
    // Form submissions pending
    const pendingForms = await prisma.formSubmission.count({
      where: {
        booking: { workspaceId },
        status: { in: ['PENDING', 'IN_PROGRESS'] },
      },
    });
    
    // Overdue forms
    const overdueForms = await prisma.formSubmission.count({
      where: {
        booking: { workspaceId },
        status: 'OVERDUE',
      },
    });
    
    // Low stock items
    const lowStockItems = await prisma.inventoryItem.findMany({
      where: {
        workspaceId,
        currentQuantity: { lte: prisma.inventoryItem.fields.minQuantity },
        isActive: true,
      },
      take: 5,
    });
    
    // Unread conversations
    const unreadConversations = await prisma.conversation.count({
      where: {
        workspaceId,
        unreadCount: { gt: 0 },
      },
    });
    
    // Recent contacts
    const recentContacts = await prisma.contact.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });
    
    res.json({
      dashboard: {
        todayBookings,
        upcomingBookings,
        bookingStats: Object.fromEntries(
          bookingStats.map((s) => [s.status, s._count.id])
        ),
        contactStats: Object.fromEntries(
          contactStats.map((s) => [s.status, s._count.id])
        ),
        pendingForms,
        overdueForms,
        lowStockItems,
        unreadConversations,
        recentContacts,
      },
    });
  } catch (error) {
    console.error('Get dashboard error:', error);
    res.status(500).json({ error: 'Failed to get dashboard data' });
  }
});

export default router;
