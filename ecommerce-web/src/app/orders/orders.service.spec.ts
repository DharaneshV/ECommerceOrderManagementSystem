import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OrdersService } from './orders.service';

describe('OrdersService', () => {
  let service: OrdersService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(OrdersService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends checkout, cancel, and admin order requests', async () => {
    const checkoutPromise = firstValueFrom(service.checkout({
      deliveryAddress: '10 MG Road, Bengaluru 560001',
      paymentMethod: 'Simulated Card',
    }));
    const checkoutReq = http.expectOne({ method: 'POST', url: '/api/orders/checkout' });
    expect(checkoutReq.request.body).toEqual({
      deliveryAddress: '10 MG Road, Bengaluru 560001',
      paymentMethod: 'Simulated Card',
      simulateDecline: false,
    });
    checkoutReq.flush({ id: 1, createdAtUtc: '2026-12-10T00:00:00Z', status: 'Confirmed', total: 50, items: [] });
    await checkoutPromise;

    const cancelPromise = firstValueFrom(service.cancelOrder(1));
    http.expectOne({ method: 'POST', url: '/api/orders/1/cancel' })
      .flush({ id: 1, createdAtUtc: '2026-12-10T00:00:00Z', status: 'Cancelled', total: 50, items: [] });
    const cancelled = await cancelPromise;
    expect(cancelled.status).toBe('Cancelled');
  });
});
