import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize, map, of, switchMap } from 'rxjs';
import { CartService } from '../cart/cart.service';
import { ProductService, type Product } from '../products/product.service';
import { apiErrorMessage } from '../shared/api-error';
import { CurrencyInrPipe } from '../shared/currency-inr.pipe';
import { StockBadgeDirective } from '../shared/stock-badge.directive';

@Component({
  selector: 'app-product-details-page',
  standalone: true,
  imports: [CurrencyInrPipe, RouterLink, StockBadgeDirective],
  template: `
    <a routerLink="/catalog">Back to catalog</a>

    @if (loading()) {
      <p role="status">Loading product…</p>
    } @else if (error()) {
      <p role="alert">{{ error() }}</p>
    } @else if (product(); as item) {
      <article class="product-details" aria-labelledby="product-title">
        @if (item.categoryName) {
          <p class="product-category">{{ item.categoryName }}</p>
        }
        <h1 id="product-title">{{ item.name }}</h1>
        <p class="product-price">{{ item.price | inr }}</p>

        @if (item.description) {
          <p>{{ item.description }}</p>
        }

        <p class="stock-pill" [appStockBadge]="item.availableStock ?? 0">
          @if ((item.availableStock ?? 0) === 0) {
            Out of stock
          } @else {
            Available stock: {{ item.availableStock }}
          }
        </p>

        <div class="detail-actions">
          <label for="detail-qty">Quantity</label>
          <input #qty id="detail-qty" type="number" min="1"
                 [max]="item.availableStock ?? 1" value="1"
                 [disabled]="adding() || (item.availableStock ?? 0) === 0" />
          <button type="button"
                  [disabled]="adding() || (item.availableStock ?? 0) === 0"
                  (click)="addToCart(item, qty.valueAsNumber)">
            {{ adding() ? 'Adding…' : 'Add to cart' }}
          </button>
        </div>

        @if (cartMessage()) {
          <p role="status">{{ cartMessage() }}</p>
        }
        @if (cartError()) {
          <p role="alert">{{ cartError() }}</p>
        }
      </article>
    }
  `,
})
export class ProductDetailsPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly products = inject(ProductService);
  private readonly cart = inject(CartService);

  readonly product = signal<Product | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly adding = signal(false);
  readonly cartMessage = signal('');
  readonly cartError = signal('');

  ngOnInit(): void {
    this.route.paramMap
      .pipe(
        map(params => Number(params.get('id'))),
        switchMap(id => {
          if (!Number.isInteger(id) || id < 1) {
            this.loading.set(false);
            this.error.set('Product not found.');
            return of(null);
          }

          this.loading.set(true);
          this.error.set('');
          return this.products.getById(id).pipe(
            finalize(() => this.loading.set(false)),
          );
        }),
      )
      .subscribe({
        next: product => {
          if (product) this.product.set(product);
        },
        error: (response: HttpErrorResponse) => {
          this.error.set(response.status === 404
            ? 'Product not found.'
            : apiErrorMessage(response, 'Could not load product details.'));
        },
      });
  }

  addToCart(product: Product, quantity: number): void {
    if (!Number.isInteger(quantity) || quantity < 1) {
      this.cartError.set('Enter a valid quantity of at least 1.');
      return;
    }

    this.adding.set(true);
    this.cartMessage.set('');
    this.cartError.set('');

    this.cart.addItem(product.id, quantity)
      .pipe(finalize(() => this.adding.set(false)))
      .subscribe({
        next: () => this.cartMessage.set(`Added ${quantity} × ${product.name} to your cart.`),
        error: (response: HttpErrorResponse) => {
          this.cartError.set(apiErrorMessage(response, 'Could not add product to cart.'));
        },
      });
  }
}
