import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

interface Category {
  id: number;
  name: string;
}

@Component({
  selector: 'app-category-page',
  standalone: true,
  imports: [FormsModule],
  template: `
    <h1>Categories</h1>

    <form (ngSubmit)="createCategory()">
      <label for="category-name">Category name</label>
      <input
        id="category-name"
        name="categoryName"
        [(ngModel)]="name"
        required
        maxlength="100"
      />
      <button type="submit" [disabled]="loading() || saving() || !name.trim()">
        {{ saving() ? 'Adding…' : 'Add category' }}
      </button>
    </form>

    @if (error()) {
      <p role="alert">{{ error() }}</p>
    }

    @if (loading()) {
      <p role="status">Loading categories…</p>
    } @else if (categories().length) {
      <ul>
        @for (category of categories(); track category.id) {
          <li>
  @if (editingId() === category.id) {
    <form (ngSubmit)="renameCategory(category.id)">
      <label [for]="'rename-category-' + category.id">New name</label>
      <input
        [id]="'rename-category-' + category.id"
        name="editedName"
        [(ngModel)]="editedName"
        required
        maxlength="100"
      />
      <button type="submit" [disabled]="saving() || !editedName.trim()">
        Save
      </button>
      <button type="button" [disabled]="saving()" (click)="editingId.set(null)">
        Cancel
      </button>
    </form>
  } @else {
    <span>{{ category.name }}</span>
    <button type="button" [disabled]="saving()" (click)="startRename(category)">
      Rename
    </button>
    <button type="button" [disabled]="saving()" (click)="deleteCategory(category)">
      Delete
    </button>
  }
</li>
        }
      </ul>
    } @else if (!error()) {
      <p>No categories yet.</p>
    }
  `,
})
export class CategoryPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/categories';

  readonly categories = signal<Category[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  name = '';
  readonly editingId = signal<number | null>(null);
editedName = '';

startRename(category: Category): void {
  this.editedName = category.name;
  this.editingId.set(category.id);
  this.error.set('');
}

renameCategory(id: number): void {
  const name = this.editedName.trim();
  if (!name || name.length > 100 || this.saving() || this.loading()) return;

  this.saving.set(true);
  this.error.set('');

  this.http.put<void>(`${this.url}/${id}`, { name }).subscribe({
    next: () => {
      this.editingId.set(null);
      this.loadCategories();
      this.saving.set(false);
    },
    error: (error: HttpErrorResponse) => {
      this.error.set(error.status === 409
        ? 'A category with this name already exists.'
        : 'Could not rename the category.');
      this.saving.set(false);
    },
  });
}

deleteCategory(category: Category): void {
  if (this.saving() || this.loading()) return;
  if (!window.confirm(`Delete "${category.name}"?`)) return;

  this.saving.set(true);
  this.error.set('');

  this.http.delete<void>(`${this.url}/${category.id}`).subscribe({
    next: () => {
      this.loadCategories();
      this.saving.set(false);
    },
    error: (error: HttpErrorResponse) => {
      this.error.set(error.status === 409
        ? 'Move or remove this category’s products before deleting it.'
        : 'Could not delete the category.');
      this.saving.set(false);
    },
  });
}

  ngOnInit(): void {
    this.loadCategories();
  }

  createCategory(): void {
    const name = this.name.trim();
    if (!name || this.loading() || this.saving()) return;

    this.saving.set(true);
    this.error.set('');

    this.http.post<Category>(this.url, { name }).subscribe({
      next: () => {
        this.name = '';
        this.loadCategories();
        this.saving.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(error.status === 409
          ? 'A category with this name already exists.'
          : 'Could not add the category. Try again.');
        this.saving.set(false);
      },
    });
    
  }

  private loadCategories(): void {
    this.loading.set(true);

    this.http.get<Category[]>(this.url).subscribe({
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
}