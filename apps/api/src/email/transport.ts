export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export abstract class EmailTransport {
  abstract send(email: OutgoingEmail): Promise<void>;
  close(): Promise<void> {
    return Promise.resolve();
  }
}
