import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly http = inject(HttpClient);

  addItem(productId: number, quantity: number) {
    return this.http.post<void>('/api/cart/items', { productId, quantity });
  }
}
