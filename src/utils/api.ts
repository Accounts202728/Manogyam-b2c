export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
    headers?: Record<string, string>;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...options.headers,
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const response = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const contentType = response.headers.get('content-type') || '';
  if (!response.ok) {
    let errBody: { code?: string; error?: string; details?: unknown } = {};
    if (contentType.includes('application/json')) {
      errBody = await response.json().catch(() => ({}));
    }
    throw new ApiError(
      response.status,
      errBody.code || 'API_ERROR',
      errBody.error || `Request failed (${response.status})`,
      errBody.details
    );
  }

  if (contentType.includes('text/csv')) {
    return (await response.text()) as unknown as T;
  }
  return (await response.json()) as T;
}
