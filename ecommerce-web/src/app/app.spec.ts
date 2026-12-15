import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideRouter(routes)],
    })
      .compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render main navigation', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();

    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('nav[aria-label="Main navigation"]')?.textContent)
      .toContain('Sign in');
    expect(page.querySelector('a[href="/admin/dashboard"]')).toBeNull();
  });

  it('orders /products/manage before /products/:id in router config', () => {
    const router = TestBed.inject(Router);
    const manageIndex = router.config.findIndex(r => r.path === 'products/manage');
    const detailsIndex = router.config.findIndex(r => r.path === 'products/:id');
    expect(manageIndex).toBeGreaterThanOrEqual(0);
    expect(detailsIndex).toBeGreaterThan(manageIndex);
  });
});
