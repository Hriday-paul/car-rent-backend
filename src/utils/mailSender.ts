import nodemailer from 'nodemailer';
import config from '../config';

const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 465,
  secure: true,
  auth: {
    user: config.nodemailer_host_email,
    pass: config.nodemailer_host_pass,
  },
});

/** Called by the email worker. In requests use `addEmailJob` from `queues/email.queue.ts` instead. */
export const sendEmail = async (to: string, subject: string, html: string) => {
  const smtpConfigured = config.nodemailer_host_email && config.nodemailer_host_pass;

  if (!smtpConfigured && config.NODE_ENV === 'development') {
    const text = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    console.log(`[dev mail] to: ${to} | ${subject} | ${text}`);
    return;
  }

  await transporter.sendMail({ from: config.nodemailer_host_email, to, subject, html });
};
