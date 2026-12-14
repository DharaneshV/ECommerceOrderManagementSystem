import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { CartService } from '../cart/cart.service';
import { apiErrorMessage } from '../shared/api-error';
import { ProductCard, type CatalogProduct } from './product-card';

interface Category {
  id: number;
  name: string;
}

interface ProductSearchResponse {
  items: CatalogProduct[];
  totalCount: number;
  page: number;
  pageSize: number;
}

type Sort = 'name' | 'price-asc' | 'price-desc';

@Component({
  selector: 'app-catalog-page',
  standalone: true,
  imports: [FormsModule, ProductCard],
  template: `
    <header class="catalog-hero">
      <h1>Product catalog</h1>
      <p>Search products, browse by category, and add items to your cart.</p>
    </header>

    <form class="catalog-filters" (ngSubmit)="applyFilters()">
      <div>
        <label for="catalog-search">Search products</label>
        <input id="catalog-search" name="search" type="search"
               [(ngModel)]="search" maxlength="100"
               placeholder="Enter a product name" />
      </div>

      <div>
        <label for="catalog-category">Category</label>
        <select id="catalog-category" name="categoryId" [(ngModel)]="categoryId">
          <option [ngValue]="null">All categories</option>
          @for (category of categories(); track category.id) {
            <option [ngValue]="category.id">{{ category.name }}</option>
          }
        </select>
      </div>

      <div>
        <label for="catalog-sort">Sort by</label>
        <select id="catalog-sort" name="sort" [(ngModel)]="sort">
          <option value="name">Name</option>
          <option value="price-asc">Price: low to high</option>
          <option value="price-desc">Price: high to low</option>
        </select>
      </div>

      <button type="submit" [disabled]="loading()">Apply filters</button>
    </form>

    @if (categoryError()) {
      <p role="alert">{{ categoryError() }}</p>
    }

    @if (cartMessage()) {
      <p role="status">{{ cartMessage() }}</p>
    }
    @if (cartError()) {
      <p role="alert">{{ cartError() }}</p>
    }

    @if (loading()) {
      <p role="status">Loading products…</p>
    } @else if (loadError()) {
      <p role="alert">{{ loadError() }}</p>
    } @else {
      <div class="catalog-results">
        <p>{{ totalCount() }} products</p>
        <p aria-live="polite">Selected: {{ selectedName() }}</p>
      </div>

      <div class="product-grid">
        @for (item of products(); track item.id) {
          <div class="product-tile">
            <app-product-card
              [product]="item"
              (selected)="selectedName.set($event)"
            />
            <button type="button"
                    [disabled]="addingProductId() !== null"
                    (click)="addToCart(item)">
              {{ addingProductId() === item.id ? 'Adding…' : 'Add to cart' }}
            </button>
          </div>
        } @empty {
          <p class="empty-state">No products match your filters.</p>
        }
      </div>

      @if (totalPages() > 1) {
        <nav class="pagination" aria-label="Catalog pages">
          <button type="button" class="button-secondary"
                  [disabled]="page() <= 1"
                  (click)="loadProducts(page() - 1)">Previous</button>
          <span>Page {{ page() }} of {{ totalPages() }}</span>
          <button type="button" class="button-secondary"
                  [disabled]="page() >= totalPages()"
                  (click)="loadProducts(page() + 1)">Next</button>
        </nav>
      }
    }
  `,
})
export class CatalogPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly cart = inject(CartService);
  private readonly pageSize = 10;
  private filters = new HttpParams().set('sort', 'name');

  readonly products = signal<CatalogProduct[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly selectedName = signal('None');
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly categoryError = signal('');
  readonly addingProductId = signal<number | null>(null);
  readonly cartMessage = signal('');
  readonly cartError = signal('');
  readonly page = signal(1);
  readonly totalCount = signal(0);
  readonly totalPages = computed(() =>
    Math.ceil(this.totalCount() / this.pageSize),
  );

  search = '';
  categoryId: number | null = null;
  sort: Sort = 'name';

  ngOnInit(): void {
    this.http.get<Category[]>('/api/categories').subscribe({
      next: categories => this.categories.set(categories),
      error: () => this.categoryError.set('Could not load category filters.'),
    });

    this.loadProducts(1);
  }

  applyFilters(): void {
    if (this.loading()) return;

    let filters = new HttpParams().set('sort', this.sort);
    const term = this.search.trim();

    if (term) filters = filters.set('search', term);
    if (this.categoryId !== null) {
      filters = filters.set('categoryId', this.categoryId);
    }

    this.filters = filters;
    this.loadProducts(1);
  }

  loadProducts(page: number): void {
    if (this.loading()) return;

    const params = this.filters.set('page', page).set('pageSize', this.pageSize);
    this.loading.set(true);
    this.loadError.set('');

    this.http.get<ProductSearchResponse>('/api/products/search', { params })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: response => {
          this.products.set(response.items);
          this.totalCount.set(response.totalCount);
          this.page.set(response.page);
        },
        error: response => this.loadError.set(
          apiErrorMessage(response, 'Could not load products. Apply filters to retry.'),
        ),
      });
  }

  addToCart(product: CatalogProduct): void {
    if (this.addingProductId() !== null) return;

    this.addingProductId.set(product.id);
    this.cartMessage.set('');
    this.cartError.set('');

    this.cart.addItem(product.id, 1)
      .pipe(finalize(() => this.addingProductId.set(null)))
      .subscribe({
        next: () => this.cartMessage.set(`Added ${product.name} to your cart.`),
        error: (response: HttpErrorResponse) => {
          if (response.status === 401) {
            this.cartError.set('Sign in to add products to your cart.');
            return;
          }

          this.cartError.set(
            apiErrorMessage(response, 'Could not add the product. Try again.'),
          );
        },
      });
  }
}
