import { orgHeader } from './storage';
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** Calls one of the site's API routes. Every route takes a JSON body by POST and returns JSON. */
export async function post<T>(path: string, body: object, headers: Record<string, string> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', ...orgHeader(), ...headers }, body: JSON.stringify(body) });
  } catch {
    throw new ApiError('Could not reach the site. Check your connection and try again.', 0);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(json.error || 'Something went wrong. Try again.', res.status);
  return json as T;
}

/** The stamp that changes whenever anything is saved, or null when it can't be read. */
export async function fetchVersion(): Promise<string | null> {
  const res = await fetch('/api/ping', { cache: 'no-store', headers: orgHeader() });
  const { v } = await res.json();
  return v;
}
