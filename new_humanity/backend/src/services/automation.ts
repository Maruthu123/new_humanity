import prisma from '../lib/prisma';
import {
  sendContactWelcome,
  sendBookingConfirmation,
  sendFormRequest,
  sendFormReminder,
  sendLowStockAlert,
} from './communication';

interface AutomationEventParams {
  workspaceId: string;
  eventType: string;
  eventData: Record<string, any>;
}

// Create automation event
export async function createAutomationEvent(
  params: AutomationEventParams
): Promise<void> {
  try {
    // Log the event
    await prisma.automationEvent.create({
      data: {
        workspaceId: params.workspaceId,
        eventType: params.eventType as any,
        eventData: params.eventData,
      },
    });

    // Process the event immediately
    await processAutomationEvent(params);
  } catch (error) {
    console.error('Create automation event error:', error);
  }
}

// Process automation event
async function processAutomationEvent(
  params: AutomationEventParams
): Promise<void> {
  try {
    switch (params.eventType) {
      case 'CONTACT_CREATED':
        await handleContactCreated(params);
        break;
      case 'BOOKING_CREATED':
        await handleBookingCreated(params);
        break;
      case 'BOOKING_CONFIRMED':
        await handleBookingConfirmed(params);
        break;
      case 'FORM_PENDING':
        await handleFormPending(params);
        break;
      case 'FORM_OVERDUE':
        await handleFormOverdue(params);
        break;
      case 'INVENTORY_LOW':
        await handleInventoryLow(params);
        break;
      default:
        console.log(`Unhandled automation event: ${params.eventType}`);
    }
  } catch (error) {
    console.error('Process automation event error:', error);
    
    // Log failure
    await prisma.automationEvent.updateMany({
      where: {
        workspaceId: params.workspaceId,
        eventType: params.eventType as any,
        status: null,
      },
      data: {
        status: 'failed',
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
        processedAt: new Date(),
      },
    });
  }
}

// Event handlers
async function handleContactCreated(
  params: AutomationEventParams
): Promise<void> {
  const { contactId } = params.eventData;
  await sendContactWelcome(params.workspaceId, contactId);
}

async function handleBookingCreated(
  params: AutomationEventParams
): Promise<void> {
  const { bookingId } = params.eventData;
  await sendBookingConfirmation(params.workspaceId, bookingId);
}

async function handleBookingConfirmed(
  params: AutomationEventParams
): Promise<void> {
  const { bookingId } = params.eventData;
  
  // Get booking with forms
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      service: {
        include: {
          serviceForms: {
            include: { form: true },
          },
        },
      },
      contact: true,
    },
  });

  if (!booking) return;

  // Create form submissions for linked forms
  for (const serviceForm of booking.service.serviceForms) {
    if (serviceForm.sendAfterBooking) {
      await prisma.formSubmission.create({
        data: {
          bookingId: booking.id,
          formId: serviceForm.formId,
          status: 'PENDING',
        },
      });

      // Send form request (you would generate actual URL)
      const formUrl = `${process.env.FRONTEND_URL}/forms/${booking.bookingCode}/${serviceForm.formId}`;
      await sendFormRequest(
        params.workspaceId,
        booking.id,
        serviceForm.formId,
        formUrl
      );
    }
  }
}

async function handleFormPending(
  params: AutomationEventParams
): Promise<void> {
  const { bookingId, formId } = params.eventData;
  
  // Schedule reminder
  const settings = await prisma.workspaceSettings.findUnique({
    where: { workspaceId: params.workspaceId },
  });

  const reminderDays = settings?.reminderHoursBefore || 3;
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + reminderDays);

  const formUrl = `${process.env.FRONTEND_URL}/forms/${bookingId}/${formId}`;
  await sendFormReminder(
    params.workspaceId,
    bookingId,
    formId,
    formUrl,
    dueDate
  );
}

async function handleFormOverdue(
  params: AutomationEventParams
): Promise<void> {
  const { bookingId, formId } = params.eventData;

  const form = await prisma.businessForm.findUnique({
    where: { id: formId },
  });

  if (!form) return;

  // Update submission status
  await prisma.formSubmission.updateMany({
    where: { bookingId, formId },
    data: {
      status: 'OVERDUE',
      overdue: true,
    },
  });

  // Send additional reminder
  const formUrl = `${process.env.FRONTEND_URL}/forms/${bookingId}/${formId}`;
  await sendFormReminder(
    params.workspaceId,
    bookingId,
    formId,
    formUrl,
    new Date()
  );
}

async function handleInventoryLow(
  params: AutomationEventParams
): Promise<void> {
  const { itemIds } = params.eventData;

  const items = await prisma.inventoryItem.findMany({
    where: { id: { in: itemIds } },
  });

  await sendLowStockAlert(params.workspaceId, items);
}

// Check for pending form reminders (run via cron)
export async function checkFormReminders(): Promise<void> {
  try {
    // Get all pending forms past reminder date
    const pendingForms = await prisma.formSubmission.findMany({
      where: {
        status: 'PENDING',
        reminderSentAt: null,
      },
      include: {
        booking: true,
        form: true,
      },
    });

    for (const submission of pendingForms) {
      const reminderDate = new Date(submission.createdAt);
      reminderDate.setDate(
        reminderDate.getDate() + 3 // Default reminder days
      );

      if (new Date() >= reminderDate) {
        const formUrl = `${process.env.FRONTEND_URL}/forms/${submission.bookingId}/${submission.formId}`;
        await sendFormReminder(
          submission.booking.workspaceId,
          submission.bookingId,
          submission.formId,
          formUrl,
          reminderDate
        );

        await prisma.formSubmission.update({
          where: { id: submission.id },
          data: { reminderSentAt: new Date() },
        });
      }
    }
  } catch (error) {
    console.error('Check form reminders error:', error);
  }
}

// Check for booking reminders (run via cron)
export async function checkBookingReminders(): Promise<void> {
  try {
    const settings = await prisma.workspaceSettings.findMany({
      where: {
        reminderHoursBefore: { gt: 0 },
      },
    });

    for (const setting of settings) {
      const reminderTime = new Date();
      reminderTime.setHours(
        reminderTime.getHours() + setting.reminderHoursBefore
      );

      const upcomingBookings = await prisma.booking.findMany({
        where: {
          workspaceId: setting.workspaceId,
          status: 'CONFIRMED',
          reminderSent: false,
          startTime: {
            gte: new Date(),
            lte: reminderTime,
          },
        },
        include: {
          service: true,
          contact: true,
        },
      });

      for (const booking of upcomingBookings) {
        // Would send reminder here
        await prisma.booking.update({
          where: { id: booking.id },
          data: { reminderSent: true },
        });
      }
    }
  } catch (error) {
    console.error('Check booking reminders error:', error);
  }
}

// Check for low stock items (run via cron)
export async function checkInventoryLevels(): Promise<void> {
  try {
    const settings = await prisma.workspaceSettings.findMany({
      where: {
        lowStockThreshold: { gt: 0 },
      },
    });

    for (const setting of settings) {
      const lowStockItems = await prisma.inventoryItem.findMany({
        where: {
          workspaceId: setting.workspaceId,
          currentQuantity: { lte: setting.lowStockThreshold },
          isActive: true,
        },
      });

      if (lowStockItems.length > 0) {
        await sendLowStockAlert(setting.workspaceId, lowStockItems);
      }
    }
  } catch (error) {
    console.error('Check inventory levels error:', error);
  }
}
