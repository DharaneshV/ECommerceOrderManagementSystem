import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';
import { ProductDetailsPage } from './product-details-page';

describe('ProductDetailsPage', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('loads product details and adds selected quantity to cart', () => {
    TestBed.configureTestingModule({
      imports: [ProductDetailsPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ id: '9' })) },
        },
      ],
    });

    const fixture = TestBed.createComponent(ProductDetailsPage);
    const http = TestBed.inject(HttpTestingController);
    const page: HTMLElement = fixture.nativeElement;

    fixture.detectChanges();
    http.expectOne({ method: 'GET', url: '/api/products/9' }).flush({
      id: 9,
      name: 'Mechanical Keyboard',
      price: 89.99,
      categoryId: 3,
      categoryName: 'Accessories',
      description: 'Tactile switches',
      availableStock: 12,
    });
    fixture.detectChanges();

    expect(page.textContent).toContain('Mechanical Keyboard');
    expect(page.textContent).toContain('Tactile switches');
    expect(page.textContent).toContain('Available stock: 12');

    const qty = page.querySelector<HTMLInputElement>('#detail-qty')!;
    qty.value = '2';
    page.querySelector<HTMLButtonElement>('button')!.click();

    const addReq = http.expectOne({ method: 'POST', url: '/api/cart/items' });
    expect(addReq.request.body).toEqual({ productId: 9, quantity: 2 });
    addReq.flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne({ method: 'GET', url: '/api/cart' }).flush({ items: [], total: 0 });
    fixture.detectChanges();

    expect(page.textContent).toContain('Added 2 × Mechanical Keyboard to your cart.');
  });
});
