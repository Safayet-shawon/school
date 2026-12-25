import { api } from '../client';
import type { LoginRequest, PasswordReset, RecoveryRequest } from '../types';

export const authService = {
  login: (body: LoginRequest) => api.post('/auth/login', { body }),
  logout: () => api.post('/auth/logout'),
  requestRecovery: (body: RecoveryRequest) => api.post('/auth/recovery-requests', { body }),
  resetPassword: (body: PasswordReset) => api.post('/auth/password-resets', { body }),
};
