import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

export interface InventoryRow {
  productId: number;
  name: string;
  quantityOnHand: number;
  rowVersion: string | null;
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

  setStock(row: InventoryRow, quantityOnHand: number) {
    return this.http.put<InventoryRow>(
      `${this.api}/inventory/${row.productId}`,
      { quantityOnHand, rowVersion: row.rowVersion },
    );
  }
}
