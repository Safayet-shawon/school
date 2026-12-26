import 'server-only';
import { cache } from 'react';
import { serverGet } from '@/api/server-client';

/** Resolved once per request and shared by every server component. */
export const getInstitution = cache(() => serverGet('/institution'));
