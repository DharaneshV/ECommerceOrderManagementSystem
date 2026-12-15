import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

export interface Category {
  id: number;
  name: string;
  description?: string | null;
  isActive: boolean;
}

export interface SaveCategoryRequest {
  name: string;
  description?: string | null;
  isActive?: boolean;
}

@Injectable({ providedIn: 'root' })
export class CategoryService {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/categories';

  getAll() {
    return this.http.get<Category[]>(this.url);
  }

  getById(id: number) {
    return this.http.get<Category>(`${this.url}/${id}`);
  }

  create(request: SaveCategoryRequest) {
    return this.http.post<Category>(this.url, request);
  }

  update(id: number, request: SaveCategoryRequest) {
    return this.http.put<void>(`${this.url}/${id}`, request);
  }

  delete(id: number) {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}
