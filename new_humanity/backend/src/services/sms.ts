import twilio from 'twilio';
import { config } from '../lib/config';

interface SMSOptions {
  to: string;
  body: string;
}

export async function sendSMS(options: SMSOptions): Promise<boolean> {
  try {
    if (!config.twilio.accountSid || !config.twilio.authToken) {
      console.warn('Twilio credentials not configured');
      return false;
    }

    const client = twilio(config.twilio.accountSid, config.twilio.authToken);

    await client.messages.create({
      body: options.body,
      from: config.twilio.phoneNumber,
      to: options.to,
    });

    return true;
  } catch (error) {
    console.error('SMS send error:', error);
    return false;
  }
}

// SMS Templates (short messages)
export const smsTemplates = {
  welcomeContact: (businessName: string) =>
    `Hi! Thanks for contacting ${businessName}. We've received your message and will get back to you soon.`,

  bookingConfirmation: (businessName: string, bookingCode: string, dateTime: string) =>
    `${businessName}: Your booking ${bookingCode} is confirmed for ${dateTime}. Reply HELP for assistance.`,

  bookingReminder: (businessName: string, serviceName: string, time: string) =>
    `${businessName} reminder: Your ${serviceName} appointment is at ${time}. See you soon!`,

  formRequest: (businessName: string, formUrl: string) =>
    `${businessName}: Please complete your form here: ${formUrl}`,

  lowStockAlert: (itemCount: number) =>
    `Alert: ${itemCount} items are running low on inventory. Please check the dashboard.`,
};
