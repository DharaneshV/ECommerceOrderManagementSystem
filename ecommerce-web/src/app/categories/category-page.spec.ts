import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CategoryPage } from './category-page';

describe('CategoryPage', () => {
  let fixture: ComponentFixture<CategoryPage>;
  let http: HttpTestingController;
  let page: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CategoryPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    fixture = TestBed.createComponent(CategoryPage);
    http = TestBed.inject(HttpTestingController);
    page = fixture.nativeElement;

    fixture.detectChanges();
    http.expectOne({ method: 'GET', url: '/api/categories' }).flush([
      { id: 1, name: 'Electronics', description: 'Smart devices', isActive: true },
    ]);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('creates a new category and reloads the list', () => {
    const component = fixture.componentInstance;
    component.name = 'Audio';
    component.description = 'Speakers and headphones';
    component.createCategory();

    const create = http.expectOne({ method: 'POST', url: '/api/categories' });
    expect(create.request.body).toEqual({
      name: 'Audio',
      description: 'Speakers and headphones',
      isActive: true,
    });
    create.flush({ id: 2, name: 'Audio', description: 'Speakers and headphones', isActive: true });

    http.expectOne({ method: 'GET', url: '/api/categories' }).flush([
      { id: 1, name: 'Electronics', description: 'Smart devices', isActive: true },
      { id: 2, name: 'Audio', description: 'Speakers and headphones', isActive: true },
    ]);
    fixture.detectChanges();

    expect(page.textContent).toContain('Audio');
  });

  it('shows a conflict error when adding a duplicate category', () => {
    const component = fixture.componentInstance;
    component.name = 'Electronics';
    component.createCategory();

    http.expectOne({ method: 'POST', url: '/api/categories' }).flush(
      { message: 'Duplicate' },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();

    expect(page.querySelector('[role="alert"]')?.textContent)
      .toContain('A category with this name already exists.');
  });

  it('renames and deletes a category', () => {
    const component = fixture.componentInstance;
    component.startRename({ id: 1, name: 'Electronics', description: 'Smart devices', isActive: true });
    component.editedName = 'Consumer Electronics';
    component.renameCategory(1);

    const update = http.expectOne({ method: 'PUT', url: '/api/categories/1' });
    expect(update.request.body).toEqual({
      name: 'Consumer Electronics',
      description: 'Smart devices',
      isActive: true,
    });
    update.flush(null, { status: 204, statusText: 'No Content' });

    http.expectOne({ method: 'GET', url: '/api/categories' }).flush([
      { id: 1, name: 'Consumer Electronics', description: 'Smart devices', isActive: true },
    ]);

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    component.deleteCategory({ id: 1, name: 'Consumer Electronics', isActive: true });

    http.expectOne({ method: 'DELETE', url: '/api/categories/1' })
      .flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne({ method: 'GET', url: '/api/categories' }).flush([]);
    fixture.detectChanges();

    expect(page.textContent).toContain('No categories yet.');
  });
});
