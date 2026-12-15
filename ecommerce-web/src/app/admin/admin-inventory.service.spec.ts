import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AdminInventoryService } from './admin-inventory.service';

describe('AdminInventoryService', () => {
  let service: AdminInventoryService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AdminInventoryService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('fetches low-stock, out-of-stock, and adjusts stock', async () => {
    const lowPromise = firstValueFrom(service.getLowStock());
    http.expectOne({ method: 'GET', url: '/api/admin/inventory/low-stock' }).flush([]);
    await lowPromise;

    const outPromise = firstValueFrom(service.getOutOfStock());
    http.expectOne({ method: 'GET', url: '/api/admin/inventory/out-of-stock' }).flush([]);
    await outPromise;

    const adjustPromise = firstValueFrom(service.adjustStock(
      { productId: 4, name: 'Mouse', quantityOnHand: 5, rowVersion: 'AAAAAAAAAAE=' },
      3,
    ));
    const adjustReq = http.expectOne({ method: 'PATCH', url: '/api/admin/inventory/4/adjust' });
    expect(adjustReq.request.body).toEqual({ delta: 3, rowVersion: 'AAAAAAAAAAE=' });
    adjustReq.flush({ productId: 4, name: 'Mouse', quantityOnHand: 8, rowVersion: 'AAAAAAAAAAI=' });
    const adjusted = await adjustPromise;
    expect(adjusted.quantityOnHand).toBe(8);
  });
});
