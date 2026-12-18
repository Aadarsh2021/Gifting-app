import type { UserProfile } from '../../store/useAppStore';
import { apiJson } from './client';

export function authenticateUnified(params: {
  identifier: string;
  method: 'OTP' | 'Google' | 'Apple';
}): Promise<{ isNewUser: boolean; user: UserProfile }> {
  return apiJson('/api/auth/continue', {
    method: 'POST',
    auth: false,
    body: params,
    fallbackError: 'Auth failed',
  });
}

export function updateDisplayName(params: {
  identifier: string;
  name: string;
}): Promise<{ user: UserProfile }> {
  return apiJson('/api/auth/name', {
    method: 'POST',
    auth: false,
    body: params,
    fallbackError: 'Name update failed',
  });
}

export function verifySelfieKycApi(params?: {
  selfieUrl?: string;
  idDocUrl?: string;
  notes?: string;
}): Promise<{ kycStatus: string }> {
  return apiJson('/api/kyc/verify', {
    method: 'POST',
    retryOn401: false,
    body: params || {},
    fallbackError: 'KYC verification failed',
  });
}

export function deleteAccountApi(): Promise<{ deleted: boolean }> {
  return apiJson('/api/account', {
    method: 'DELETE',
    retryOn401: false,
    fallbackError: 'Account deletion failed',
  });
}

export function updateProfileApi(patch: {
  name?: string;
  language?: string;
  city?: string;
  avatar?: string;
  gender?: 'Male' | 'Female' | 'Other';
}): Promise<{ ok: boolean; user: any }> {
  return apiJson('/api/profile/update', {
    method: 'POST',
    body: patch,
    fallbackError: 'Failed to update profile',
  });
}
