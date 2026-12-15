import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../auth/auth.service';

@Component({
  selector: 'app-home-page',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="home-hero" aria-labelledby="home-heading">
      <p class="eyebrow">E-Commerce Order Management System</p>
      <h1 id="home-heading">Welcome to Shopfront</h1>
      <p class="home-lead">
        Browse electronics, computers, audio gear, and accessories with live inventory tracking,
        cart validation, and transactional checkout.
      </p>

      <div class="home-actions">
        @if (auth.isAdmin()) {
          <a class="button-link" routerLink="/admin/dashboard">Open Admin Dashboard</a>
          <a class="button-secondary" routerLink="/products/manage">Manage Products</a>
          <a class="button-secondary" routerLink="/admin/orders">Manage Orders</a>
        } @else {
          <a class="button-link" routerLink="/catalog">Browse Catalog</a>
          @if (auth.accessToken()) {
            <a class="button-secondary" routerLink="/cart">View Cart</a>
            <a class="button-secondary" routerLink="/orders">My Orders</a>
          } @else {
            <a class="button-secondary" routerLink="/login">Sign In</a>
            <a class="button-secondary" routerLink="/register">Create Account</a>
          }
        }
      </div>
    </section>

    <section class="home-features" aria-label="Storefront highlights">
      <article>
        <h2>Live Stock &amp; Search</h2>
        <p>Filter by category and price range with real-time inventory availability.</p>
      </article>
      <article>
        <h2>Transactional Checkout</h2>
        <p>Cart validation, delivery address capture, and atomic stock updates.</p>
      </article>
      <article>
        <h2>Order Lifecycle</h2>
        <p>Track order details, payment status, and cancel eligible orders with stock restoration.</p>
      </article>
    </section>
  `,
})
export class HomePage {
  readonly auth = inject(AuthService);
}
