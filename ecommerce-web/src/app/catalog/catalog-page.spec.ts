import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { expect, it } from 'vitest';
import { CatalogPage } from './catalog-page';

it('shows the selected product name after clicking its card button', async () => {
  await TestBed.configureTestingModule({
    imports: [CatalogPage],
    providers: [provideHttpClient(), provideHttpClientTesting()],
  }).compileComponents();

  const fixture = TestBed.createComponent(CatalogPage);
  const http = TestBed.inject(HttpTestingController);

  fixture.detectChanges();

  http.expectOne({ method: 'GET', url: '/api/categories' }).flush([]);

  http.expectOne(req => req.method === 'GET' && req.url === '/api/products/search')
    .flush({
      items: [{ id: 2, name: 'Keyboard', price: 1299, categoryId: 1 }],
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
  http.verify();
});