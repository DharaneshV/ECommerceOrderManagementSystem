import { AsyncPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { CartService } from '../cart/cart.service';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [AsyncPipe, RouterLink, RouterLinkActive],
  template: `
    <header class="topbar">
      <div class="topbar-inner">
        <a class="brand" [routerLink]="auth.isAdmin() ? '/admin/dashboard' : '/home'">
          <span class="brand-mark" aria-hidden="true">S</span>
          Shopfront
        </a>

        <nav class="nav-links" aria-label="Main navigation">
          @if (auth.isAdmin()) {
            <a routerLink="/admin/dashboard" routerLinkActive="active"
               ariaCurrentWhenActive="page">Dashboard</a>
            <a routerLink="/products/manage" routerLinkActive="active"
               ariaCurrentWhenActive="page">Products</a>
            <a routerLink="/categories" routerLinkActive="active"
               ariaCurrentWhenActive="page">Categories</a>
            <a routerLink="/admin/orders" routerLinkActive="active"
               ariaCurrentWhenActive="page">Orders</a>
          } @else {
            <a routerLink="/home" routerLinkActive="active"
               ariaCurrentWhenActive="page">Home</a>
            <a routerLink="/catalog" routerLinkActive="active"
               ariaCurrentWhenActive="page">Catalog</a>
            @if (auth.accessToken()) {
              <a routerLink="/cart" routerLinkActive="active"
                 ariaCurrentWhenActive="page">
                Cart ({{ (cart.itemCount$ | async) ?? 0 }})
              </a>
              <a routerLink="/orders" routerLinkActive="active"
                 ariaCurrentWhenActive="page">My orders</a>
            }
          }

          @if (auth.accessToken()) {
            <button type="button" class="button-secondary"
                    (click)="logout()" routerLink="/login">
              Sign out
            </button>
          } @else {
            <a routerLink="/login" routerLinkActive="active"
               ariaCurrentWhenActive="page">Sign in</a>
            <a routerLink="/register" class="button-link"
               routerLinkActive="active" ariaCurrentWhenActive="page">
              Create account
            </a>
          }
        </nav>
      </div>
    </header>
  `,
})
export class NavbarComponent {
  readonly auth = inject(AuthService);
  readonly cart = inject(CartService);

  logout(): void {
    this.cart.clearLocalCart();
    this.auth.logout();
  }
}
