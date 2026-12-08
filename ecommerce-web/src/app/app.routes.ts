import { Routes } from '@angular/router';
import { CatalogPage } from './catalog/catalog-page';

export const routes: Routes = [
  { path: 'catalog', component: CatalogPage },
  {
  path: 'categories',
  loadComponent: () =>
    import('./categories/category-page').then(module => module.CategoryPage),
},
{
  path: 'products/manage',
  loadComponent: () => import('./products/product-management-page')
    .then(module => module.ProductManagementPage),
  },
  {
    path: 'login',
    loadComponent: () => import('./auth/login-page').then(module => module.LoginPage),
  },
]