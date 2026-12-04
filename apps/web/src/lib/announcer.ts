import { type Currency, CRORE, LAKH } from '@hammerxi/shared';

const STORAGE_KEY = 'hx:voice';

const trim = (value: number) => String(Number(value.toFixed(2)));

const currencyWords: Record<Exclude<Currency, 'INR'>, string> = {
  USD: 'dollars',
  EUR: 'euros',
  GBP: 'pounds',
  AUD: 'Australian dollars',
};

// Money as an auctioneer would say it: "2.2 crore", "75 lakh", "12.5 million dollars"
export function spokenMoney(amount: number, currency: Currency): string {
  if (currency === 'INR') {
    return amount >= CRORE ? `${trim(amount / CRORE)} crore` : `${trim(amount / LAKH)} lakh`;
  }
  const unit = currencyWords[currency];
  if (amount >= 1e9) return `${trim(amount / 1e9)} billion ${unit}`;
  if (amount >= 1e6) return `${trim(amount / 1e6)} million ${unit}`;
  if (amount >= 1e3) return `${trim(amount / 1e3)} thousand ${unit}`;
  return `${amount} ${unit}`;
}

// The room's voice: it calls each lot, every new price and the hammer, using the browser's own
// speech, so nothing is downloaded. A new price cuts off the last one rather than queueing behind
// it, so in a fast bidding war the voice always says the price that stands now.
export class Announcer {
  private enabled = false;
  private voice: SpeechSynthesisVoice | null = null;
  private line: SpeechSynthesisUtterance | null = null;
  private ticket = 0;

  static supported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  // Off until the person turns it on; their choice is remembered on this device
  static remembered(): boolean {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'on';
    } catch {
      return false;
    }
  }

  enable(): void {
    if (!Announcer.supported()) return;
    this.enabled = true;
    this.pickVoice();
    window.speechSynthesis.onvoiceschanged = () => this.pickVoice();
    this.remember('on');
  }

  disable(): void {
    this.enabled = false;
    if (Announcer.supported()) window.speechSynthesis.cancel();
    this.remember('off');
  }

  get on(): boolean {
    return this.enabled;
  }

  // interrupt: drop anything still being said, for news that replaces it
  say(text: string, { interrupt = false }: { interrupt?: boolean } = {}): void {
    if (!this.enabled || !Announcer.supported()) return;
    const synth = window.speechSynthesis;
    const ticket = ++this.ticket;
    if (interrupt && (synth.speaking || synth.pending)) {
      synth.cancel();
      // Chrome drops an utterance queued in the same tick as cancel(), so the new line waits a
      // moment; a newer price arriving in that moment replaces it instead of queueing behind it
      window.setTimeout(() => {
        if (ticket === this.ticket) this.speak(text);
      }, 80);
      return;
    }
    this.speak(text);
  }

  private speak(text: string): void {
    const synth = window.speechSynthesis;
    const line = new SpeechSynthesisUtterance(text);
    if (this.voice) {
      line.voice = this.voice;
      line.lang = this.voice.lang;
    } else {
      line.lang = 'en-IN';
    }
    line.rate = 1.08;
    // Held on to, as Chrome stops speaking a line that has been garbage collected
    this.line = line;
    line.onend = () => {
      if (this.line === line) this.line = null;
    };
    // Safari and Chrome can leave the queue paused after a cancel
    synth.resume();
    synth.speak(line);
  }

  private pickVoice(): void {
    const voices = window.speechSynthesis.getVoices();
    this.voice =
      voices.find((voice) => voice.lang === 'en-IN') ??
      voices.find((voice) => voice.lang === 'en-GB') ??
      voices.find((voice) => voice.lang.startsWith('en')) ??
      null;
  }

  private remember(value: 'on' | 'off'): void {
    try {
      localStorage.setItem(STORAGE_KEY, value);
    } catch {
      // Private browsing: the choice lasts for this visit only
    }
  }
}
