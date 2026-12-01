import type { CurrentUser } from '@hammerxi/shared';
import type { users } from '../database/schema.js';

export const toCurrentUser = (user: typeof users.$inferSelect): CurrentUser => ({
  id: user.id,
  email: user.email,
  displayName: user.displayName,
  emailVerified: user.emailVerified,
  createdAt: user.createdAt.toISOString(),
});
