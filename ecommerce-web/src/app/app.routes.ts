import { Routes } from '@angular/router';
import { adminGuard } from './auth/admin.guard';
import { signedInGuard } from './auth/signed-in.guard';
import { CatalogPage } from './catalog/catalog-page';
import { HomePage } from './home/home-page';

export const routes: Routes = [
  { path: '', redirectTo: 'home', pathMatch: 'full' },
  { path: 'home', component: HomePage },
  {
    path: 'login',
    loadComponent: () =>
      import('./auth/login-page').then(module => module.LoginPage),
  },
  {
    path: 'register',
    loadComponent: () =>
      import('./auth/register-page').then(module => module.RegisterPage),
  },
  { path: 'catalog', component: CatalogPage },
  {
    path: 'products/manage',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./products/product-management-page')
        .then(module => module.ProductManagementPage),
  },
  {
    path: 'products/:id',
    loadComponent: () =>
      import('./catalog/product-details-page').then(module => module.ProductDetailsPage),
  },
  {
    path: 'cart',
    canActivate: [signedInGuard],
    loadComponent: () =>
      import('./cart/cart-page').then(module => module.CartPage),
  },
  {
    path: 'checkout',
    canActivate: [signedInGuard],
    loadComponent: () =>
      import('./orders/checkout-page').then(module => module.CheckoutPage),
  },
  {
    path: 'orders',
    canActivate: [signedInGuard],
    loadComponent: () =>
      import('./orders/order-history-page').then(module => module.OrderHistoryPage),
  },
  {
    path: 'categories',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./categories/category-page').then(module => module.CategoryPage),
  },
  {
    path: 'admin/dashboard',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./admin/admin-dashboard-page').then(module => module.AdminDashboardPage),
  },
  {
    path: 'admin/orders',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./admin/admin-orders-page').then(module => module.AdminOrdersPage),
  },
  { path: '**', redirectTo: 'login' },
];
