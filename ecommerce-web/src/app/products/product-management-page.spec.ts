import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { expect, it } from 'vitest';
import { ProductManagementPage } from './product-management-page';

it('loads the current category and sends the edited product to the API', async () => {
  await TestBed.configureTestingModule({
    imports: [ProductManagementPage],
    providers: [provideHttpClient(), provideHttpClientTesting()],
  }).compileComponents();

  const fixture = TestBed.createComponent(ProductManagementPage);
  const http = TestBed.inject(HttpTestingController);
  const page: HTMLElement = fixture.nativeElement;

  fixture.detectChanges();

  const product = { id: 7, name: 'USB-C Cable', price: 299.99, categoryId: 1 };

  http.expectOne({ method: 'GET', url: '/api/categories' })
    .flush([{ id: 1, name: 'Electronics' }]);
  http.expectOne({ method: 'GET', url: '/api/products' })
    .flush([product]);
  fixture.detectChanges();

  const editButton = Array.from(page.querySelectorAll('button'))
    .find(button => button.textContent?.trim() === 'Edit');
  expect(editButton).toBeDefined();
  editButton!.click();

  fixture.detectChanges();
  await fixture.whenStable();

  const category = page.querySelector<HTMLSelectElement>('#product-category')!;
  expect(category.selectedOptions[0]?.textContent?.trim()).toBe('Electronics');

  const price = page.querySelector<HTMLInputElement>('#product-price')!;
  price.value = '349.99';
  price.dispatchEvent(new Event('input', { bubbles: true }));
  fixture.detectChanges();

  page.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();

  const update = http.expectOne({ method: 'PUT', url: '/api/products/7' });
  expect(update.request.body).toEqual({
    name: 'USB-C Cable',
    price: 349.99,
    categoryId: 1,
    description: null,
    isActive: true,
  });
  update.flush(null, { status: 204, statusText: 'No Content' });

  http.expectOne({ method: 'GET', url: '/api/products' })
    .flush([{ ...product, price: 349.99 }]);
  fixture.detectChanges();

  expect(page.textContent).toContain('Updated USB-C Cable.');
  expect(page.querySelector('li')?.textContent).toContain('349.99');
  http.verify();
});