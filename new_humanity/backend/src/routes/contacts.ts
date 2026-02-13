import { Router, Request, Response } from "express";
import { z } from "zod";
import prisma from "../lib/prisma";
import { AuthRequest, authenticate, requireWorkspace } from "../middleware/auth";
import { createAutomationEvent } from "../services/automation";

const router = Router();

/* -------------------- PROTECTED ROUTES -------------------- */
router.use(authenticate);
router.use(requireWorkspace);

/* -------------------- GET ALL CONTACTS -------------------- */
router.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const { status, search } = req.query as {
      status?: string;
      search?: string;
    };

    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 20);

    const where: any = {
      workspaceId: req.user!.workspaceId!,
    };

    if (status) where.status = status;

    if (search) {
      where.OR = [
        { firstName: { contains: search, mode: "insensitive" } },
        { lastName: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { phone: { contains: search, mode: "insensitive" } },
      ];
    }

    const [contacts, total] = await Promise.all([
      prisma.contact.findMany({
        where,
        include: {
          _count: { select: { bookings: true, conversations: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.contact.count({ where }),
    ]);

    res.json({
      contacts,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Get contacts error:", error);
    res.status(500).json({ error: "Failed to get contacts" });
  }
});

/* -------------------- GET SINGLE CONTACT -------------------- */
router.get("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const contact = await prisma.contact.findUnique({
      where: { id },
      include: {
        bookings: {
          include: { service: true },
          orderBy: { startTime: "desc" },
          take: 10,
        },
        conversations: {
          include: {
            messages: {
              orderBy: { createdAt: "desc" },
              take: 1,
            },
          },
          orderBy: { lastMessageAt: "desc" },
          take: 5,
        },
      },
    });

    if (!contact) return res.status(404).json({ error: "Contact not found" });

    res.json({ contact });
  } catch (error) {
    console.error("Get contact error:", error);
    res.status(500).json({ error: "Failed to get contact" });
  }
});

/* -------------------- CREATE CONTACT -------------------- */
router.post("/", async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      firstName: z.string().min(1),
      lastName: z.string().min(1),
      email: z.string().email().optional(),
      phone: z.string().optional(),
      address: z.string().optional(),
      notes: z.string().optional(),
      source: z.enum(["FORM", "BOOKING", "MANUAL", "IMPORT"]).default("MANUAL"),
    });

    const data = schema.parse(req.body);

    // duplicate check
    if (data.email || data.phone) {
      const existing = await prisma.contact.findFirst({
        where: {
          workspaceId: req.user!.workspaceId!,
          OR: [
            data.email ? { email: data.email } : undefined,
            data.phone ? { phone: data.phone } : undefined,
          ].filter(Boolean) as any,
        },
      });

      if (existing) return res.json({ contact: existing, duplicate: true });
    }

    const contact = await prisma.contact.create({
      data: {
        ...data,
        workspaceId: req.user!.workspaceId!,
      },
    });

    await createAutomationEvent({
      workspaceId: req.user!.workspaceId!,
      eventType: "CONTACT_CREATED",
      eventData: { contactId: contact.id },
    });

    res.status(201).json({ contact });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error("Create contact error:", error);
    res.status(500).json({ error: "Failed to create contact" });
  }
});

/* -------------------- UPDATE CONTACT -------------------- */
router.patch("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      firstName: z.string().min(1).optional(),
      lastName: z.string().min(1).optional(),
      email: z.string().email().nullable().optional(),
      phone: z.string().nullable().optional(),
      address: z.string().nullable().optional(),
      notes: z.string().nullable().optional(),
      status: z
        .enum(["NEW", "CONTACTED", "QUALIFIED", "CONVERTED", "LOST"])
        .optional(),
      tags: z.array(z.string()).optional(),
    });

    const data = schema.parse(req.body);

    const contact = await prisma.contact.update({
      where: { id: req.params.id },
      data,
    });

    res.json({ contact });
  } catch (error) {
    if (error instanceof z.ZodError)
      return res.status(400).json({ error: error.errors });

    console.error("Update contact error:", error);
    res.status(500).json({ error: "Failed to update contact" });
  }
});

/* -------------------- DELETE CONTACT -------------------- */
router.delete("/:id", async (req: AuthRequest, res: Response) => {
  try {
    await prisma.contact.delete({ where: { id: req.params.id } });
    res.json({ message: "Contact deleted successfully" });
  } catch (error) {
    console.error("Delete contact error:", error);
    res.status(500).json({ error: "Failed to delete contact" });
  }
});

/* -------------------- PUBLIC FORM -------------------- */
router.post("/public/submit/:workspaceSlug", async (req: Request, res: Response) => {
  try {
    const { workspaceSlug } = req.params;

    const schema = z.object({
      firstName: z.string().min(1),
      lastName: z.string().min(1),
      email: z.string().email().optional(),
      phone: z.string().optional(),
      message: z.string().optional(),
    });

    const data = schema.parse(req.body);

    const workspace = await prisma.workspace.findUnique({
      where: { slug: workspaceSlug },
    });

    if (!workspace) return res.status(404).json({ error: "Business not found" });

    const contact = await prisma.contact.create({
      data: {
        workspaceId: workspace.id,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        phone: data.phone,
        source: "FORM",
        status: "NEW",
      },
    });

    const conversation = await prisma.conversation.create({
      data: {
        workspaceId: workspace.id,
        contactId: contact.id,
        channel: "WEB",
        subject: "New Contact Form Submission",
        status: "OPEN",
      },
    });

    if (data.message) {
      await prisma.message.create({
        data: {
          conversationId: conversation.id,
          senderType: "CUSTOMER",
          content: data.message,
        },
      });

      await prisma.conversation.update({
        where: { id: conversation.id },
        data: { lastMessageAt: new Date(), unreadCount: 1 },
      });
    }

    await createAutomationEvent({
      workspaceId: workspace.id,
      eventType: "CONTACT_CREATED",
      eventData: { contactId: contact.id, conversationId: conversation.id },
    });

    res.status(201).json({
      message: "Form submitted successfully",
      contactId: contact.id,
    });
  } catch (error) {
    if (error instanceof z.ZodError)
      return res.status(400).json({ error: error.errors });

    console.error("Public contact form error:", error);
    res.status(500).json({ error: "Failed to submit form" });
  }
});

export default router;
