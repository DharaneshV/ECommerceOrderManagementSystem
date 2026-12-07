import { TestBed } from '@angular/core/testing';
import { expect, it } from 'vitest';
import { CatalogPage } from './catalog-page';

it('shows the selected product name after clicking its card button', async () => {
  await TestBed.configureTestingModule({
    imports: [CatalogPage],
  }).compileComponents();

  const fixture = TestBed.createComponent(CatalogPage);
  fixture.detectChanges();

  const page: HTMLElement = fixture.nativeElement;
  expect(page.textContent).toContain('Selected: None');

  const keyboardCard = Array.from(page.querySelectorAll('article'))
    .find(card => card.querySelector('h2')?.textContent?.trim() === 'Keyboard');

  const selectButton = keyboardCard?.querySelector('button');
  if (!selectButton) {
    throw new Error('Could not find the Keyboard card’s Select button');
  }

  selectButton.click();
  fixture.detectChanges();

  expect(page.textContent).toContain('Selected: Keyboard');
});