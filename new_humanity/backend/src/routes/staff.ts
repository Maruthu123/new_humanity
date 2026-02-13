import { Router, Response } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import prisma from '../lib/prisma';
import { AuthRequest, authenticate, requireWorkspace } from '../middleware/auth';

const router = Router();

router.use(authenticate);
router.use(requireWorkspace);

// Get all staff members
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const staff = await prisma.user.findMany({
      where: { workspaceId: req.user!.workspaceId! },
      orderBy: { firstName: 'asc' },
    });
    
    res.json({ staff });
  } catch (error) {
    console.error('Get staff error:', error);
    res.status(500).json({ error: 'Failed to get staff' });
  }
});

// Get single staff member
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const staff = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
        lastLoginAt: true,
      },
    });
    
    if (!staff) {
      return res.status(404).json({ error: 'Staff member not found' });
    }
    
    res.json({ staff });
  } catch (error) {
    console.error('Get staff member error:', error);
    res.status(500).json({ error: 'Failed to get staff member' });
  }
});

// Invite new staff member
router.post('/invite', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      email: z.string().email(),
      firstName: z.string().min(1),
      lastName: z.string().min(1),
      phone: z.string().optional(),
      role: z.enum(['ADMIN', 'STAFF']).default('STAFF'),
    });
    
    const data = schema.parse(req.body);
    
    // Check if user already exists in this workspace
    const existing = await prisma.user.findFirst({
      where: {
        email: data.email,
        workspaceId: req.user!.workspaceId!,
      },
    });
    
    if (existing) {
      return res.status(400).json({ error: 'User already exists in this workspace' });
    }
    
    // Generate temporary password
    const tempPassword = Math.random().toString(36).slice(-12);
    const hashedPassword = await bcrypt.hash(tempPassword, 12);
    
    const staff = await prisma.user.create({
      data: {
        email: data.email,
        password: hashedPassword,
        firstName: data.firstName,
        lastName: data.lastName,
        phone: data.phone,
        role: data.role,
        workspaceId: req.user!.workspaceId!,
        isActive: true,
      },
    });
    
    res.status(201).json({
      message: 'Staff invited successfully',
      staff: {
        id: staff.id,
        email: staff.email,
        firstName: staff.firstName,
        lastName: staff.lastName,
        role: staff.role,
      },
      // In production, send email with credentials
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Invite staff error:', error);
    res.status(500).json({ error: 'Failed to invite staff' });
  }
});

// Update staff member
router.patch('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      firstName: z.string().min(1).optional(),
      lastName: z.string().min(1).optional(),
      phone: z.string().optional().nullable(),
      role: z.enum(['ADMIN', 'STAFF']).optional(),
      isActive: z.boolean().optional(),
    });
    
    const data = schema.parse(req.body);
    
    const staff = await prisma.user.update({
      where: { id: req.params.id },
      data,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        role: true,
        isActive: true,
      },
    });
    
    res.json({ staff });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Update staff error:', error);
    res.status(500).json({ error: 'Failed to update staff' });
  }
});

// Reset staff password
router.post('/:id/reset-password', async (req: AuthRequest, res: Response) => {
  try {
    const tempPassword = Math.random().toString(36).slice(-12);
    const hashedPassword = await bcrypt.hash(tempPassword, 12);
    
    await prisma.user.update({
      where: { id: req.params.id },
      data: { password: hashedPassword },
    });
    
    res.json({
      message: 'Password reset successfully',
      // In production, send email with new password
    });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Failed to reset password' });
  }
});

// Remove staff from workspace
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    // Prevent removing yourself or owner
    const staff = await prisma.user.findUnique({
      where: { id: req.params.id },
    });
    
    if (!staff) {
      return res.status(404).json({ error: 'Staff member not found' });
    }
    
    if (staff.id === req.user!.id) {
      return res.status(400).json({ error: 'Cannot remove yourself' });
    }
    
    if (staff.role === 'OWNER') {
      return res.status(400).json({ error: 'Cannot remove owner' });
    }
    
    await prisma.user.update({
      where: { id: req.params.id },
      data: {
        workspaceId: null,
        isActive: false,
      },
    });
    
    res.json({ message: 'Staff member removed successfully' });
  } catch (error) {
    console.error('Remove staff error:', error);
    res.status(500).json({ error: 'Failed to remove staff member' });
  }
});

// Get staff permissions
router.get('/:id/permissions', async (req: AuthRequest, res: Response) => {
  try {
    // Permissions are role-based, so we just return role
    const staff = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        role: true,
        email: true,
        firstName: true,
        lastName: true,
      },
    });
    
    if (!staff) {
      return res.status(404).json({ error: 'Staff member not found' });
    }
    
    // Define permissions based on role
    const permissions = {
      ADMIN: {
        canManageStaff: true,
        canManageSettings: true,
        canViewReports: true,
        canManageIntegrations: true,
        canManageForms: true,
        canManageInventory: true,
        canManageServices: true,
        canViewAllContacts: true,
        canEditAllBookings: true,
      },
      STAFF: {
        canManageStaff: false,
        canManageSettings: false,
        canViewReports: false,
        canManageIntegrations: false,
        canManageForms: true,
        canManageInventory: false,
        canManageServices: false,
        canViewAllContacts: true,
        canEditAllBookings: true,
      },
    };
    
    res.json({
      staff,
      permissions: permissions[staff.role as 'ADMIN' | 'STAFF'],
    });
  } catch (error) {
    console.error('Get permissions error:', error);
    res.status(500).json({ error: 'Failed to get permissions' });
  }
});

export default router;
