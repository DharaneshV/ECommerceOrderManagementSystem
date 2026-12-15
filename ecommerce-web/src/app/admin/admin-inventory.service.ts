import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

export interface InventoryRow {
  productId: number;
  name: string;
  quantityOnHand: number;
  rowVersion: string | null;
  reorderLevel?: number;
  lastUpdatedUtc?: string | null;
}

export interface ProductSaleSummary {
  productId: number;
  productName: string;
  unitsSold: number;
  totalRevenue: number;
}

export interface AdminDashboard {
  totalProducts: number;
  lowStockProducts: number;
  lowStockThreshold: number;
  unitsInStock: number;
  totalOrders: number;
  confirmedOrders: number;
  cancelledOrders: number;
  confirmedSales: number;
  outOfStockProducts?: number;
  totalCustomers?: number;
  productSales?: ProductSaleSummary[];
}

@Injectable({ providedIn: 'root' })
export class AdminInventoryService {
  private readonly http = inject(HttpClient);
  private readonly api = '/api/admin';

  getDashboard() {
    return this.http.get<AdminDashboard>(`${this.api}/dashboard`);
  }

  getInventory() {
    return this.http.get<InventoryRow[]>(`${this.api}/inventory`);
  }

  getLowStock() {
    return this.http.get<InventoryRow[]>(`${this.api}/inventory/low-stock`);
  }

  getOutOfStock() {
    return this.http.get<InventoryRow[]>(`${this.api}/inventory/out-of-stock`);
  }

  setStock(row: InventoryRow, quantityOnHand: number, reorderLevel?: number) {
    return this.http.put<InventoryRow>(
      `${this.api}/inventory/${row.productId}`,
      reorderLevel === undefined
        ? { quantityOnHand, rowVersion: row.rowVersion }
        : { quantityOnHand, rowVersion: row.rowVersion, reorderLevel },
    );
  }

  adjustStock(row: InventoryRow, delta: number) {
    return this.http.patch<InventoryRow>(
      `${this.api}/inventory/${row.productId}/adjust`,
      { delta, rowVersion: row.rowVersion },
    );
  }
}
