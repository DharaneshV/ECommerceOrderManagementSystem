import { Directive, HostBinding, input } from '@angular/core';

@Directive({
  selector: '[appStockBadge]',
  standalone: true,
})
export class StockBadgeDirective {
  readonly quantity = input.required<number>({ alias: 'appStockBadge' });
  readonly reorderLevel = input<number>(5);

  @HostBinding('class.stock-out')
  get isOutOfStock(): boolean {
    return this.quantity() <= 0;
  }

  @HostBinding('class.stock-low')
  get isLowStock(): boolean {
    const qty = this.quantity();
    return qty > 0 && qty <= this.reorderLevel();
  }

  @HostBinding('class.stock-ok')
  get isHealthy(): boolean {
    return this.quantity() > this.reorderLevel();
  }
}
