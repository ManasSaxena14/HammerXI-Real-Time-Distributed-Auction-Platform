import { Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { EmailTransport, type OutgoingEmail } from './transport.js';

// Development: prints the message so links can be followed without a mail server
export class LogTransport extends EmailTransport {
  private readonly logger = new Logger('Email');

  send(email: OutgoingEmail): Promise<void> {
    this.logger.log(`To: ${email.to}\nSubject: ${email.subject}\n\n${email.text}`);
    return Promise.resolve();
  }
}

// Tests: keeps messages in memory to read the links they contain
export class MemoryTransport extends EmailTransport {
  readonly sent: OutgoingEmail[] = [];

  send(email: OutgoingEmail): Promise<void> {
    this.sent.push(email);
    return Promise.resolve();
  }
}

export class SmtpTransport extends EmailTransport {
  private readonly transporter: Transporter;

  constructor(
    url: string,
    private readonly from: string,
  ) {
    super();
    this.transporter = nodemailer.createTransport(url);
  }

  async send(email: OutgoingEmail): Promise<void> {
    await this.transporter.sendMail({ from: this.from, ...email });
  }

  override close(): Promise<void> {
    this.transporter.close();
    return Promise.resolve();
  }
}
