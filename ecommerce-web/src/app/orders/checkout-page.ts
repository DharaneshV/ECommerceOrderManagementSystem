import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, isDevMode, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { CartService, type Cart } from '../cart/cart.service';
import { apiErrorMessage } from '../shared/api-error';
import { OrdersService, type OrderDetails } from './orders.service';

@Component({
  selector: 'app-checkout-page',
  standalone: true,
  imports: [DecimalPipe, RouterLink],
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
        <ul>
          @for (item of current.items; track item.productId) {
            <li>
              {{ item.name }} × {{ item.quantity }}
              · {{ item.lineTotal | number:'1.2-2' }}
            </li>
          }
        </ul>
        <p><strong>Total: {{ current.total | number:'1.2-2' }}</strong></p>
        <p>Payment is simulated.</p>

        <button type="button" [disabled]="placing()" (click)="placeOrder()">
          {{ placing() ? 'Placing order…' : 'Place order' }}
        </button>
        @if (development) {
          <button type="button" [disabled]="placing()" (click)="placeOrder(true)">
            Simulate payment decline
          </button>
        }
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
        next: cart => this.cart.set(cart),
        error: response => this.showError(response, 'Could not load your cart.'),
      });
  }

  placeOrder(simulateDecline = false): void {
    if (this.placing() || !this.cart()?.items.length || this.order()) return;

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
