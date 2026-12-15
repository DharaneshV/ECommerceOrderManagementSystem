import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AdminDashboardPage } from './admin-dashboard-page';

describe('AdminDashboardPage', () => {
  let fixture: ComponentFixture<AdminDashboardPage>;
  let http: HttpTestingController;
  let page: HTMLElement;

  const row = {
    productId: 7,
    name: 'USB-C Cable',
    quantityOnHand: 5,
    rowVersion: 'AAAAAAAAAAE=',
  };

  const dashboard = {
    totalProducts: 1,
    lowStockProducts: 1,
    lowStockThreshold: 5,
    unitsInStock: 5,
    totalOrders: 3,
    confirmedOrders: 2,
    cancelledOrders: 1,
    confirmedSales: 600,
    outOfStockProducts: 0,
    totalCustomers: 4,
    productSales: [
      { productId: 7, productName: 'USB-C Cable', unitsSold: 6, totalRevenue: 600 },
    ],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AdminDashboardPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });

    fixture = TestBed.createComponent(AdminDashboardPage);
    http = TestBed.inject(HttpTestingController);
    page = fixture.nativeElement;

    fixture.detectChanges();
    flushDashboardAndInventory(row);
  });

  afterEach(() => http.verify());

  function flushDashboardAndInventory(stock: typeof row): void {
    http.expectOne({ method: 'GET', url: '/api/admin/dashboard' }).flush({
      ...dashboard,
      unitsInStock: stock.quantityOnHand,
      lowStockProducts: stock.quantityOnHand <= dashboard.lowStockThreshold ? 1 : 0,
    });
    http.expectOne({ method: 'GET', url: '/api/admin/inventory' }).flush([stock]);
    fixture.detectChanges();
  }

  function submitStock(quantity: number): void {
    const input = page.querySelector<HTMLInputElement>('#stock-7');
    const form = input?.form;

    if (!input || !form) throw new Error('Could not find the stock form.');

    input.value = String(quantity);
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }

  function metric(label: string): string | undefined {
    return Array.from(page.querySelectorAll('dt'))
      .find(term => term.textContent?.trim() === label)
      ?.nextElementSibling?.textContent?.trim();
  }

  it('shows dashboard totals and flags a product at the low-stock threshold', () => {
    expect(metric('Customers')).toBe('4');
    expect(metric('Units in stock')).toBe('5');
    expect(metric('Confirmed orders')).toBe('2');
    expect(metric('Confirmed sales (simulated)')).toBe('600.00');
    expect(page.querySelector('tbody')?.textContent).toContain('USB-C Cable');
    expect(page.querySelector('.low-stock')?.textContent).toContain('Low stock');
  });

  it('adjusts stock via quick +1 button', () => {
    const plusOne = Array.from(page.querySelectorAll('button'))
      .find(b => b.textContent?.trim() === '+1')!;
    plusOne.click();

    const adjustReq = http.expectOne({
      method: 'PATCH',
      url: '/api/admin/inventory/7/adjust',
    });
    expect(adjustReq.request.body).toEqual({ delta: 1, rowVersion: row.rowVersion });

    const updated = { ...row, quantityOnHand: 6, rowVersion: 'AAAAAAAAAAI=' };
    adjustReq.flush(updated);
    flushDashboardAndInventory(updated);

    expect(metric('Units in stock')).toBe('6');
    expect(page.textContent).toContain('Adjusted stock for USB-C Cable to 6.');
  });

  it('sends the current row version and refreshes the totals after saving', () => {
    submitStock(12);

    const request = http.expectOne({
      method: 'PUT',
      url: '/api/admin/inventory/7',
    });
    expect(request.request.body).toEqual({
      quantityOnHand: 12,
      rowVersion: row.rowVersion,
    });

    const updated = {
      ...row,
      quantityOnHand: 12,
      rowVersion: 'AAAAAAAAAAI=',
    };
    request.flush(updated);
    flushDashboardAndInventory(updated);

    expect(metric('Units in stock')).toBe('12');
    expect(page.querySelector('.low-stock')).toBeNull();
    expect(page.textContent).toContain('Stock updated for USB-C Cable.');
  });

  it('reloads the latest stock on conflict without retrying the write', () => {
    submitStock(20);

    http.expectOne({ method: 'PUT', url: '/api/admin/inventory/7' }).flush(
      { message: 'Inventory changed.' },
      { status: 409, statusText: 'Conflict' },
    );

    flushDashboardAndInventory({
      ...row,
      quantityOnHand: 4,
      rowVersion: 'AAAAAAAAAAM=',
    });

    expect(page.querySelector('[role="alert"]')?.textContent)
      .toContain('Stock changed since you opened this page.');
    expect(page.querySelector<HTMLInputElement>('#stock-7')?.value).toBe('4');
    expect(metric('Units in stock')).toBe('4');
    http.expectNone({ method: 'PUT', url: '/api/admin/inventory/7' });
  });
});
