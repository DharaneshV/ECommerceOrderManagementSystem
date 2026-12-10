import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

export interface OrderSummary {
  id: number;
  createdAtUtc: string;
  status: 'Pending' | 'Confirmed' | 'Cancelled';
  total: number | null;
}

export interface OrderLine {
  productId: number;
  productName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderDetails extends OrderSummary {
  items: OrderLine[];
}

@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/orders';

  checkout(simulateDecline = false) {
    return this.http.post<OrderDetails>(`${this.url}/checkout`, {
      simulateDecline,
    });
  }

  getOrders() {
    return this.http.get<OrderSummary[]>(this.url);
  }

  getOrder(id: number) {
    return this.http.get<OrderDetails>(`${this.url}/${id}`);
  }
}
