import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize, type Observable } from 'rxjs';
import { apiErrorMessage } from '../shared/api-error';
import { CartService, type Cart } from './cart.service';

@Component({
  selector: 'app-cart-page',
  standalone: true,
  imports: [DecimalPipe, RouterLink],
  template: `
    <h1>Shopping cart</h1>

    @if (busy()) {
      <p role="status">Updating cart…</p>
    }

    @if (error()) {
      <p role="alert">{{ error() }}</p>
    }

    @if (signInRequired()) {
      <a routerLink="/login">Sign in</a>
    }

    @if (error() && !cart() && !busy() && !signInRequired()) {
      <button type="button" (click)="loadCart()">Retry loading cart</button>
    }

    @if (cart(); as current) {
      @if (current.items.length) {
        <ul class="cart-list">
          @for (item of current.items; track item.productId) {
            <li class="cart-item-row">
              <div class="cart-item-info">
                <strong>{{ item.name }}</strong>
                <p>Unit price: {{ item.unitPrice | number:'1.2-2' }}</p>
                <p>Subtotal: {{ item.lineTotal | number:'1.2-2' }}</p>
              </div>

              <div class="cart-item-controls">
                <label [for]="'quantity-' + item.productId">Quantity</label>
                <input #quantity type="number" min="1" max="2147483647" step="1"
                       required [id]="'quantity-' + item.productId"
                       [value]="item.quantity" [disabled]="busy()" />

                <button type="button" [disabled]="busy()"
                        (click)="updateQuantity(item.productId, quantity.valueAsNumber)">
                  Update
                </button>
                <button type="button" [disabled]="busy()"
                        (click)="removeItem(item.productId)">
                  Remove
                </button>
              </div>
            </li>
          }
        </ul>

        <div class="cart-summary">
          <p><strong>Total: {{ current.total | number:'1.2-2' }}</strong></p>

          @if (!busy()) {
            <a class="button-link" routerLink="/checkout">Proceed to checkout</a>
          }
        </div>
      } @else {
        <p class="empty-state">Your cart is empty.</p>
      }
    }

    <div class="page-back-link">
      <a routerLink="/catalog">Continue shopping</a>
    </div>
  `,
})
export class CartPage implements OnInit {
  private readonly service = inject(CartService);

  readonly cart = signal<Cart | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly signInRequired = signal(false);

  ngOnInit(): void {
    this.loadCart();
  }

  updateQuantity(productId: number, quantity: number): void {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 2147483647) {
      this.error.set('Enter a whole number between 1 and 2147483647.');
      return;
    }

    this.save(this.service.updateQuantity(productId, quantity));
  }

  removeItem(productId: number): void {
    this.save(this.service.removeItem(productId));
  }

  loadCart(): void {
    this.busy.set(true);
    this.error.set('');
    this.signInRequired.set(false);

    this.service.getCart()
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: cart => this.cart.set(cart),
        error: (response: HttpErrorResponse) => {
          this.cart.set(null);
          this.showError(response, 'Could not load the cart. Reopen the page to try again.');
        },
      });
  }

  private save(request: Observable<void>): void {
    if (this.busy()) return;

    this.busy.set(true);
    this.error.set('');

    request.subscribe({
      next: () => this.loadCart(),
      error: (response: HttpErrorResponse) => {
        this.busy.set(false);
        this.showError(response, 'Could not update the cart.');
      },
    });
  }

  private showError(response: HttpErrorResponse, message: string): void {
    if (response.status === 401) {
      this.cart.set(null);
      this.signInRequired.set(true);
      this.error.set('Sign in to view or change your cart.');
      return;
    }

    this.error.set(apiErrorMessage(response, message));
  }
}
