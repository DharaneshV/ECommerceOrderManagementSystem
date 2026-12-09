import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CartPage } from './cart-page';

describe('CartPage', () => {
  let fixture: ComponentFixture<CartPage>;
  let http: HttpTestingController;
  let page: HTMLElement;

  const item = {
    productId: 7,
    name: 'USB-C Cable',
    unitPrice: 100,
    quantity: 1,
    lineTotal: 100,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CartPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });

    fixture = TestBed.createComponent(CartPage);
    http = TestBed.inject(HttpTestingController);
    page = fixture.nativeElement;

    fixture.detectChanges();
    http.expectOne({ method: 'GET', url: '/api/cart' })
      .flush({ items: [item], total: 100 });
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  function clickButton(label: string): void {
    const button = Array.from(page.querySelectorAll('button'))
      .find(element => element.textContent?.trim() === label);

    if (!button) throw new Error(`Could not find the ${label} button.`);
    button.click();
  }

  it('sets the exact quantity and shows the refreshed total', () => {
    const quantity = page.querySelector<HTMLInputElement>('#quantity-7')!;
    quantity.value = '3';
    clickButton('Update');

    const update = http.expectOne({ method: 'PUT', url: '/api/cart/items/7' });
    expect(update.request.body).toEqual({ quantity: 3 });
    update.flush(null, { status: 204, statusText: 'No Content' });

    http.expectOne({ method: 'GET', url: '/api/cart' })
      .flush({ items: [{ ...item, quantity: 3, lineTotal: 300 }], total: 300 });
    fixture.detectChanges();

    expect(page.textContent).toContain('Total: 300.00');
  });

  it('shows the empty state after removing the last item', () => {
    clickButton('Remove');

    http.expectOne({ method: 'DELETE', url: '/api/cart/items/7' })
      .flush(null, { status: 204, statusText: 'No Content' });

    http.expectOne({ method: 'GET', url: '/api/cart' })
      .flush({ items: [], total: 0 });
    fixture.detectChanges();

    expect(page.textContent).toContain('Your cart is empty.');
    expect(page.textContent).not.toContain('USB-C Cable');
  });

  it('rejects zero quantity before sending an update', () => {
    const quantity = page.querySelector<HTMLInputElement>('#quantity-7')!;
    quantity.value = '0';
    clickButton('Update');
    fixture.detectChanges();

    http.expectNone({ method: 'PUT', url: '/api/cart/items/7' });
    expect(page.querySelector('[role="alert"]')?.textContent)
      .toContain('Enter a whole number');
  });
});
