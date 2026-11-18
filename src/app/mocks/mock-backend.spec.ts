import { HttpBackend, HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { demoUserInterceptor } from '../core/api';
import { SkillSummary } from '../core/models';
import { MockApiBackend } from './mock-backend';
import { mockDb } from './mock-db';

describe('MockApiBackend', () => {
  beforeEach(() => {
    localStorage.clear();
    mockDb.reset();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([demoUserInterceptor])), { provide: HttpBackend, useClass: MockApiBackend }],
    });
  });

  it('serves API calls in the browser and holds no demo data', async () => {
    const http = TestBed.inject(HttpClient);
    const health = await firstValueFrom(http.get<{ status: string }>('/api/health'));
    expect(health.status).toBe('ok');
    const skills = await firstValueFrom(http.get<SkillSummary[]>('/api/skills'));
    expect(skills).toEqual([]);
    const users = await firstValueFrom(http.get<unknown[]>('/api/users'));
    expect(users).toEqual([]);
  });
});
