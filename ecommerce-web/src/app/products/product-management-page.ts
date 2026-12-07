import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

interface Category {
  id: number;
  name: string;
}

interface Product {
  id: number;
  name: string;
  price: number;
  categoryId: number;
}

@Component({
  selector: 'app-product-management-page',
  standalone: true,
  imports: [FormsModule],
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

      <button type="submit"
              [disabled]="productForm.invalid || !name.trim() || loading() || saving()">
        {{ saving() ? 'Saving…' : editingId() === null ? 'Add product' : 'Save changes' }}
      </button>
      @if (editingId() !== null) {
        <button type="button" [disabled]="saving()" (click)="resetForm()">Cancel</button>
      }
    </form>

    <h2>Products</h2>
    <ul>
      @for (product of products(); track product.id) {
        <li>
          {{ product.name }} · {{ product.price }}
          <button type="button" [disabled]="loading() || saving()"
                  (click)="editProduct(product)">Edit</button>
          <button type="button" [disabled]="saving()"
                  (click)="deleteProduct(product)">Delete</button>
        </li>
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
  private readonly http = inject(HttpClient);

  readonly categories = signal<Category[]>([]);
  readonly products = signal<Product[]>([]);
  readonly editingId = signal<number | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly success = signal('');

  name = '';
  price: number | null = null;
  categoryId: number | null = null;

  private loadProducts(): void {
    this.http.get<Product[]>('/api/products').subscribe({
      next: products => this.products.set(products),
      error: () => this.error.set('Could not refresh the product list.'),
    });
  }

  ngOnInit(): void {
    this.loadProducts();
    this.http.get<Category[]>('/api/categories').subscribe({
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
    this.price = product.price;
    this.categoryId = product.categoryId;
    this.error.set('');
    this.success.set('');
  }

  resetForm(): void {
    this.editingId.set(null);
    this.name = '';
    this.price = null;
    this.categoryId = null;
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
    const body = { name, price, categoryId };
    const request = id === null
      ? this.http.post<Product | void>('/api/products', body)
      : this.http.put<void>(`/api/products/${id}`, body);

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
        this.error.set(message || response.error?.message || 'Could not add the product.');
        this.saving.set(false);
      },
    });
  }

  deleteProduct(product: Product): void {
    if (this.saving() || !window.confirm(`Delete "${product.name}"?`)) return;

    this.saving.set(true);
    this.error.set('');
    this.success.set('');

    this.http.delete<void>(`/api/products/${product.id}`).subscribe({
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
