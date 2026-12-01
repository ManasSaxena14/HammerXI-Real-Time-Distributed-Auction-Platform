import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { OutboxService } from '../src/email/outbox.service.js';
import { DatabaseService } from '../src/database/database.service.js';
import { startTestApp, type TestApp, uniqueEmail, waitForEmail } from './support/app.js';

let first: TestApp;
let second: TestApp;

beforeAll(async () => {
  first = await startTestApp();
  second = await startTestApp();
});

afterAll(async () => {
  await first?.close();
  await second?.close();
});

const enqueue = async (app: TestApp, recipient: string) => {
  const outbox = app.app.get(OutboxService);
  await outbox.enqueue(app.app.get(DatabaseService).db, recipient, {
    subject: 'Test message',
    text: 'Hello',
    html: '<p>Hello</p>',
  });
  outbox.notify();
};

describe('email outbox', () => {
  it('delivers each message exactly once when several workers compete', async () => {
    const recipients = Array.from({ length: 25 }, () => uniqueEmail('fanout'));
    await Promise.all(recipients.map((recipient) => enqueue(first, recipient)));
    second.app.get(OutboxService).notify();

    await Promise.all(
      recipients.map((r) =>
        Promise.race([waitForEmail(first.mailbox, r), waitForEmail(second.mailbox, r)]).catch(
          () => undefined,
        ),
      ),
    );
    await new Promise((resolve) => setTimeout(resolve, 300));

    const delivered = [...first.mailbox.sent, ...second.mailbox.sent].filter((m) =>
      recipients.includes(m.to),
    );
    expect(delivered).toHaveLength(recipients.length);
    expect(new Set(delivered.map((m) => m.to)).size).toBe(recipients.length);
  });

  it('retries a failed delivery later and scrubs the body once sent', async () => {
    const recipient = uniqueEmail('retry');
    const send = vi
      .spyOn(first.mailbox, 'send')
      .mockRejectedValueOnce(new Error('SMTP unavailable'));
    const fallback = vi
      .spyOn(second.mailbox, 'send')
      .mockRejectedValue(new Error('SMTP unavailable'));
    try {
      await enqueue(first, recipient);
      await vi.waitFor(async () => {
        const { rows } = await first.db.query<{ last_error: string }>(
          'SELECT status, attempts, last_error, available_at > now() AS deferred FROM email_outbox WHERE recipient = $1',
          [recipient],
        );
        expect(rows[0]).toMatchObject({ status: 'pending', attempts: 1, deferred: true });
        expect(rows[0]!.last_error).toContain('SMTP unavailable');
      });

      fallback.mockRestore();
      await first.db.query('UPDATE email_outbox SET available_at = now() WHERE recipient = $1', [
        recipient,
      ]);
      first.app.get(OutboxService).notify();

      await vi.waitFor(async () => {
        const { rows } = await first.db.query(
          'SELECT status, body_text, body_html FROM email_outbox WHERE recipient = $1',
          [recipient],
        );
        expect(rows[0]).toEqual({ status: 'sent', body_text: null, body_html: null });
      });
    } finally {
      send.mockRestore();
      fallback.mockRestore();
    }
  });
});
