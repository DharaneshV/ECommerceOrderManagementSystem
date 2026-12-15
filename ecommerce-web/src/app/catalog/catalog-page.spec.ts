import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { CatalogPage } from './catalog-page';

describe('CatalogPage', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('shows the selected product name after clicking its card button', async () => {
    await TestBed.configureTestingModule({
      imports: [CatalogPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const fixture = TestBed.createComponent(CatalogPage);
    const http = TestBed.inject(HttpTestingController);

    fixture.detectChanges();

    http.expectOne({ method: 'GET', url: '/api/categories' }).flush([]);

    http.expectOne(req => req.method === 'GET' && req.url === '/api/products/search')
      .flush({
        items: [{ id: 2, name: 'Keyboard', price: 1299, categoryId: 1, availableStock: 8 }],
        totalCount: 1,
        page: 1,
        pageSize: 10,
      });

    fixture.detectChanges();

    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Selected: None');

    const keyboardCard = Array.from(page.querySelectorAll('article')).find(
      card => card.querySelector('h2')?.textContent?.trim() === 'Keyboard',
    );

    const selectButton = keyboardCard?.querySelector('button');
    if (!selectButton) {
      throw new Error('Could not find the Keyboard card’s Select button');
    }

    selectButton.click();
    fixture.detectChanges();

    expect(page.textContent).toContain('Selected: Keyboard');
  });

  it('applies search, category, price range, sort, pagination, and adds to cart', async () => {
    await TestBed.configureTestingModule({
      imports: [CatalogPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const fixture = TestBed.createComponent(CatalogPage);
    const http = TestBed.inject(HttpTestingController);
    const component = fixture.componentInstance;
    const page: HTMLElement = fixture.nativeElement;

    fixture.detectChanges();
    http.expectOne({ method: 'GET', url: '/api/categories' }).flush([
      { id: 3, name: 'Accessories', isActive: true },
    ]);
    http.expectOne(req => req.method === 'GET' && req.url === '/api/products/search')
      .flush({ items: [], totalCount: 0, page: 1, pageSize: 10 });

    component.search = 'Mouse';
    component.categoryId = 3;
    component.minPrice = 20;
    component.maxPrice = 100;
    component.sort = 'price-asc';
    component.applyFilters();

    const filteredReq = http.expectOne(req =>
      req.method === 'GET' &&
      req.url === '/api/products/search' &&
      req.params.get('search') === 'Mouse' &&
      req.params.get('categoryId') === '3' &&
      req.params.get('minPrice') === '20' &&
      req.params.get('maxPrice') === '100' &&
      req.params.get('sort') === 'price-asc',
    );

    const mouse = { id: 5, name: 'Wireless Mouse', price: 29.99, categoryId: 3, availableStock: 4 };
    filteredReq.flush({ items: [mouse], totalCount: 15, page: 1, pageSize: 10 });
    fixture.detectChanges();

    expect(page.textContent).toContain('15 products');
    expect(page.textContent).toContain('Page 1 of 2');

    const addButton = Array.from(page.querySelectorAll('button'))
      .find(b => b.textContent?.trim() === 'Add to cart');
    addButton!.click();

    const addReq = http.expectOne({ method: 'POST', url: '/api/cart/items' });
    expect(addReq.request.body).toEqual({ productId: 5, quantity: 1 });
    addReq.flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne({ method: 'GET', url: '/api/cart' }).flush({ items: [], total: 0 });
    fixture.detectChanges();

    expect(page.textContent).toContain('Added Wireless Mouse to your cart.');
  });
});
