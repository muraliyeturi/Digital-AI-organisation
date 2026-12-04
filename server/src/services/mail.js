import nodemailer from 'nodemailer';
import { config } from '../config.js';

export const outbox = []; // last messages (dev/test visibility)
let transport;

export async function sendMail(to, subject, text) {
  outbox.push({ to, subject, text, at: Date.now() });
  if (outbox.length > 100) outbox.shift();
  if (!config.smtpUrl) {
    if (!config.isTest) console.log(`[mail:dev] to=${to} subject="${subject}"\n${text}`);
    return;
  }
  transport ??= nodemailer.createTransport(config.smtpUrl);
  await transport.sendMail({ from: config.mailFrom, to, subject, text });
}
