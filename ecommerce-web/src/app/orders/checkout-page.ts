import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, isDevMode, OnInit, signal } from '@angular/core';
import {
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
  type ValidatorFn,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { CartService, type Cart } from '../cart/cart.service';
import { apiErrorMessage } from '../shared/api-error';
import { OrdersService, type OrderDetails } from './orders.service';

const allItemsReviewed: ValidatorFn = control => {
  const reviewed = control.value as boolean[];
  return reviewed.length > 0 && reviewed.every(value => value)
    ? null
    : { itemsNotReviewed: true };
};

const postalCodeValidator: ValidatorFn = control => {
  const value = String(control.value ?? '').trim();
  if (!value) return null;
  return /^[A-Za-z0-9 -]{4,10}$/.test(value)
    ? null
    : { invalidPostalCode: true };
};

@Component({
  selector: 'app-checkout-page',
  standalone: true,
  imports: [DecimalPipe, RouterLink, ReactiveFormsModule],
  template: `
    <h1>Checkout</h1>

    @if (error()) {
      <p role="alert">{{ error() }}</p>
    }

    @if (signInRequired()) {
      <a routerLink="/login">Sign in</a>
    }

    @if (error() && !cart() && !order() && !loading() && !signInRequired()) {
      <button type="button" (click)="loadCart()">Retry loading cart</button>
    }

    @if (loading()) {
      <p role="status">Loading your cart…</p>
    } @else if (order(); as confirmed) {
      <p role="status">Order #{{ confirmed.id }} confirmed.</p>
      <p>Total: {{ confirmed.total | number:'1.2-2' }}</p>
      @if (confirmed.deliveryAddress) {
        <p>Delivery address: {{ confirmed.deliveryAddress }}</p>
      }
      @if (confirmed.paymentMethod) {
        <p>Payment: {{ confirmed.paymentMethod }} ({{ confirmed.paymentStatus }})</p>
      }
      <a class="action-link" routerLink="/orders">View order history</a>
    } @else if (cart(); as current) {
      @if (current.items.length) {
        <form class="checkout-form" [formGroup]="checkoutForm" (ngSubmit)="placeOrder()">
          <fieldset formGroupName="deliveryAddress" [disabled]="placing()">
            <legend>Delivery address</legend>

            <div>
              <label for="checkout-street">Street address</label>
              <input id="checkout-street" type="text" formControlName="street"
                     maxlength="250" placeholder="221B Baker Street" />
              @if (addressControls.street.touched && addressControls.street.invalid) {
                <p role="alert">Enter a street address (at least 5 characters).</p>
              }
            </div>

            <div class="address-row">
              <div>
                <label for="checkout-city">City</label>
                <input id="checkout-city" type="text" formControlName="city"
                       maxlength="100" placeholder="Bengaluru" />
                @if (addressControls.city.touched && addressControls.city.invalid) {
                  <p role="alert">Enter a city name.</p>
                }
              </div>

              <div>
                <label for="checkout-postal">Postal code</label>
                <input id="checkout-postal" type="text" formControlName="postalCode"
                       maxlength="10" placeholder="560001" />
                @if (addressControls.postalCode.touched && addressControls.postalCode.invalid) {
                  <p role="alert">Enter a valid postal code (4–10 letters/digits).</p>
                }
              </div>
            </div>
          </fieldset>

          <div>
            <label for="checkout-payment-method">Payment method</label>
            <select id="checkout-payment-method" formControlName="paymentMethod">
              <option value="Simulated Card">Simulated Card</option>
              <option value="UPI (Simulated)">UPI (Simulated)</option>
              <option value="Cash on Delivery">Cash on Delivery</option>
            </select>
          </div>

          <fieldset formArrayName="reviewedItems" [disabled]="placing()">
            <legend>Review your cart</legend>
            @for (item of current.items; track item.productId; let i = $index) {
              <label class="checkbox-row" [for]="'review-item-' + item.productId">
                <input type="checkbox" [id]="'review-item-' + item.productId"
                       [formControlName]="i" />
                <span>{{ item.name }} × {{ item.quantity }} · {{ item.lineTotal | number:'1.2-2' }}</span>
              </label>
            }
          </fieldset>

          @if (checkoutForm.controls.reviewedItems.touched &&
               checkoutForm.controls.reviewedItems.hasError('itemsNotReviewed')) {
            <p role="alert">Review all cart items before placing the order.</p>
          }

          <p class="checkout-total"><strong>Total: {{ current.total | number:'1.2-2' }}</strong></p>

          <label class="checkbox-row" for="accept-simulated-payment">
            <input type="checkbox" id="accept-simulated-payment"
                   formControlName="acceptSimulatedPayment" />
            <span>I understand that payment is simulated.</span>
          </label>

          @if (checkoutForm.controls.acceptSimulatedPayment.touched &&
               checkoutForm.controls.acceptSimulatedPayment.invalid) {
            <p role="alert">Acknowledge the simulated payment to continue.</p>
          }

          <div class="checkout-actions">
            <button type="submit" [disabled]="placing()">
              {{ placing() ? 'Placing order…' : 'Place order' }}
            </button>
            @if (development) {
              <button type="button" class="button-secondary" [disabled]="placing()"
                      (click)="placeOrder(true)">
                Simulate payment decline
              </button>
            }
          </div>
        </form>
        <div class="page-back-link">
          <a routerLink="/cart">Back to cart</a>
        </div>
      } @else {
        <p>Your cart is empty.</p>
        <a routerLink="/catalog">Continue shopping</a>
      }
    }
  `,
})
export class CheckoutPage implements OnInit {
  private readonly carts = inject(CartService);
  private readonly orders = inject(OrdersService);

  readonly development = isDevMode();
  readonly cart = signal<Cart | null>(null);
  readonly order = signal<OrderDetails | null>(null);
  readonly loading = signal(true);
  readonly placing = signal(false);
  readonly error = signal('');
  readonly signInRequired = signal(false);

  readonly checkoutForm = new FormGroup({
    deliveryAddress: new FormGroup({
      street: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.minLength(5), Validators.maxLength(250)],
      }),
      city: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.minLength(2), Validators.maxLength(100)],
      }),
      postalCode: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, postalCodeValidator],
      }),
    }),
    paymentMethod: new FormControl('Simulated Card', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    reviewedItems: new FormArray<FormControl<boolean>>([], {
      validators: [allItemsReviewed],
    }),
    acceptSimulatedPayment: new FormControl(false, {
      nonNullable: true,
      validators: [Validators.requiredTrue],
    }),
  });

  get addressControls() {
    return this.checkoutForm.controls.deliveryAddress.controls;
  }

  ngOnInit(): void {
    this.loadCart();
  }

  loadCart(): void {
    this.loading.set(true);
    this.error.set('');
    this.signInRequired.set(false);

    this.carts.getCart()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: cart => {
          const reviewedItems = this.checkoutForm.controls.reviewedItems;
          reviewedItems.clear();
          for (const _item of cart.items) {
            reviewedItems.push(new FormControl(false, { nonNullable: true }));
          }
          this.checkoutForm.controls.acceptSimulatedPayment.reset(false);
          this.checkoutForm.markAsPristine();
          this.checkoutForm.markAsUntouched();
          this.cart.set(cart);
        },
        error: response => this.showError(response, 'Could not load your cart.'),
      });
  }

  placeOrder(simulateDecline = false): void {
    if (
      this.placing() ||
      this.loading() ||
      !this.cart()?.items.length ||
      this.order() ||
      (simulateDecline && !this.development)
    ) {
      return;
    }

    if (this.checkoutForm.invalid) {
      this.checkoutForm.markAllAsTouched();
      return;
    }

    this.placing.set(true);
    this.error.set('');

    const { street, city, postalCode } = this.checkoutForm.controls.deliveryAddress.getRawValue();
    const formattedAddress = `${street.trim()}, ${city.trim()} ${postalCode.trim()}`;
    const paymentMethod = this.checkoutForm.controls.paymentMethod.getRawValue();

    this.orders.checkout({
      deliveryAddress: formattedAddress,
      paymentMethod,
      simulateDecline,
    })
      .pipe(finalize(() => this.placing.set(false)))
      .subscribe({
        next: order => {
          this.carts.clearLocalCart();
          this.cart.set(null);
          this.order.set(order);
        },
        error: response => this.showError(response, 'Could not place your order.'),
      });
  }

  private showError(response: HttpErrorResponse, fallback: string): void {
    if (response.status === 401) {
      this.cart.set(null);
      this.signInRequired.set(true);
      this.error.set('Sign in to continue to checkout.');
      return;
    }

    this.error.set(apiErrorMessage(response, fallback));
  }
}
