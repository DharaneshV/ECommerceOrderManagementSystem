import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CheckoutPage } from './checkout-page';

describe('CheckoutPage', () => {
  let fixture: ComponentFixture<CheckoutPage>;
  let http: HttpTestingController;
  let page: HTMLElement;

  const cart = {
    items: [
      {
        productId: 7,
        name: 'USB-C Cable',
        unitPrice: 100,
        quantity: 2,
        lineTotal: 200,
      },
    ],
    total: 200,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CheckoutPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });

    fixture = TestBed.createComponent(CheckoutPage);
    http = TestBed.inject(HttpTestingController);
    page = fixture.nativeElement;

    fixture.detectChanges();
    http.expectOne({ method: 'GET', url: '/api/cart' }).flush(cart);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  function findButton(label: string): HTMLButtonElement {
    const button = Array.from(page.querySelectorAll('button'))
      .find(element => element.textContent?.trim() === label);

    if (!button) throw new Error(`Could not find "${label}" button.`);
    return button;
  }

  function setInput(selector: string, value: string): void {
    const input = page.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  function completeCheckoutReview(): void {
    setInput('#checkout-street', '221B Baker Street');
    setInput('#checkout-city', 'Bengaluru');
    setInput('#checkout-postal', '560001');
    page.querySelector<HTMLInputElement>('#review-item-7')!.click();
    page.querySelector<HTMLInputElement>('#accept-simulated-payment')!.click();
    fixture.detectChanges();
  }

  it('places the order once and shows the confirmation', () => {
    completeCheckoutReview();
    const placeOrder = findButton('Place order');
    placeOrder.click();
    fixture.detectChanges();
    expect(placeOrder.disabled).toBe(true);
    placeOrder.click();

    const request = http.expectOne({
      method: 'POST',
      url: '/api/orders/checkout',
    });
    expect(request.request.body).toEqual({
      deliveryAddress: '221B Baker Street, Bengaluru 560001',
      paymentMethod: 'Simulated Card',
      simulateDecline: false,
    });

    request.flush(
      {
        id: 42,
        createdAtUtc: '2026-12-10T12:00:00Z',
        status: 'Confirmed',
        total: 200,
        items: [
          {
            productId: 7,
            productName: 'USB-C Cable',
            unitPrice: 100,
            quantity: 2,
            lineTotal: 200,
          },
        ],
      },
      { status: 201, statusText: 'Created' },
    );
    fixture.detectChanges();

    expect(page.textContent).toContain('Order #42 confirmed.');
    expect(page.querySelector('a[href="/orders"]')).not.toBeNull();
    expect(page.querySelector('button')).toBeNull();
  });

  it('shows a payment decline and lets the customer retry', () => {
    completeCheckoutReview();
    findButton('Simulate payment decline').click();

    const request = http.expectOne({
      method: 'POST',
      url: '/api/orders/checkout',
    });
    expect(request.request.body).toEqual({
      deliveryAddress: '221B Baker Street, Bengaluru 560001',
      paymentMethod: 'Simulated Card',
      simulateDecline: true,
    });

    request.flush(
      { message: 'Simulated payment declined. Your cart is unchanged.' },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();

    expect(page.querySelector('[role="alert"]')?.textContent)
      .toContain('Simulated payment declined.');
    expect(page.textContent).toContain('USB-C Cable');
    expect(findButton('Place order').disabled).toBe(false);
  });

  it('requires delivery address, reviewing all items, and acknowledging simulated payment before posting', () => {
    setInput('#checkout-postal', '!');
    findButton('Place order').click();
    fixture.detectChanges();

    http.expectNone({ method: 'POST', url: '/api/orders/checkout' });
    expect(page.textContent).toContain('Enter a street address');
    expect(page.textContent).toContain('Enter a valid postal code');
    expect(page.textContent).toContain(
      'Review all cart items before placing the order.',
    );
    expect(page.textContent).toContain(
      'Acknowledge the simulated payment to continue.',
    );
  });
});
