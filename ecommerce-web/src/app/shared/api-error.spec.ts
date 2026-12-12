import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { apiErrorMessage } from './api-error';

describe('apiErrorMessage', () => {
  const fallback = 'Could not complete the request.';

  it('shows field validation messages from the API', () => {
    const response = new HttpErrorResponse({
      status: 400,
      error: {
        errors: {
          QuantityOnHand: ['Quantity must be zero or greater.'],
          RowVersion: ['Use the latest stock version.'],
        },
      },
    });

    expect(apiErrorMessage(response, fallback)).toBe(
      'Quantity must be zero or greater. Use the latest stock version.',
    );
  });

  it('shows the reason for a checkout conflict', () => {
    const response = new HttpErrorResponse({
      status: 409,
      error: { message: 'Insufficient stock for USB-C Cable.' },
    });

    expect(apiErrorMessage(response, fallback))
      .toBe('Insufficient stock for USB-C Cable.');
  });

  it('shows the request ID on a server error', () => {
    const response = new HttpErrorResponse({
      status: 500,
      error: {
        requestId: 'request-42',
        message: 'Internal exception details',
      },
    });

    expect(apiErrorMessage(response, fallback))
      .toBe('Could not complete the request. Reference: request-42.');
  });

  it('shows a connection message when the API cannot be reached', () => {
    const response = new HttpErrorResponse({ status: 0 });

    expect(apiErrorMessage(response, fallback))
      .toBe('Could not reach the API. Check your connection and try again.');
  });

  it('uses the page fallback when the response has no useful message', () => {
    const response = new HttpErrorResponse({ status: 400, error: null });

    expect(apiErrorMessage(response, fallback)).toBe(fallback);
  });
});
