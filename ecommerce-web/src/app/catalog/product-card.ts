import { Component, input, output } from '@angular/core';

export interface CatalogProduct {
  id: number;
  name: string;
  price: number;
}

@Component({
  selector: 'app-product-card',
  standalone: true,
  template: `
    <article>
      <h2>{{ product().name }}</h2>
      <p>₹{{ product().price }}</p>
      <button type="button" (click)="selected.emit(product().name)">
        Select
      </button>
    </article>
  `,
})
export class ProductCard {
  readonly product = input.required<CatalogProduct>();
  readonly selected = output<string>();
}