import type { HttpErrorResponse } from '@angular/common/http';

interface ApiErrorBody {
  message?: unknown;
  requestId?: unknown;
  errors?: unknown;
}

export function apiErrorMessage(
  response: HttpErrorResponse,
  fallback: string,
): string {
  if (response.status === 0) {
    return 'Could not reach the API. Check your connection and try again.';
  }

  const body = response.error;
  const problem = body && typeof body === 'object'
    ? body as ApiErrorBody
    : undefined;

  if (response.status >= 500) {
    const requestId = problem?.requestId;
    return typeof requestId === 'string' && requestId.trim()
      ? `${fallback} Reference: ${requestId}.`
      : fallback;
  }

  if (response.status === 400 &&
      problem?.errors && typeof problem.errors === 'object') {
    const messages = Object.values(problem.errors).flat()
      .filter((value): value is string =>
        typeof value === 'string' && value.trim().length > 0,
      );

    if (messages.length) return messages.join(' ');
  }

  if (response.status === 400 || response.status === 409) {
    const message = problem?.message;
    if (typeof message === 'string' && message.trim()) return message;
  }

  return fallback;
}
