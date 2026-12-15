import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CartService } from './cart.service';

describe('CartService', () => {
  let service: CartService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(CartService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('updates shared RxJS cart$ and itemCount$ streams across cart operations', async () => {
    const counts: number[] = [];
    const sub = service.itemCount$.subscribe(count => counts.push(count));

    const getPromise = firstValueFrom(service.getCart());
    http.expectOne({ method: 'GET', url: '/api/cart' }).flush({
      items: [{ productId: 1, name: 'Mouse', unitPrice: 25, quantity: 2, lineTotal: 50 }],
      total: 50,
    });
    await getPromise;
    expect(counts).toEqual([0, 2]);

    const addPromise = firstValueFrom(service.addItem(2, 1));
    http.expectOne({ method: 'POST', url: '/api/cart/items' }).flush(null, { status: 204, statusText: 'No Content' });
    await addPromise;

    http.expectOne({ method: 'GET', url: '/api/cart' }).flush({
      items: [
        { productId: 1, name: 'Mouse', unitPrice: 25, quantity: 2, lineTotal: 50 },
        { productId: 2, name: 'Keyboard', unitPrice: 50, quantity: 1, lineTotal: 50 },
      ],
      total: 100,
    });

    expect(counts).toEqual([0, 2, 3]);
    service.clearLocalCart();
    expect(counts).toEqual([0, 2, 3, 0]);
    sub.unsubscribe();
  });
});
