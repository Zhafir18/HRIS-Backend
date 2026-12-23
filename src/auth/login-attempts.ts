import { HttpException, HttpStatus } from '@nestjs/common';

const MAX_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000;

/**
 * Limits password guesses per account. Counting per IP address would lock out a
 * whole office behind one connection. Kept in memory: it resets on restart and
 * is not shared between instances.
 */
export class LoginAttempts {
  private readonly attempts = new Map<string, { count: number; resetAt: number }>();

  /** Call before checking the password, so parallel guesses are counted too. */
  register(email: string): void {
    const now = Date.now();
    this.removeExpired(now);

    const key = this.key(email);
    const entry = this.attempts.get(key) ?? { count: 0, resetAt: now + WINDOW_MS };
    if (entry.count >= MAX_ATTEMPTS) {
      const minutes = Math.ceil((entry.resetAt - now) / 60_000);
      throw new HttpException(
        `Terlalu banyak percobaan login. Coba lagi dalam ${minutes} menit atau reset password.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    entry.count += 1;
    this.attempts.set(key, entry);
  }

  clear(email: string): void {
    this.attempts.delete(this.key(email));
  }

  // Every entry lives equally long, so the map is ordered by expiry.
  private removeExpired(now: number): void {
    for (const [key, entry] of this.attempts) {
      if (entry.resetAt > now) break;
      this.attempts.delete(key);
    }
  }

  private key(email: string): string {
    return email.trim().toLowerCase();
  }
}
