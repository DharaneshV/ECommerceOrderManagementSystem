import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OrderHistoryPage } from './order-history-page';

describe('OrderHistoryPage', () => {
  let fixture: ComponentFixture<OrderHistoryPage>;
  let http: HttpTestingController;
  let page: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [OrderHistoryPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });

    fixture = TestBed.createComponent(OrderHistoryPage);
    http = TestBed.inject(HttpTestingController);
    page = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('opens the selected order and displays its saved items and total', () => {
    const order = {
      id: 42,
      createdAtUtc: '2026-12-10T12:00:00Z',
      status: 'Confirmed',
      total: 200,
    };

    http.expectOne({ method: 'GET', url: '/api/orders' }).flush([order]);
    fixture.detectChanges();

    expect(page.textContent).toContain('Order #42');
    expect(page.querySelector('#order-heading')).toBeNull();

    const button = Array.from(page.querySelectorAll('button'))
      .find(element => element.textContent?.trim() === 'View details');

    if (!button) throw new Error('Could not find the View details button.');
    button.click();

    http.expectOne({ method: 'GET', url: '/api/orders/42' }).flush({
      ...order,
      items: [{
        productId: 7,
        productName: 'USB-C Cable',
        unitPrice: 100,
        quantity: 2,
        lineTotal: 200,
      }],
    });
    fixture.detectChanges();

    const details = page.querySelector('section[aria-labelledby="order-heading"]');
    expect(details?.textContent).toContain('USB-C Cable × 2');
    expect(details?.textContent).toContain('Unit price 100.00');
    expect(details?.textContent).toContain('Total: 200.00');
  });

  it('shows a sign-in link when the API rejects the session', () => {
    http.expectOne({ method: 'GET', url: '/api/orders' })
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();

    expect(page.querySelector('[role="alert"]')?.textContent)
      .toContain('Sign in to view your orders.');
    expect(page.querySelector('a[href="/login"]')).not.toBeNull();
  });

  it('cancels an eligible order and updates the UI', () => {
    const order = {
      id: 42,
      createdAtUtc: '2026-12-10T12:00:00Z',
      status: 'Confirmed',
      total: 200,
    };

    http.expectOne({ method: 'GET', url: '/api/orders' }).flush([order]);
    fixture.detectChanges();

    const cancelBtn = Array.from(page.querySelectorAll('button'))
      .find(element => element.textContent?.trim() === 'Cancel order')!;
    cancelBtn.click();

    http.expectOne({ method: 'POST', url: '/api/orders/42/cancel' }).flush({
      ...order,
      status: 'Cancelled',
      paymentStatus: 'Refunded',
      items: [],
    });
    fixture.detectChanges();

    expect(page.textContent).toContain('Order #42 cancelled.');
    expect(page.textContent).toContain('Cancelled');
  });
});
