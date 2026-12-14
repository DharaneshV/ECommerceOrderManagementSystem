import { Routes } from '@angular/router';
import { CatalogPage } from './catalog/catalog-page';
import { adminGuard } from './auth/admin.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'catalog', pathMatch: 'full' },
  { path: 'catalog', component: CatalogPage },
  {
  path: 'categories',
  canActivate: [adminGuard],
  loadComponent: () =>
    import('./categories/category-page').then(module => module.CategoryPage),
},
{
  path: 'products/manage',
  canActivate: [adminGuard],
  loadComponent: () => import('./products/product-management-page')
    .then(module => module.ProductManagementPage),
  },
  {
    path: 'login',
    loadComponent: () => import('./auth/login-page').then(module => module.LoginPage),
  },
  {
    path: 'register',
    loadComponent: () =>
      import('./auth/register-page').then(module => module.RegisterPage),
  },
  {
    path: 'cart',
    loadComponent: () => import('./cart/cart-page').then(module => module.CartPage),
  },
  {
    path: 'checkout',
    loadComponent: () =>
      import('./orders/checkout-page').then(module => module.CheckoutPage),
  },
  {
    path: 'orders',
    loadComponent: () =>
      import('./orders/order-history-page').then(module => module.OrderHistoryPage),
  },
  {
    path: 'admin/dashboard',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./admin/admin-dashboard-page').then(module => module.AdminDashboardPage),
  },
]