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
      <a class="action-link" routerLink="/orders">View order history</a>
    } @else if (cart(); as current) {
      @if (current.items.length) {
        <form class="checkout-form" [formGroup]="checkoutForm" (ngSubmit)="placeOrder()">
          <fieldset formArrayName="reviewedItems" [disabled]="placing()">
            <legend>Review your cart</legend>
            @for (item of current.items; track item.productId; let i = $index) {
              <label [for]="'review-item-' + item.productId">
                <input type="checkbox" [id]="'review-item-' + item.productId"
                       [formControlName]="i" />
                {{ item.name }} × {{ item.quantity }}
                · {{ item.lineTotal | number:'1.2-2' }}
              </label>
            }
          </fieldset>

          @if (checkoutForm.controls.reviewedItems.touched &&
               checkoutForm.controls.reviewedItems.hasError('itemsNotReviewed')) {
            <p role="alert">Review all cart items before placing the order.</p>
          }

          <p><strong>Total: {{ current.total | number:'1.2-2' }}</strong></p>

          <label for="accept-simulated-payment">
            <input type="checkbox" id="accept-simulated-payment"
                   formControlName="acceptSimulatedPayment" />
            I understand that payment is simulated.
          </label>

          @if (checkoutForm.controls.acceptSimulatedPayment.touched &&
               checkoutForm.controls.acceptSimulatedPayment.invalid) {
            <p role="alert">Acknowledge the simulated payment to continue.</p>
          }

          <button type="submit" [disabled]="placing()">
            {{ placing() ? 'Placing order…' : 'Place order' }}
          </button>
          @if (development) {
            <button type="button" class="button-secondary" [disabled]="placing()"
                    (click)="placeOrder(true)">
              Simulate payment decline
            </button>
          }
        </form>
        <a routerLink="/cart">Back to cart</a>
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
    reviewedItems: new FormArray<FormControl<boolean>>([], {
      validators: [allItemsReviewed],
    }),
    acceptSimulatedPayment: new FormControl(false, {
      nonNullable: true,
      validators: [Validators.requiredTrue],
    }),
  });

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

    this.orders.checkout(simulateDecline)
      .pipe(finalize(() => this.placing.set(false)))
      .subscribe({
        next: order => {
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
