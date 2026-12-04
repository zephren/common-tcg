/**
 * Shared validation constants and API contract types for player accounts.
 */

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 24;
export const USERNAME_REGEX = /^[a-zA-Z0-9_-]{3,24}$/;

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export interface AccountProfile {
  id: number;
  username: string;
  createdAt: string;
  lastLoginAt: string;
}

export interface AccountSessionResponse {
  account: AccountProfile | null;
}

export interface RegisterAccountRequest {
  username: string;
  password: string;
}

export interface LoginAccountRequest {
  username: string;
  password: string;
}

export interface UpdateUsernameRequest {
  username: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}
