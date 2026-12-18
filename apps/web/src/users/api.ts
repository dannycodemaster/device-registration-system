import { apiBaseUrl, responseError } from '../devices/api';
import type { RegisteredUser, RegisterUserInput } from './types';

export async function listUsers(
  signal?: AbortSignal,
): Promise<RegisteredUser[]> {
  const response = await fetch(`${apiBaseUrl}/users`, { signal });
  if (!response.ok) {
    throw await responseError(response);
  }
  return (await response.json()) as RegisteredUser[];
}

export async function registerUser(
  input: RegisterUserInput,
): Promise<RegisteredUser> {
  const response = await fetch(`${apiBaseUrl}/users/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw await responseError(response);
  }
  return (await response.json()) as RegisteredUser;
}

export async function loginUser(
  email: string,
  password: string,
): Promise<RegisteredUser> {
  const response = await fetch(`${apiBaseUrl}/users/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) {
    throw await responseError(response);
  }
  return (await response.json()) as RegisteredUser;
}

export async function deleteUser(id: string): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/users/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw await responseError(response);
  }
}
