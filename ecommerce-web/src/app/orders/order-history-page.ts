import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { apiErrorMessage } from '../shared/api-error';
import {
  OrdersService,
  type OrderDetails,
  type OrderSummary,
} from './orders.service';

@Component({
  selector: 'app-order-history-page',
  standalone: true,
  imports: [DatePipe, DecimalPipe, RouterLink],
  template: `
    <h1>My orders</h1>

    @if (notice()) {
      <p role="status">{{ notice() }}</p>
    }
    @if (error()) {
      <p role="alert">{{ error() }}</p>
    }
    @if (signInRequired()) {
      <a routerLink="/login">Sign in</a>
    }

    @if (error() && !orders() && !loading() && !signInRequired()) {
      <button type="button" (click)="loadOrders()">Retry loading orders</button>
    }

    @if (loading()) {
      <p role="status">Loading orders…</p>
    } @else if (orders(); as history) {
      <ul>
        @for (order of history; track order.id) {
          <li class="order-row">
            <span>
              Order #{{ order.id }} · {{ order.createdAtUtc | date:'medium' }}
              · {{ order.status }} · {{ order.total | number:'1.2-2' }}
            </span>
            <span class="order-row-actions">
              <button type="button" [disabled]="openingId() !== null || cancellingId() !== null"
                      (click)="openOrder(order.id)">
                {{ openingId() === order.id ? 'Loading…' : 'View details' }}
              </button>
              @if (order.status !== 'Cancelled') {
                <button type="button" class="button-secondary"
                        [disabled]="cancellingId() !== null"
                        (click)="cancelOrder(order.id)">
                  {{ cancellingId() === order.id ? 'Cancelling…' : 'Cancel order' }}
                </button>
              }
            </span>
          </li>
        } @empty {
          <li>You haven’t placed any orders yet.</li>
        }
      </ul>
    }

    @if (selectedOrder(); as order) {
      <section class="order-details-card" aria-labelledby="order-heading">
        <h2 id="order-heading">Order #{{ order.id }}</h2>
        <p>Status: {{ order.status }}</p>
        @if (order.deliveryAddress) {
          <p>Delivery address: {{ order.deliveryAddress }}</p>
        }
        @if (order.paymentMethod) {
          <p>Payment: {{ order.paymentMethod }} ({{ order.paymentStatus }})</p>
        }
        <ul>
          @for (item of order.items; track item.productId) {
            <li>
              {{ item.productName }} × {{ item.quantity }}
              · Unit price {{ item.unitPrice | number:'1.2-2' }}
              · Subtotal {{ item.lineTotal | number:'1.2-2' }}
            </li>
          }
        </ul>
        <p><strong>Total: {{ order.total | number:'1.2-2' }}</strong></p>
      </section>
    }

    <div class="page-back-link">
      <a routerLink="/catalog">Continue shopping</a>
    </div>
  `,
})
export class OrderHistoryPage implements OnInit {
  private readonly service = inject(OrdersService);

  readonly orders = signal<OrderSummary[] | null>(null);
  readonly selectedOrder = signal<OrderDetails | null>(null);
  readonly loading = signal(true);
  readonly openingId = signal<number | null>(null);
  readonly cancellingId = signal<number | null>(null);
  readonly notice = signal('');
  readonly error = signal('');
  readonly signInRequired = signal(false);

  ngOnInit(): void {
    this.loadOrders();
  }

  loadOrders(): void {
    this.loading.set(true);
    this.error.set('');
    this.signInRequired.set(false);

    this.service.getOrders()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: orders => this.orders.set(orders),
        error: response => this.showError(response, 'Could not load your orders.'),
      });
  }

  openOrder(id: number): void {
    if (this.openingId() !== null) return;

    this.openingId.set(id);
    this.error.set('');
    this.selectedOrder.set(null);

    this.service.getOrder(id)
      .pipe(finalize(() => this.openingId.set(null)))
      .subscribe({
        next: order => this.selectedOrder.set(order),
        error: response => this.showError(response, 'Could not open this order.'),
      });
  }

  cancelOrder(id: number): void {
    if (this.cancellingId() !== null) return;

    this.cancellingId.set(id);
    this.notice.set('');
    this.error.set('');

    this.service.cancelOrder(id)
      .pipe(finalize(() => this.cancellingId.set(null)))
      .subscribe({
        next: updated => {
          this.orders.update(list => list?.map(item =>
            item.id === id
              ? { ...item, status: updated.status, paymentStatus: updated.paymentStatus }
              : item,
          ) ?? null);
          if (this.selectedOrder()?.id === id) {
            this.selectedOrder.set(updated);
          }
          this.notice.set(`Order #${id} cancelled.`);
        },
        error: response => this.showError(response, 'Could not cancel this order.'),
      });
  }

  private showError(response: HttpErrorResponse, fallback: string): void {
    if (response.status === 401) {
      this.orders.set(null);
      this.selectedOrder.set(null);
      this.signInRequired.set(true);
      this.error.set('Sign in to view your orders.');
      return;
    }

    this.error.set(apiErrorMessage(response, fallback));
  }
}
