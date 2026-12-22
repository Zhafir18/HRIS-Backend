import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

type MailDriver = 'smtp' | 'brevo' | 'log';

const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';
const BREVO_TIMEOUT_MS = 10000;
const DEFAULT_MAIL_FROM = '"HRIS System" <noreply@hris.com>';

function parseMailFrom(value: string): { name: string; email: string } {
  const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(value || '');
  if (!match) {
    return { name: 'HRIS System', email: (value || '').trim() };
  }
  const name = match[1].replace(/^"(.*)"$/, '$1').trim() || 'HRIS System';
  return { name, email: match[2].trim() };
}

@Injectable()
export class MailService {
  private transporter?: nodemailer.Transporter;
  private driver: MailDriver;
  private nodeEnv: string;
  private from: { name: string; email: string };
  private brevoApiKey: string;

  constructor(private configService: ConfigService) {
    const rawDriver = (this.configService.get<string>('MAIL_DRIVER') || 'smtp')
      .trim()
      .toLowerCase();
    if (rawDriver === 'smtp' || rawDriver === 'brevo' || rawDriver === 'log') {
      this.driver = rawDriver;
    } else {
      console.warn(
        `MAIL_DRIVER "${rawDriver}" tidak dikenal, memakai "smtp".`,
      );
      this.driver = 'smtp';
    }

    this.nodeEnv = this.configService.get<string>('NODE_ENV') || 'development';
    this.from = parseMailFrom(
      this.configService.get<string>('MAIL_FROM') || DEFAULT_MAIL_FROM,
    );
    this.brevoApiKey = this.configService.get<string>('BREVO_API_KEY') || '';

    // For production, you would use real SMTP settings
    // For development, we can use Ethereal or just log to console
    if (this.driver === 'smtp') {
      this.transporter = nodemailer.createTransport({
        host: this.configService.get('MAIL_HOST') || 'smtp.ethereal.email',
        port: this.configService.get('MAIL_PORT') || 587,
        secure: false, // true for 465, false for other ports
        auth: {
          user: this.configService.get('MAIL_USER') || 'fake@ethereal.email',
          pass: this.configService.get('MAIL_PASS') || 'fake_pass',
        },
      });
    }
  }

  async sendResetPasswordEmail(email: string, token: string) {
    const resetUrl = `${this.configService.get('FRONTEND_URL') || 'http://localhost:5173'}/reset-password/${token}`;
    const subject = 'Reset Password - HRIS';
    const html = `
        <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
          <h2 style="color: #333;">Reset Password</h2>
          <p>Anda menerima email ini karena Anda (atau orang lain) meminta pengaturan ulang kata sandi untuk akun Anda.</p>
          <p>Silakan klik tombol di bawah ini untuk mengatur ulang kata sandi Anda. Tautan ini akan kedaluwarsa dalam 1 jam.</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${resetUrl}" style="background-color: #4F46E5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; font-weight: bold;">Reset Password</a>
          </div>
          <p>Jika Anda tidak meminta ini, abaikan email ini dan kata sandi Anda tidak akan berubah.</p>
          <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;" />
          <p style="font-size: 12px; color: #777;">Tautan ini juga dapat disalin secara manual: <br/> ${resetUrl}</p>
        </div>
      `;

    try {
      switch (this.driver) {
        case 'brevo':
          await this.sendViaBrevo(email, subject, html);
          break;
        case 'log':
          this.sendViaLog(email, subject);
          break;
        case 'smtp':
        default:
          await this.sendViaSmtp(email, subject, html);
          break;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('Error sending email:', message);
      // Only expose the token in non-production environments
      if (this.nodeEnv !== 'production') {
        console.log('FALLBACK: Reset Token is', token);
        console.log('FALLBACK: Reset URL is', resetUrl);
      }
    }
  }

  private async sendViaSmtp(to: string, subject: string, html: string) {
    if (!this.transporter) {
      throw new Error('Transporter SMTP belum dikonfigurasi');
    }
    const info = await this.transporter.sendMail({
      from: `${this.from.name} <${this.from.email}>`,
      to,
      subject,
      html,
    });
    console.log('Message sent: %s', info.messageId);
    // If using Ethereal, log the preview URL
    try {
      const previewUrl = nodemailer.getTestMessageUrl(info as never);
      if (previewUrl) {
        console.log('Preview URL: %s', previewUrl);
      }
    } catch {
      // Not an Ethereal transport, nothing to preview
    }
  }

  private async sendViaBrevo(to: string, subject: string, html: string) {
    if (!this.brevoApiKey) {
      throw new Error('BREVO_API_KEY belum diset');
    }

    const res = await fetch(BREVO_ENDPOINT, {
      method: 'POST',
      headers: {
        'api-key': this.brevoApiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: this.from,
        to: [{ email: to }],
        subject,
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(BREVO_TIMEOUT_MS),
    });

    if (!res.ok) {
      const rawBody = await res.text();
      let detail = rawBody;
      try {
        const parsed = JSON.parse(rawBody) as { message?: string; code?: string };
        detail =
          [parsed.code, parsed.message].filter(Boolean).join(' - ') || rawBody;
      } catch {
        // Keep the raw body when Brevo does not return JSON
      }
      console.error(
        'Brevo gagal mengirim email: status',
        res.status,
        detail || res.statusText,
      );
      return;
    }

    console.log('Email terkirim via Brevo: status', res.status, 'to', to);
  }

  private sendViaLog(to: string, subject: string) {
    console.log('MAIL_DRIVER=log: email tidak dikirim', { to, subject });
  }
}
