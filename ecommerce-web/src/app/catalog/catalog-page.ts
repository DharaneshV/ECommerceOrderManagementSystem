import { ProductCard, type CatalogProduct } from './product-card';
import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
@Component({
  selector: 'app-catalog-page',
  standalone: true,
  imports: [ProductCard],
  template: `
    <h1>Product catalog</h1>
    @if (loadError()) {
  <p role="alert">{{ loadError() }}</p>
}

    @for (item of products(); track item.id) {
      <app-product-card
        [product]="item"
        (selected)="selectedName.set($event)"
      />
    }

    <p>Selected: {{ selectedName() }}</p>
  `,
})
export class CatalogPage implements OnInit {
private readonly http = inject(HttpClient);

readonly products = signal<CatalogProduct[]>([]);
readonly selectedName = signal('None');
readonly loadError = signal('');

ngOnInit(): void {
  this.http.get<CatalogProduct[]>('/api/products').subscribe({
    next: products => this.products.set(products),
    error: () => this.loadError.set('Could not load products.'),
  });
}
}