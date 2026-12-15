import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import { apiErrorMessage } from '../shared/api-error';
import { CurrencyInrPipe } from '../shared/currency-inr.pipe';
import { StockBadgeDirective } from '../shared/stock-badge.directive';
import {
  AdminInventoryService,
  type AdminDashboard,
  type InventoryRow,
} from './admin-inventory.service';

type StockFilter = 'all' | 'low' | 'out';

@Component({
  selector: 'app-admin-dashboard-page',
  standalone: true,
  imports: [CurrencyInrPipe, DecimalPipe, RouterLink, StockBadgeDirective],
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
          <div><dt>Customers</dt><dd>{{ (data.totalCustomers ?? 0) | number }}</dd></div>
          <div><dt>Products</dt><dd>{{ data.totalProducts | number }}</dd></div>
          <div><dt>Units in stock</dt><dd>{{ data.unitsInStock | number }}</dd></div>
          <div><dt>Low-stock products</dt><dd>{{ data.lowStockProducts | number }}</dd></div>
          <div><dt>Out-of-stock products</dt><dd>{{ (data.outOfStockProducts ?? 0) | number }}</dd></div>
          <div><dt>Total orders</dt><dd>{{ data.totalOrders | number }}</dd></div>
          <div><dt>Confirmed orders</dt><dd>{{ data.confirmedOrders | number }}</dd></div>
          <div><dt>Cancelled orders</dt><dd>{{ data.cancelledOrders | number }}</dd></div>
          <div>
            <dt>Confirmed sales (simulated)</dt>
            <dd>{{ data.confirmedSales | number:'1.2-2' }}</dd>
          </div>
        </dl>

        @if (lowStockAlert()) {
          <p class="stock-alert" role="status">{{ lowStockAlert() }}</p>
        }

        <section aria-labelledby="inventory-heading">
          <h2 id="inventory-heading">Inventory</h2>
          <p>Low stock means {{ data.lowStockThreshold }} units or fewer.</p>

          <div class="stock-filters" role="group" aria-label="Inventory filters">
            <button type="button"
                    [class.button-secondary]="stockFilter() !== 'all'"
                    (click)="stockFilter.set('all')">
              All ({{ inventory().length }})
            </button>
            <button type="button"
                    [class.button-secondary]="stockFilter() !== 'low'"
                    (click)="stockFilter.set('low')">
              Low stock ({{ lowStockCount() }})
            </button>
            <button type="button"
                    [class.button-secondary]="stockFilter() !== 'out'"
                    (click)="stockFilter.set('out')">
              Out of stock ({{ outOfStockCount() }})
            </button>
          </div>

          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col">Current stock</th>
                  <th scope="col">Quick adjust</th>
                  <th scope="col">Set stock</th>
                </tr>
              </thead>
              <tbody>
                @for (row of filteredInventory(); track row.productId + ':' + (row.rowVersion ?? 'new')) {
                  <tr>
                    <th scope="row">{{ row.name }}</th>
                    <td>
                      <span [appStockBadge]="row.quantityOnHand"
                            [reorderLevel]="row.reorderLevel ?? data.lowStockThreshold">
                        {{ row.quantityOnHand | number }}
                      </span>
                      @if (row.quantityOnHand === 0) {
                        <span class="out-of-stock">Out of stock</span>
                      } @else if (row.quantityOnHand <= (row.reorderLevel ?? data.lowStockThreshold)) {
                        <span class="low-stock">Low stock</span>
                      }
                    </td>
                    <td>
                      <div class="quick-adjust">
                        <button type="button" class="button-secondary"
                                [disabled]="busy() || row.quantityOnHand === 0"
                                (click)="adjustStock(row, -1)">-1</button>
                        <button type="button" class="button-secondary"
                                [disabled]="busy()"
                                (click)="adjustStock(row, 1)">+1</button>
                      </div>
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
                  <tr><td colspan="4">No inventory items match this view.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </section>

        @if (data.productSales?.length) {
          <section aria-labelledby="sales-heading">
            <h2 id="sales-heading">Product sales</h2>
            <div class="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Product</th>
                    <th scope="col">Units sold</th>
                    <th scope="col">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  @for (sale of data.productSales; track sale.productId) {
                    <tr>
                      <th scope="row">{{ sale.productName }}</th>
                      <td>{{ sale.unitsSold | number }}</td>
                      <td>{{ sale.totalRevenue | inr }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </section>
        }
      }
    </section>
  `,
  styles: `
    :host { display: block; }
    .dashboard-content { display: grid; gap: 1.5rem; }
    header, form, .stock-filters, .quick-adjust { display: flex; align-items: center; gap: .75rem; flex-wrap: wrap; }
    header { justify-content: space-between; }
    header h1 { margin-bottom: 0; }
    .stock-filters { margin-bottom: 1rem; }
    .metrics {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
      gap: .85rem;
      margin: 0;
    }
    .metrics > div { border: 1px solid #cbd5e1; border-radius: .75rem; padding: 1rem; }
    dd { margin: .35rem 0 0; font-size: 1.35rem; font-weight: 700; }
    .table-scroll { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border-bottom: 1px solid #cbd5e1; padding: .85rem; text-align: left; vertical-align: middle; }
    input { width: 7.5rem; }
    .low-stock, .out-of-stock { display: inline-block; margin-inline-start: .4rem; font-weight: 600; }
  `,
})
export class AdminDashboardPage implements OnInit {
  private readonly api = inject(AdminInventoryService);

  readonly dashboard = signal<AdminDashboard | null>(null);
  readonly inventory = signal<InventoryRow[]>([]);
  readonly stockFilter = signal<StockFilter>('all');
  readonly loading = signal(false);
  readonly savingId = signal<number | null>(null);
  readonly notice = signal('');
  readonly error = signal('');
  readonly signInRequired = signal(false);
  readonly lowStockAlert = signal('');

  readonly lowStockCount = computed(() => {
    const threshold = this.dashboard()?.lowStockThreshold ?? 5;
    return this.inventory().filter(row => row.quantityOnHand <= (row.reorderLevel ?? threshold)).length;
  });

  readonly outOfStockCount = computed(() =>
    this.inventory().filter(row => row.quantityOnHand === 0).length,
  );

  readonly filteredInventory = computed(() => {
    const rows = this.inventory();
    const threshold = this.dashboard()?.lowStockThreshold ?? 5;
    switch (this.stockFilter()) {
      case 'low':
        return rows.filter(row => row.quantityOnHand <= (row.reorderLevel ?? threshold));
      case 'out':
        return rows.filter(row => row.quantityOnHand === 0);
      default:
        return rows;
    }
  });

  constructor() {
    effect(() => {
      const out = this.outOfStockCount();
      const low = this.lowStockCount();
      if (out > 0) {
        this.lowStockAlert.set(`Attention: ${out} out-of-stock and ${low} low-stock products require restocking.`);
      } else if (low > 0) {
        this.lowStockAlert.set(`Notice: ${low} low-stock products are at or below reorder level.`);
      } else {
        this.lowStockAlert.set('');
      }
    });
  }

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

  adjustStock(row: InventoryRow, delta: number): void {
    if (this.busy()) return;

    this.savingId.set(row.productId);
    this.notice.set('');
    this.error.set('');

    this.api.adjustStock(row, delta)
      .pipe(finalize(() => this.savingId.set(null)))
      .subscribe({
        next: updated => {
          this.inventory.update(rows => rows.map(item =>
            item.productId === updated.productId ? updated : item,
          ));
          this.notice.set(`Adjusted stock for ${updated.name} to ${updated.quantityOnHand}.`);
          this.refresh();
        },
        error: (response: HttpErrorResponse) => {
          if (response.status === 409) {
            this.error.set(
              apiErrorMessage(response, 'Stock changed since you opened this page. Review the latest quantity before saving again.'),
            );
            this.refresh();
            return;
          }

          this.showError(response, 'Could not adjust stock.');
        },
      });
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
