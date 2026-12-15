import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { map, type Observable } from 'rxjs';
import { CategoryService, type Category } from '../categories/category.service';
import { CurrencyInrPipe } from '../shared/currency-inr.pipe';
import { ProductService, type Product } from './product.service';

@Component({
  selector: 'app-product-management-page',
  standalone: true,
  imports: [CurrencyInrPipe, FormsModule],
  template: `
    <h1>{{ editingId() === null ? 'Add product' : 'Edit product' }}</h1>
    @if (loading()) {
      <p role="status">Loading categories…</p>
    } @else if (!categories().length && !error()) {
      <p>Create a category before adding a product.</p>
    }

    <form #productForm="ngForm" (ngSubmit)="saveProduct()">
      <label for="product-name">Product name</label>
      <input id="product-name" name="name" [(ngModel)]="name"
             required maxlength="100" />

      <label for="product-description">Description</label>
      <input id="product-description" name="description" [(ngModel)]="description"
             maxlength="1000" />

      <label for="product-price">Price</label>
      <input id="product-price" name="price" type="number"
             [(ngModel)]="price" required min="0" step="0.01" />

      <label for="product-category">Category</label>
      <select id="product-category" name="categoryId"
              [(ngModel)]="categoryId" required>
        <option [ngValue]="null" disabled>Select a category</option>
        @for (category of categories(); track category.id) {
          <option [ngValue]="category.id">{{ category.name }}</option>
        }
      </select>

      <label class="checkbox-row" for="product-active">
        <input id="product-active" name="isActive" type="checkbox" [(ngModel)]="isActive" />
        <span>Active in catalog</span>
      </label>

      <div class="form-actions">
        <button type="submit"
                [disabled]="productForm.invalid || !name.trim() || loading() || saving()">
          {{ saving() ? 'Saving…' : editingId() === null ? 'Add product' : 'Save changes' }}
        </button>
        @if (editingId() !== null) {
          <button type="button" class="button-secondary" [disabled]="saving()" (click)="resetForm()">Cancel</button>
        }
      </div>
    </form>

    <h2>Products ({{ products().length }})</h2>
    <ul>
      @for (product of products(); track product.id) {
        <li class="admin-list-row">
          <span>
            <strong>{{ product.name }}</strong> · {{ product.price | inr }}
            @if (product.categoryName) {
              <span> · {{ product.categoryName }}</span>
            }
          </span>
          <span class="admin-list-actions">
            <button type="button" [disabled]="loading() || saving()"
                    (click)="editProduct(product)">Edit</button>
            <button type="button" [disabled]="saving()"
                    (click)="deleteProduct(product)">Delete</button>
          </span>
        </li>
      } @empty {
        <li class="empty-state">No products found.</li>
      }
    </ul>

    @if (error()) {
      <p role="alert">{{ error() }}</p>
    }
    @if (success()) {
      <p role="status">{{ success() }}</p>
    }
  `,
})
export class ProductManagementPage implements OnInit {
  private readonly productService = inject(ProductService);
  private readonly categoryService = inject(CategoryService);

  readonly categories = signal<Category[]>([]);
  readonly products = signal<Product[]>([]);
  readonly editingId = signal<number | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly success = signal('');

  name = '';
  description = '';
  price: number | null = null;
  categoryId: number | null = null;
  isActive = true;

  private loadProducts(): void {
    this.productService.getAll().subscribe({
      next: products => this.products.set(products),
      error: () => this.error.set('Could not refresh the product list.'),
    });
  }

  ngOnInit(): void {
    this.loadProducts();
    this.categoryService.getAll().subscribe({
      next: categories => {
        this.categories.set(categories);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load categories. Refresh the page to try again.');
        this.loading.set(false);
      },
    });
  }

  editProduct(product: Product): void {
    this.editingId.set(product.id);
    this.name = product.name;
    this.description = product.description ?? '';
    this.price = product.price;
    this.categoryId = product.categoryId;
    this.isActive = product.isActive ?? true;
    this.error.set('');
    this.success.set('');
  }

  resetForm(): void {
    this.editingId.set(null);
    this.name = '';
    this.description = '';
    this.price = null;
    this.categoryId = null;
    this.isActive = true;
  }

  saveProduct(): void {
    const name = this.name.trim();
    const { price, categoryId } = this;

    if (!name || price === null || categoryId === null ||
        this.loading() || this.saving()) {
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.success.set('');

    const id = this.editingId();
    const body = {
      name,
      price,
      categoryId,
      description: this.description.trim() || null,
      isActive: this.isActive,
    };
    const request: Observable<void> = id === null
      ? this.productService.create(body).pipe(map(() => void 0))
      : this.productService.update(id, body);

    request.subscribe({
      next: () => {
        this.success.set(id === null ? `Added ${name}.` : `Updated ${name}.`);
        this.resetForm();
        this.saving.set(false);
        this.loadProducts();
      },
      error: (response: HttpErrorResponse) => {
        const errors = response.error?.errors as Record<string, string[]> | undefined;
        const message = Object.values(errors ?? {}).flat().join(' ');
        this.error.set(message || response.error?.message || 'Could not save the product.');
        this.saving.set(false);
      },
    });
  }

  deleteProduct(product: Product): void {
    if (this.saving() || !window.confirm(`Delete "${product.name}"?`)) return;

    this.saving.set(true);
    this.error.set('');
    this.success.set('');

    this.productService.delete(product.id).subscribe({
      next: () => {
        if (this.editingId() === product.id) this.resetForm();

        this.success.set(`Deleted ${product.name}.`);
        this.saving.set(false);
        this.loadProducts();
      },
      error: () => {
        this.error.set('Could not delete the product.');
        this.saving.set(false);
      },
    });
  }
}
