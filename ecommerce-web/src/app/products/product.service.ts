import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

export interface Product {
  id: number;
  name: string;
  price: number;
  categoryId: number;
  description?: string | null;
  isActive?: boolean;
  categoryName?: string | null;
  availableStock?: number;
}

export interface ProductSearchQuery {
  search?: string;
  categoryId?: number | null;
  minPrice?: number | null;
  maxPrice?: number | null;
  sort?: 'name' | 'price-asc' | 'price-desc';
  page?: number;
  pageSize?: number;
}

export interface ProductSearchResponse {
  items: Product[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface SaveProductRequest {
  name: string;
  price: number;
  categoryId: number;
  description?: string | null;
  isActive?: boolean;
}

@Injectable({ providedIn: 'root' })
export class ProductService {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/products';

  getAll() {
    return this.http.get<Product[]>(this.url);
  }

  getById(id: number) {
    return this.http.get<Product>(`${this.url}/${id}`);
  }

  search(query: ProductSearchQuery) {
    let params = new HttpParams()
      .set('sort', query.sort ?? 'name')
      .set('page', query.page ?? 1)
      .set('pageSize', query.pageSize ?? 10);

    const term = query.search?.trim();
    if (term) params = params.set('search', term);
    if (typeof query.categoryId === 'number' && !Number.isNaN(query.categoryId)) {
      params = params.set('categoryId', query.categoryId);
    }
    if (typeof query.minPrice === 'number' && !Number.isNaN(query.minPrice)) {
      params = params.set('minPrice', query.minPrice);
    }
    if (typeof query.maxPrice === 'number' && !Number.isNaN(query.maxPrice)) {
      params = params.set('maxPrice', query.maxPrice);
    }

    return this.http.get<ProductSearchResponse>(`${this.url}/search`, { params });
  }

  create(request: SaveProductRequest) {
    return this.http.post<Product>(this.url, request);
  }

  update(id: number, request: SaveProductRequest) {
    return this.http.put<void>(`${this.url}/${id}`, request);
  }

  delete(id: number) {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}
