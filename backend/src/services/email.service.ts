import nodemailer from 'nodemailer';
import { env, isEmailConfigured } from '../config/env';

export interface SendEmailResult {
  sent: boolean;
  configured: boolean;
  status: string;
}

export async function sendEmail(options: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<SendEmailResult> {
  if (!isEmailConfigured()) {
    return {
      sent: false,
      configured: false,
      status: 'EMAIL_NOT_CONFIGURED',
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpSecure,
      auth: {
        user: env.smtpUser,
        pass: env.smtpPass,
      },
    });

    await transporter.sendMail({
      from: env.smtpFrom,
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });

    return {
      sent: true,
      configured: true,
      status: 'SENT',
    };
  } catch (err) {
    console.error('[EmailService] Delivery error:', err);
    return {
      sent: false,
      configured: true,
      status: 'DELIVERY_FAILED',
    };
  }
}

