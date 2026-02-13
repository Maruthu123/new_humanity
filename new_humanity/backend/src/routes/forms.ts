import { Router, Response } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { AuthRequest, authenticate, requireWorkspace } from '../middleware/auth';

const router = Router();

router.use(authenticate);
router.use(requireWorkspace);

// Get all forms
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const forms = await prisma.businessForm.findMany({
      where: { workspaceId: req.user!.workspaceId! },
      include: {
        _count: { select: { submissions: true } },
      },
      orderBy: { name: 'asc' },
    });
    
    res.json({ forms });
  } catch (error) {
    console.error('Get forms error:', error);
    res.status(500).json({ error: 'Failed to get forms' });
  }
});

// Get form with submissions
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const form = await prisma.businessForm.findUnique({
      where: { id: req.params.id },
      include: {
        submissions: {
          include: {
            booking: {
              include: { contact: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        serviceForms: {
          include: { service: true },
        },
      },
    });
    
    if (!form) {
      return res.status(404).json({ error: 'Form not found' });
    }
    
    res.json({ form });
  } catch (error) {
    console.error('Get form error:', error);
    res.status(500).json({ error: 'Failed to get form' });
  }
});

// Create form
router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      name: z.string().min(1),
      description: z.string().optional(),
      formType: z.enum(['INTAKE', 'AGREEMENT', 'SURVEY', 'DOCUMENT', 'CUSTOM']).default('INTAKE'),
      fields: z.array(
        z.object({
          id: z.string(),
          type: z.string(),
          label: z.string(),
          required: z.boolean(),
          options: z.array(z.string()).optional(),
          placeholder: z.string().optional(),
        })
      ),
    });
    
    const data = schema.parse(req.body);
    
    const form = await prisma.businessForm.create({
      data: {
        workspaceId: req.user!.workspaceId!,
        name: data.name,
        description: data.description,
        formType: data.formType,
        fields: data.fields,
      },
    });
    
    res.status(201).json({ form });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Create form error:', error);
    res.status(500).json({ error: 'Failed to create form' });
  }
});

// Update form
router.patch('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      name: z.string().min(1).optional(),
      description: z.string().optional().nullable(),
      formType: z.enum(['INTAKE', 'AGREEMENT', 'SURVEY', 'DOCUMENT', 'CUSTOM']).optional(),
      fields: z.array(
        z.object({
          id: z.string(),
          type: z.string(),
          label: z.string(),
          required: z.boolean(),
          options: z.array(z.string()).optional(),
          placeholder: z.string().optional(),
        })
      ).optional(),
      isActive: z.boolean().optional(),
      isPublic: z.boolean().optional(),
    });
    
    const data = schema.parse(req.body);
    
    const form = await prisma.businessForm.update({
      where: { id: req.params.id },
      data,
    });
    
    res.json({ form });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Update form error:', error);
    res.status(500).json({ error: 'Failed to update form' });
  }
});

// Link form to service
router.post('/:formId/link-service', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      serviceId: z.string().uuid(),
      isRequired: z.boolean().default(true),
      sendAfterBooking: z.boolean().default(true),
      reminderDays: z.number().int().default(3),
    });
    
    const data = schema.parse(req.body);
    
    const serviceForm = await prisma.serviceForm.create({
      data: {
        formId: req.params.formId,
        serviceId: data.serviceId,
        isRequired: data.isRequired,
        sendAfterBooking: data.sendAfterBooking,
        reminderDays: data.reminderDays,
      },
      include: { service: true },
    });
    
    res.status(201).json({ serviceForm });
  } catch (error) {
    console.error('Link form to service error:', error);
    res.status(500).json({ error: 'Failed to link form to service' });
  }
});

// Get form submissions
router.get('/:id/submissions', async (req: AuthRequest, res: Response) => {
  try {
    const { status } = req.query as { status?: string };
    
    const where: any = { formId: req.params.id };
    
    if (status) {
      where.status = status;
    }
    
    const submissions = await prisma.formSubmission.findMany({
      where,
      include: {
        booking: {
          include: { contact: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    
    res.json({ submissions });
  } catch (error) {
    console.error('Get submissions error:', error);
    res.status(500).json({ error: 'Failed to get submissions' });
  }
});

// Submit form (public)
router.post('/public/submit/:bookingId/:formId', async (req: Request, res: Response) => {
  try {
    const { submissionData } = req.body;
    
    const submission = await prisma.formSubmission.update({
      where: {
        bookingId_formId: {
          bookingId: req.params.bookingId,
          formId: req.params.formId,
        },
      },
      data: {
        status: 'SUBMITTED',
        submissionData,
        submittedAt: new Date(),
      },
      include: {
        form: true,
        booking: {
          include: { contact: true, service: true },
        },
      },
    });
    
    res.json({ 
      message: 'Form submitted successfully',
      submission,
    });
  } catch (error) {
    console.error('Submit form error:', error);
    res.status(500).json({ error: 'Failed to submit form' });
  }
});

// Update submission status
router.patch('/submissions/:id/status', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      status: z.enum(['PENDING', 'IN_PROGRESS', 'SUBMITTED', 'OVERDUE', 'APPROVED', 'REJECTED']),
    });
    
    const data = schema.parse(req.body);
    
    const submission = await prisma.formSubmission.update({
      where: { id: req.params.id },
      data: {
        status: data.status,
        overdue: data.status === 'OVERDUE',
      },
    });
    
    res.json({ submission });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Update submission status error:', error);
    res.status(500).json({ error: 'Failed to update submission status' });
  }
});

// Delete form
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    await prisma.businessForm.delete({
      where: { id: req.params.id },
    });
    
    res.json({ message: 'Form deleted successfully' });
  } catch (error) {
    console.error('Delete form error:', error);
    res.status(500).json({ error: 'Failed to delete form' });
  }
});

export default router;
