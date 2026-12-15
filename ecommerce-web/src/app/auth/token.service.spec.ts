import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TokenService } from './token.service';

describe('TokenService', () => {
  let service: TokenService;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(TokenService);
  });

  afterEach(() => sessionStorage.clear());

  it('stores, retrieves, and clears JWT sessions', () => {
    expect(service.getToken()).toBeNull();

    service.setSession({ accessToken: 'token-abc', isAdmin: true, fullName: 'Admin' });
    expect(service.getToken()).toBe('token-abc');
    expect(service.getSession()?.isAdmin).toBe(true);

    service.clear();
    expect(service.getToken()).toBeNull();
    expect(service.getSession()).toBeNull();
  });
});
