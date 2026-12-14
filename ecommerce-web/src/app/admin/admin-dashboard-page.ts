import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import { apiErrorMessage } from '../shared/api-error';
import {
  AdminInventoryService,
  type AdminDashboard,
  type InventoryRow,
} from './admin-inventory.service';

@Component({
  selector: 'app-admin-dashboard-page',
  standalone: true,
  imports: [DecimalPipe, RouterLink],
  template: `
    <section class="dashboard-content">
      <header>
        <h1>Admin dashboard</h1>
        <button type="button" [disabled]="busy()" (click)="load()">
          Refresh
        </button>
      </header>

      @if (loading()) {
        <p role="status">Loading dashboard…</p>
      }
      @if (notice()) {
        <p role="status">{{ notice() }}</p>
      }
      @if (error()) {
        <p role="alert">{{ error() }}</p>
      }
      @if (signInRequired()) {
        <a routerLink="/login">Sign in</a>
      }

      @if (dashboard(); as data) {
        <dl class="metrics">
          <div><dt>Products</dt><dd>{{ data.totalProducts | number }}</dd></div>
          <div><dt>Units in stock</dt><dd>{{ data.unitsInStock | number }}</dd></div>
          <div><dt>Low-stock products</dt><dd>{{ data.lowStockProducts | number }}</dd></div>
          <div><dt>Total orders</dt><dd>{{ data.totalOrders | number }}</dd></div>
          <div><dt>Confirmed orders</dt><dd>{{ data.confirmedOrders | number }}</dd></div>
          <div><dt>Cancelled orders</dt><dd>{{ data.cancelledOrders | number }}</dd></div>
          <div>
            <dt>Confirmed sales (simulated)</dt>
            <dd>{{ data.confirmedSales | number:'1.2-2' }}</dd>
          </div>
        </dl>

        <section aria-labelledby="inventory-heading">
          <h2 id="inventory-heading">Inventory</h2>
          <p>Low stock means {{ data.lowStockThreshold }} units or fewer.</p>

          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col">Current stock</th>
                  <th scope="col">Adjustment</th>
                </tr>
              </thead>
              <tbody>
                @for (row of inventory(); track row.productId + ':' + (row.rowVersion ?? 'new')) {
                  <tr>
                    <th scope="row">{{ row.name }}</th>
                    <td>
                      {{ row.quantityOnHand | number }}
                      @if (row.quantityOnHand <= data.lowStockThreshold) {
                        <span class="low-stock">Low stock</span>
                      }
                    </td>
                    <td>
                      <form (submit)="saveStock($event, row, quantity)">
                        <label [for]="'stock-' + row.productId">
                          New quantity for {{ row.name }}
                        </label>
                        <input
                          #quantity
                          [id]="'stock-' + row.productId"
                          type="number"
                          min="0"
                          max="2147483647"
                          step="1"
                          required
                          [value]="row.quantityOnHand"
                          [disabled]="busy()"
                        />
                        <button type="submit" [disabled]="busy()">
                          {{ savingId() === row.productId ? 'Saving…' : 'Save stock' }}
                        </button>
                      </form>
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="3">No products in the catalog.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }
    </section>
  `,
  styles: `
    :host { display: block; }
    .dashboard-content { max-width: 72rem; margin: 0 auto; padding: 1.5rem; }
    header, form { display: flex; align-items: center; gap: .75rem; flex-wrap: wrap; }
    header { justify-content: space-between; }
    .metrics {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
      gap: .75rem;
    }
    .metrics > div { border: 1px solid #cbd5e1; border-radius: .75rem; padding: 1rem; }
    dd { margin: .35rem 0 0; font-size: 1.35rem; font-weight: 700; }
    .table-scroll { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border-bottom: 1px solid #cbd5e1; padding: .75rem; text-align: left; }
    input { width: 8rem; }
    .low-stock { display: inline-block; margin-inline-start: .4rem; font-weight: 600; }
  `,
})
export class AdminDashboardPage implements OnInit {
  private readonly api = inject(AdminInventoryService);

  readonly dashboard = signal<AdminDashboard | null>(null);
  readonly inventory = signal<InventoryRow[]>([]);
  readonly loading = signal(false);
  readonly savingId = signal<number | null>(null);
  readonly notice = signal('');
  readonly error = signal('');
  readonly signInRequired = signal(false);

  ngOnInit(): void {
    this.load();
  }

  busy(): boolean {
    return this.loading() || this.savingId() !== null;
  }

  load(): void {
    if (this.busy()) return;

    this.notice.set('');
    this.error.set('');
    this.refresh();
  }

  saveStock(event: Event, row: InventoryRow, input: HTMLInputElement): void {
    event.preventDefault();
    if (this.busy()) return;

    const quantity = input.valueAsNumber;
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 2147483647) {
      this.error.set('Enter a whole number from 0 to 2147483647.');
      return;
    }

    this.savingId.set(row.productId);
    this.notice.set('');
    this.error.set('');

    this.api.setStock(row, quantity)
      .pipe(finalize(() => this.savingId.set(null)))
      .subscribe({
        next: updated => {
          this.inventory.update(rows => rows.map(item =>
            item.productId === updated.productId ? updated : item,
          ));
          this.notice.set(`Stock updated for ${updated.name}.`);
          this.refresh();
        },
        error: (response: HttpErrorResponse) => {
          if (response.status === 409) {
            this.error.set(
              'Stock changed since you opened this page. Review the latest quantity before saving again.',
            );
            this.refresh();
            return;
          }

          this.showError(response, 'Could not save stock.');
        },
      });
  }

  private refresh(): void {
    this.loading.set(true);
    this.signInRequired.set(false);

    forkJoin({
      dashboard: this.api.getDashboard(),
      inventory: this.api.getInventory(),
    }).pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: ({ dashboard, inventory }) => {
          this.dashboard.set(dashboard);
          this.inventory.set(inventory);
        },
        error: (response: HttpErrorResponse) => {
          this.showError(response, 'Could not refresh the dashboard and inventory.');
        },
      });
  }

  private showError(response: HttpErrorResponse, fallback: string): void {
    if (response.status === 401 || response.status === 403) {
      this.dashboard.set(null);
      this.inventory.set([]);
      this.signInRequired.set(response.status === 401);
      this.error.set(response.status === 401
        ? 'Sign in again to open the dashboard.'
        : 'Admin access is required.');
      return;
    }

    this.error.set(apiErrorMessage(response, fallback));
  }
}
