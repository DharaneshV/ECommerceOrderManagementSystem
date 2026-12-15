import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  BehaviorSubject,
  catchError,
  combineLatest,
  finalize,
  map,
  mergeMap,
  of,
  Subject,
  switchMap,
  takeUntil,
} from 'rxjs';
import { CartService } from '../cart/cart.service';
import { CategoryService, type Category } from '../categories/category.service';
import { ProductService, type ProductSearchQuery } from '../products/product.service';
import { apiErrorMessage } from '../shared/api-error';
import { ProductCard, type CatalogProduct } from './product-card';

type Sort = 'name' | 'price-asc' | 'price-desc';

@Component({
  selector: 'app-catalog-page',
  standalone: true,
  imports: [FormsModule, ProductCard],
  template: `
    <header class="catalog-hero">
      <h1>Product catalog</h1>
      <p>Search products, filter by category and price range, and add items to your cart.</p>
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
        <label for="catalog-min-price">Min price</label>
        <input id="catalog-min-price" name="minPrice" type="number" min="0" step="0.01"
               [(ngModel)]="minPrice" placeholder="0" />
      </div>

      <div>
        <label for="catalog-max-price">Max price</label>
        <input id="catalog-max-price" name="maxPrice" type="number" min="0" step="0.01"
               [(ngModel)]="maxPrice" placeholder="Any" />
      </div>

      <div>
        <label for="catalog-sort">Sort by</label>
        <select id="catalog-sort" name="sort" [(ngModel)]="sort">
          <option value="name">Name</option>
          <option value="price-asc">Price: low to high</option>
          <option value="price-desc">Price: high to low</option>
        </select>
      </div>

      <div class="filter-actions">
        <button type="submit" [disabled]="loading()">Apply filters</button>
        <button type="button" class="button-secondary" [disabled]="loading()" (click)="resetFilters()">
          Reset
        </button>
      </div>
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
                    [disabled]="addingProductId() !== null || item.availableStock === 0"
                    (click)="addToCart(item)">
              {{ addingProductId() === item.id ? 'Adding…' : item.availableStock === 0 ? 'Out of stock' : 'Add to cart' }}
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
export class CatalogPage implements OnInit, OnDestroy {
  private readonly productService = inject(ProductService);
  private readonly categoryService = inject(CategoryService);
  private readonly cart = inject(CartService);
  private readonly pageSize = 10;
  private readonly destroy$ = new Subject<void>();
  private readonly query$ = new BehaviorSubject<ProductSearchQuery>({
    sort: 'name',
    page: 1,
    pageSize: 10,
  });
  private readonly refresh$ = new BehaviorSubject<void>(undefined);
  private readonly addQueue$ = new Subject<CatalogProduct>();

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
  minPrice: number | null = null;
  maxPrice: number | null = null;
  sort: Sort = 'name';

  ngOnInit(): void {
    this.categoryService.getAll()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: categories => this.categories.set(categories),
        error: () => this.categoryError.set('Could not load category filters.'),
      });

    combineLatest([this.query$, this.refresh$])
      .pipe(
        map(([query]) => query),
        switchMap(query => {
          this.loading.set(true);
          this.loadError.set('');
          return this.productService.search(query).pipe(
            finalize(() => this.loading.set(false)),
            map(response => ({ response, error: null as HttpErrorResponse | null })),
            catchError((error: HttpErrorResponse) => of({ response: null, error })),
          );
        }),
        takeUntil(this.destroy$),
      )
      .subscribe(result => {
        if (result.error || !result.response) {
          this.loadError.set(
            result.error
              ? apiErrorMessage(result.error, 'Could not load products. Apply filters to retry.')
              : 'Could not load products. Apply filters to retry.',
          );
          return;
        }

        this.products.set(result.response.items);
        this.totalCount.set(result.response.totalCount);
        this.page.set(result.response.page);
      });

    this.addQueue$
      .pipe(
        mergeMap(product => {
          this.addingProductId.set(product.id);
          this.cartMessage.set('');
          this.cartError.set('');

          return this.cart.addItem(product.id, 1).pipe(
            finalize(() => this.addingProductId.set(null)),
            map(() => ({ product, error: null as HttpErrorResponse | null })),
            catchError((error: HttpErrorResponse) => of({ product, error })),
          );
        }),
        takeUntil(this.destroy$),
      )
      .subscribe(({ product, error }) => {
        if (error) {
          if (error.status === 401) {
            this.cartError.set('Sign in to add products to your cart.');
            return;
          }

          this.cartError.set(
            apiErrorMessage(error, 'Could not add the product. Try again.'),
          );
          return;
        }

        this.cartMessage.set(`Added ${product.name} to your cart.`);
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  applyFilters(): void {
    if (this.loading()) return;

    const min = typeof this.minPrice === 'number' && !Number.isNaN(this.minPrice) ? this.minPrice : null;
    const max = typeof this.maxPrice === 'number' && !Number.isNaN(this.maxPrice) ? this.maxPrice : null;

    if (min !== null && max !== null && min > max) {
      this.loadError.set('Minimum price cannot exceed maximum price.');
      return;
    }

    this.query$.next({
      search: this.search.trim() || undefined,
      categoryId: this.categoryId,
      minPrice: min,
      maxPrice: max,
      sort: this.sort,
      page: 1,
      pageSize: this.pageSize,
    });
  }

  resetFilters(): void {
    this.search = '';
    this.categoryId = null;
    this.minPrice = null;
    this.maxPrice = null;
    this.sort = 'name';
    this.loadError.set('');
    this.query$.next({
      sort: 'name',
      page: 1,
      pageSize: this.pageSize,
    });
  }

  loadProducts(page: number): void {
    if (this.loading()) return;
    this.query$.next({
      ...this.query$.value,
      page,
      pageSize: this.pageSize,
    });
  }

  addToCart(product: CatalogProduct): void {
    if (this.addingProductId() !== null) return;
    this.addQueue$.next(product);
  }
}
