import prisma from '../lib/prisma';
import { sendEmail, emailTemplates } from './email';
import { sendSMS, smsTemplates } from './sms';
import { decrypt } from './encryption';

interface SendMessageParams {
  workspaceId: string;
  channel: 'EMAIL' | 'SMS';
  to: string;
  subject?: string;
  content: string;
}

export async function sendMessage(params: SendMessageParams): Promise<boolean> {
  if (params.channel === 'EMAIL') {
    return sendEmail({
      to: params.to,
      subject: params.subject || 'Message',
      html: params.content,
    });
  } else if (params.channel === 'SMS') {
    return sendSMS({
      to: params.to,
      body: params.content.substring(0, 160), // SMS limit
    });
  }
  return false;
}

export async function sendContactWelcome(workspaceId: string, contactId: string): Promise<void> {
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
  });

  const contact = await prisma.contact.findUnique({
    where: { id: contactId },
  });

  if (!workspace || !contact) return;

  // Send email if available
  if (contact.email) {
    const email = emailTemplates.welcomeContact(
      `${contact.firstName} ${contact.lastName}`,
      workspace.name
    );
    await sendEmail({ to: contact.email, ...email });
  }

  // Send SMS if available
  if (contact.phone) {
    const sms = smsTemplates.welcomeContact(workspace.name);
    await sendSMS({ to: contact.phone, body: sms });
  }
}

export async function sendBookingConfirmation(
  workspaceId: string,
  bookingId: string
): Promise<void> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      service: true,
      contact: true,
    },
  });

  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
  });

  if (!booking || !workspace) return;

  const startTime = new Date(booking.startTime);

  // Send email
  if (booking.contact.email) {
    const email = emailTemplates.bookingConfirmation(
      `${booking.contact.firstName} ${booking.contact.lastName}`,
      workspace.name,
      {
        code: booking.bookingCode,
        service: booking.service.name,
        startTime,
        location: booking.location || undefined,
      }
    );
    await sendEmail({ to: booking.contact.email, ...email });
  }

  // Send SMS
  if (booking.contact.phone) {
    const sms = smsTemplates.bookingConfirmation(
      workspace.name,
      booking.bookingCode,
      startTime.toLocaleString()
    );
    await sendSMS({ to: booking.contact.phone, body: sms });
  }
}

export async function sendFormRequest(
  workspaceId: string,
  bookingId: string,
  formId: string,
  formUrl: string
): Promise<void> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { contact: true },
  });

  const form = await prisma.businessForm.findUnique({
    where: { id: formId },
  });

  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
  });

  if (!booking || !form || !workspace) return;

  // Send email
  if (booking.contact.email) {
    const email = emailTemplates.formRequest(
      `${booking.contact.firstName} ${booking.contact.lastName}`,
      workspace.name,
      { name: form.name, url: formUrl }
    );
    await sendEmail({ to: booking.contact.email, ...email });
  }

  // Send SMS
  if (booking.contact.phone) {
    const sms = smsTemplates.formRequest(workspace.name, formUrl);
    await sendSMS({ to: booking.contact.phone, body: sms });
  }
}

export async function sendFormReminder(
  workspaceId: string,
  bookingId: string,
  formId: string,
  formUrl: string,
  dueDate: Date
): Promise<void> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { contact: true },
  });

  const form = await prisma.businessForm.findUnique({
    where: { id: formId },
  });

  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
  });

  if (!booking || !form || !workspace) return;

  // Send email
  if (booking.contact.email) {
    const email = emailTemplates.formReminder(
      `${booking.contact.firstName} ${booking.contact.lastName}`,
      workspace.name,
      { name: form.name, url: formUrl, dueDate }
    );
    await sendEmail({ to: booking.contact.email, ...email });
  }
}

export async function sendLowStockAlert(
  workspaceId: string,
  items: { name: string; currentQuantity: number; minQuantity: number }[]
): Promise<void> {
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
  });

  if (!workspace) return;

  // Get admin emails
  const admins = await prisma.user.findMany({
    where: {
      workspaceId,
      role: { in: ['OWNER', 'ADMIN'] },
    },
  });

  for (const admin of admins) {
    if (admin.email) {
      const email = emailTemplates.lowStockAlert(
        `${admin.firstName} ${admin.lastName}`,
        items
      );
      await sendEmail({ to: admin.email, ...email });
    }
  }
}
