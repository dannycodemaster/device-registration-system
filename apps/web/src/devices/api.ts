import type { CreateDeviceInput, RegisteredDevice } from './types';

function apiUrl(): string {
  const configuredUrl =
    import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
  const pageHostname =
    typeof window === 'undefined' ? 'localhost' : window.location.hostname;

  return configuredUrl
    .replace(/^http:\/\/localhost(?=:)/, `http://${pageHostname}`)
    .replace(/\/+$/, '');
}

export const apiBaseUrl = apiUrl();

export async function responseError(response: Response): Promise<Error> {
  const body: unknown = await response.json();
  if (typeof body === 'object' && body !== null && 'message' in body) {
    const message = body.message;
    if (typeof message === 'string') {
      return new Error(message);
    }
    if (Array.isArray(message) && message.every((item) => typeof item === 'string')) {
      return new Error(message.join(' '));
    }
  }

  return new Error(`Request failed (${response.status}).`);
}

export async function listDevices(
  signal?: AbortSignal,
): Promise<RegisteredDevice[]> {
  const response = await fetch(`${apiBaseUrl}/devices`, { signal });
  if (!response.ok) {
    throw await responseError(response);
  }
  return (await response.json()) as RegisteredDevice[];
}

export async function createDevice(
  input: CreateDeviceInput,
): Promise<RegisteredDevice> {
  const response = await fetch(`${apiBaseUrl}/devices`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw await responseError(response);
  }
  return (await response.json()) as RegisteredDevice;
}
