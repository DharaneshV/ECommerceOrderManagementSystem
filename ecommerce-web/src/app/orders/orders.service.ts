import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

export interface OrderSummary {
  id: number;
  createdAtUtc: string;
  status: 'Pending' | 'Confirmed' | 'Cancelled';
  total: number | null;
  deliveryAddress?: string;
  paymentMethod?: string | null;
  paymentStatus?: string | null;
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

export interface AdminOrderSummary {
  id: number;
  userId: string;
  customerEmail: string;
  createdAtUtc: string;
  status: 'Pending' | 'Confirmed' | 'Cancelled';
  deliveryAddress: string;
  paymentMethod: string | null;
  paymentStatus: string | null;
  total: number | null;
  itemCount: number;
}

export interface CheckoutPayload {
  deliveryAddress: string;
  paymentMethod: string;
  simulateDecline?: boolean;
}

@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/orders';

  checkout(payload: CheckoutPayload) {
    return this.http.post<OrderDetails>(`${this.url}/checkout`, {
      deliveryAddress: payload.deliveryAddress,
      paymentMethod: payload.paymentMethod,
      simulateDecline: payload.simulateDecline ?? false,
    });
  }

  getOrders() {
    return this.http.get<OrderSummary[]>(this.url);
  }

  getOrder(id: number) {
    return this.http.get<OrderDetails>(`${this.url}/${id}`);
  }

  cancelOrder(id: number) {
    return this.http.post<OrderDetails>(`${this.url}/${id}/cancel`, {});
  }

  getAdminOrders() {
    return this.http.get<AdminOrderSummary[]>('/api/admin/orders');
  }

  updateOrderStatus(id: number, status: 'Confirmed' | 'Cancelled') {
    return this.http.patch<void>(`${this.url}/${id}/status`, { status });
  }
}
