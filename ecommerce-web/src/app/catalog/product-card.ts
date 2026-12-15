import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CurrencyInrPipe } from '../shared/currency-inr.pipe';
import { StockBadgeDirective } from '../shared/stock-badge.directive';

export interface CatalogProduct {
  id: number;
  name: string;
  price: number;
  categoryId?: number;
  description?: string | null;
  categoryName?: string | null;
  availableStock?: number;
}

@Component({
  selector: 'app-product-card',
  standalone: true,
  imports: [CurrencyInrPipe, RouterLink, StockBadgeDirective],
  template: `
    <article>
      <h2>
        <a [routerLink]="['/products', product().id]">{{ product().name }}</a>
      </h2>
      @if (product().categoryName) {
        <p class="product-category">{{ product().categoryName }}</p>
      }
      <p class="product-price">{{ product().price | inr }}</p>
      @if (product().availableStock !== undefined) {
        <p class="stock-pill" [appStockBadge]="product().availableStock ?? 0">
          @if ((product().availableStock ?? 0) === 0) {
            Out of stock
          } @else if ((product().availableStock ?? 0) <= 5) {
            Low stock ({{ product().availableStock }} left)
          } @else {
            In stock ({{ product().availableStock }})
          }
        </p>
      }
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
