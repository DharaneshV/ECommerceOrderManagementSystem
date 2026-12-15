import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { BehaviorSubject, filter, map, Subject, switchMap, tap } from 'rxjs';

export interface CartItem {
  productId: number;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  availableStock?: number;
}

export interface Cart {
  items: CartItem[];
  total: number;
}

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly http = inject(HttpClient);
  private readonly cartSubject = new BehaviorSubject<Cart | null>(null);
  private readonly refreshTrigger$ = new Subject<void>();

  readonly cart$ = this.cartSubject.asObservable();
  readonly itemCount$ = this.cart$.pipe(
    map(cart => cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0),
  );
  readonly total$ = this.cart$.pipe(
    filter((cart): cart is Cart => cart !== null),
    map(cart => cart.total),
  );

  constructor() {
    this.refreshTrigger$
      .pipe(switchMap(() => this.http.get<Cart>('/api/cart')))
      .subscribe({
        next: cart => this.cartSubject.next(cart),
        error: () => this.cartSubject.next(null),
      });
  }

  getCart() {
    return this.http.get<Cart>('/api/cart').pipe(
      tap(cart => this.cartSubject.next(cart)),
    );
  }

  refreshCart(): void {
    this.refreshTrigger$.next();
  }

  clearLocalCart(): void {
    this.cartSubject.next(null);
  }

  addItem(productId: number, quantity: number) {
    return this.http.post<void>('/api/cart/items', { productId, quantity }).pipe(
      tap(() => this.refreshCart()),
    );
  }

  updateQuantity(productId: number, quantity: number) {
    return this.http.put<void>(`/api/cart/items/${productId}`, { quantity });
  }

  removeItem(productId: number) {
    return this.http.delete<void>(`/api/cart/items/${productId}`);
  }
}
