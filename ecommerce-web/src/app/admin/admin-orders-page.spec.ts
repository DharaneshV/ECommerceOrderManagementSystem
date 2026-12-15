import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { AdminOrdersPage } from './admin-orders-page';

describe('AdminOrdersPage', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('loads all orders and cancels an order', () => {
    TestBed.configureTestingModule({
      imports: [AdminOrdersPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    const fixture = TestBed.createComponent(AdminOrdersPage);
    const http = TestBed.inject(HttpTestingController);
    const page: HTMLElement = fixture.nativeElement;

    fixture.detectChanges();
    const order = {
      id: 101,
      userId: 'u1',
      customerEmail: 'customer@demo.local',
      createdAtUtc: '2026-12-10T10:00:00Z',
      status: 'Confirmed',
      deliveryAddress: '221B Baker St',
      paymentMethod: 'Simulated Card',
      paymentStatus: 'Paid',
      total: 199.99,
      itemCount: 2,
    };

    http.expectOne({ method: 'GET', url: '/api/admin/orders' }).flush([order]);
    fixture.detectChanges();

    expect(page.textContent).toContain('customer@demo.local');
    expect(page.textContent).toContain('221B Baker St');

    const cancelBtn = Array.from(page.querySelectorAll('button'))
      .find(b => b.textContent?.trim() === 'Cancel')!;
    cancelBtn.click();

    const patch = http.expectOne({ method: 'PATCH', url: '/api/orders/101/status' });
    expect(patch.request.body).toEqual({ status: 'Cancelled' });
    patch.flush(null, { status: 204, statusText: 'No Content' });

    http.expectOne({ method: 'GET', url: '/api/admin/orders' }).flush([
      { ...order, status: 'Cancelled', paymentStatus: 'Refunded' },
    ]);
    fixture.detectChanges();

    expect(page.textContent).toContain('Order #101 marked as Cancelled.');
  });
});
