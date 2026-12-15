import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { OrdersService, type AdminOrderSummary } from '../orders/orders.service';
import { apiErrorMessage } from '../shared/api-error';
import { CurrencyInrPipe } from '../shared/currency-inr.pipe';

@Component({
  selector: 'app-admin-orders-page',
  standalone: true,
  imports: [CurrencyInrPipe, DatePipe],
  template: `
    <section class="admin-orders">
      <header>
        <h1>Order management</h1>
        <button type="button" [disabled]="loading() || updatingId() !== null" (click)="loadOrders()">
          Refresh
        </button>
      </header>

      @if (notice()) {
        <p role="status">{{ notice() }}</p>
      }
      @if (error()) {
        <p role="alert">{{ error() }}</p>
      }

      @if (loading()) {
        <p role="status">Loading orders…</p>
      } @else {
        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Order</th>
                <th scope="col">Customer</th>
                <th scope="col">Date</th>
                <th scope="col">Delivery address</th>
                <th scope="col">Payment</th>
                <th scope="col">Status</th>
                <th scope="col">Total</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (order of orders(); track order.id) {
                <tr>
                  <th scope="row">#{{ order.id }}</th>
                  <td>{{ order.customerEmail }}</td>
                  <td>{{ order.createdAtUtc | date:'mediumDate' }}</td>
                  <td>{{ order.deliveryAddress || '—' }}</td>
                  <td>{{ order.paymentMethod || '—' }} ({{ order.paymentStatus || 'N/A' }})</td>
                  <td>{{ order.status }}</td>
                  <td>{{ order.total | inr }}</td>
                  <td>
                    @if (order.status === 'Pending') {
                      <button type="button"
                              [disabled]="updatingId() !== null"
                              (click)="updateStatus(order.id, 'Confirmed')">
                        Confirm
                      </button>
                    }
                    @if (order.status !== 'Cancelled') {
                      <button type="button" class="button-secondary"
                              [disabled]="updatingId() !== null"
                              (click)="updateStatus(order.id, 'Cancelled')">
                        Cancel
                      </button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="8">No orders placed yet.</td></tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
  `,
})
export class AdminOrdersPage implements OnInit {
  private readonly ordersService = inject(OrdersService);

  readonly orders = signal<AdminOrderSummary[]>([]);
  readonly loading = signal(true);
  readonly updatingId = signal<number | null>(null);
  readonly notice = signal('');
  readonly error = signal('');

  ngOnInit(): void {
    this.loadOrders();
  }

  loadOrders(): void {
    this.loading.set(true);
    this.error.set('');

    this.ordersService.getAdminOrders()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: orders => this.orders.set(orders),
        error: (response: HttpErrorResponse) => {
          this.error.set(apiErrorMessage(response, 'Could not load orders.'));
        },
      });
  }

  updateStatus(id: number, status: 'Confirmed' | 'Cancelled'): void {
    if (this.updatingId() !== null) return;

    this.updatingId.set(id);
    this.notice.set('');
    this.error.set('');

    this.ordersService.updateOrderStatus(id, status)
      .pipe(finalize(() => this.updatingId.set(null)))
      .subscribe({
        next: () => {
          this.notice.set(`Order #${id} marked as ${status}.`);
          this.loadOrders();
        },
        error: (response: HttpErrorResponse) => {
          this.error.set(apiErrorMessage(response, 'Could not update order status.'));
        },
      });
  }
}
