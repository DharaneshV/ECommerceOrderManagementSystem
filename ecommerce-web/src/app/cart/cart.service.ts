import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

export interface CartItem {
  productId: number;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface Cart {
  items: CartItem[];
  total: number;
}

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly http = inject(HttpClient);

  getCart() {
    return this.http.get<Cart>('/api/cart');
  }

  addItem(productId: number, quantity: number) {
    return this.http.post<void>('/api/cart/items', { productId, quantity });
  }

  updateQuantity(productId: number, quantity: number) {
    return this.http.put<void>(`/api/cart/items/${productId}`, { quantity });
  }

  removeItem(productId: number) {
    return this.http.delete<void>(`/api/cart/items/${productId}`);
  }
}
