import { answer } from '@/mocks/server';

/**
 * The fictional API over real HTTP. next.config.ts recognises "route.mock.ts"
 * only in mock mode, so a live build has no such address.
 */
export { answer as GET, answer as POST, answer as PUT, answer as DELETE };
