// Every staff request: returns the data, or throws with words a person can act on
export default async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...init, headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000) }).catch(() => null);
  const data = (await response?.json().catch(() => null)) as (T & { error?: string }) | null | undefined;
  if (!response?.ok || !data) throw new Error(data?.error ?? 'No connection to the server');
  return data;
}
