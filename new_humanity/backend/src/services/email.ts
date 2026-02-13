import nodemailer from 'nodemailer';
import { config } from '../lib/config';
import prisma from '../lib/prisma';
import { decrypt } from './encryption';

interface EmailOptions {
  to: string;
  subject: string;
  text?: string;
  html?: string;
}

export async function sendEmail(options: EmailOptions): Promise<boolean> {
  try {
    // Get email integration for workspace
    const transporter = nodemailer.createTransport({
      host: config.email.host,
      port: config.email.port,
      secure: config.email.port === 465,
      auth: {
        user: config.email.user,
        pass: config.email.pass,
      },
    });

    await transporter.sendMail({
      from: config.email.user,
      ...options,
    });

    return true;
  } catch (error) {
    console.error('Email send error:', error);
    return false;
  }
}

export async function sendTemplatedEmail(
  workspaceId: string,
  options: EmailOptions & { templateId: string }
): Promise<boolean> {
  try {
    // In production, this would use a template system
    return sendEmail(options);
  } catch (error) {
    console.error('Templated email error:', error);
    return false;
  }
}

export async function sendBulkEmails(
  recipients: { to: string; subject: string; html: string }[]
): Promise<{ success: number; failed: number }> {
  let success = 0;
  let failed = 0;

  for (const email of recipients) {
    const result = await sendEmail(email);
    if (result) {
      success++;
    } else {
      failed++;
    }
  }

  return { success, failed };
}

// Email templates
export const emailTemplates = {
  welcomeContact: (contactName: string, businessName: string) => ({
    subject: `Welcome to ${businessName}`,
    html: `
      <h1>Hello ${contactName},</h1>
      <p>Thank you for reaching out to ${businessName}. We've received your inquiry and will get back to you shortly.</p>
      <p>In the meantime, feel free to browse our services and book an appointment online.</p>
      <p>Best regards,<br>${businessName} Team</p>
    `,
  }),

  bookingConfirmation: (
    contactName: string,
    businessName: string,
    booking: { code: string; service: string; startTime: Date; location?: string }
  ) => ({
    subject: `Booking Confirmed - ${booking.code}`,
    html: `
      <h1>Booking Confirmed</h1>
      <p>Hi ${contactName},</p>
      <p>Your booking has been confirmed:</p>
      <ul>
        <li><strong>Booking Code:</strong> ${booking.code}</li>
        <li><strong>Service:</strong> ${booking.service}</li>
        <li><strong>Date & Time:</strong> ${booking.startTime.toLocaleString()}</li>
        ${booking.location ? `<li><strong>Location:</strong> ${booking.location}</li>` : ''}
      </ul>
      <p>Please arrive 10 minutes early. If you need to reschedule or cancel, please let us know at least 24 hours in advance.</p>
      <p>Best regards,<br>${businessName} Team</p>
    `,
  }),

  bookingReminder: (
    contactName: string,
    businessName: string,
    booking: { code: string; service: string; startTime: Date }
  ) => ({
    subject: `Reminder: Your appointment tomorrow - ${booking.code}`,
    html: `
      <h1>Appointment Reminder</h1>
      <p>Hi ${contactName},</p>
      <p>This is a friendly reminder about your upcoming appointment:</p>
      <ul>
        <li><strong>Booking Code:</strong> ${booking.code}</li>
        <li><strong>Service:</strong> ${booking.service}</li>
        <li><strong>Date & Time:</strong> ${booking.startTime.toLocaleString()}</li>
      </ul>
      <p>We look forward to seeing you!</p>
      <p>Best regards,<br>${businessName} Team</p>
    `,
  }),

  formRequest: (
    contactName: string,
    businessName: string,
    form: { name: string; url: string }
  ) => ({
    subject: `Please complete: ${form.name}`,
    html: `
      <h1>Please Complete Your Form</h1>
      <p>Hi ${contactName},</p>
      <p>To help us prepare for your visit, please complete the following form:</p>
      <p><a href="${form.url}">${form.name}</a></p>
      <p>If you have any questions, please don't hesitate to reach out.</p>
      <p>Best regards,<br>${businessName} Team</p>
    `,
  }),

  formReminder: (
    contactName: string,
    businessName: string,
    form: { name: string; url: string; dueDate: Date }
  ) => ({
    subject: `Reminder: ${form.name} is due soon`,
    html: `
      <h1>Form Reminder</h1>
      <p>Hi ${contactName},</p>
      <p>This is a reminder that your form is due:</p>
      <ul>
        <li><strong>Form:</strong> ${form.name}</li>
        <li><strong>Due Date:</strong> ${form.dueDate.toLocaleDateString()}</li>
      </ul>
      <p>Please complete it at your earliest convenience: <a href="${form.url}">Complete Form</a></p>
      <p>Best regards,<br>${businessName} Team</p>
    `,
  }),

  lowStockAlert: (
    managerName: string,
    items: { name: string; currentQuantity: number; minQuantity: number }[]
  ) => ({
    subject: 'Low Stock Alert',
    html: `
      <h1>Low Stock Alert</h1>
      <p>Hi ${managerName},</p>
      <p>The following items are running low:</p>
      <ul>
        ${items.map((item) => `
          <li><strong>${item.name}</strong>: ${item.currentQuantity} remaining (threshold: ${item.minQuantity})</li>
        `).join('')}
      </ul>
      <p>Please restock these items soon to avoid running out.</p>
    `,
  }),
};
