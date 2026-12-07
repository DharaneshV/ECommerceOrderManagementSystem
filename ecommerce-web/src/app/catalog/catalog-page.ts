import { Component, signal } from '@angular/core';
import { ProductCard, type CatalogProduct } from './product-card';

@Component({
  selector: 'app-catalog-page',
  standalone: true,
  imports: [ProductCard],
  template: `
    <h1>Product catalog</h1>

    @for (item of products; track item.id) {
      <app-product-card
        [product]="item"
        (selected)="selectedName.set($event)"
      />
    }

    <p>Selected: {{ selectedName() }}</p>
  `,
})
export class CatalogPage {
  readonly products: CatalogProduct[] = [
    { id: 1, name: 'Mouse', price: 599 },
    { id: 2, name: 'Keyboard', price: 1299 },
  ];

  readonly selectedName = signal('None');
}