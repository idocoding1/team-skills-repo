import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { demoUserInterceptor, errorDetails, errorMessage, toQuery } from './api';
import { API_URL } from './config';
import { RoleService } from './role.service';

describe('demoUserInterceptor', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([demoUserInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
    // RoleService loads the demo users on creation.
    TestBed.inject(RoleService);
    ctrl.expectOne(`${API_URL}/api/users`).flush([
      { id: 1, username: 'alice', display_name: 'Alice Cohen (Employee)', role: 'employee' },
      { id: 3, username: 'bob', display_name: 'Bob Mizrahi (Team Lead)', role: 'team_lead' },
    ]);
  });

  afterEach(() => ctrl.verify());

  it('prefixes /api URLs and sends the selected demo user', () => {
    http.get('/api/skills').subscribe();
    const req = ctrl.expectOne(`${API_URL}/api/skills`);
    expect(req.request.headers.get('X-Demo-User')).toBe('alice');
    req.flush([]);
  });

  it('follows the role switcher', () => {
    TestBed.inject(RoleService).setUsername('bob');
    http.get('/api/approvals/pending').subscribe();
    const req = ctrl.expectOne(`${API_URL}/api/approvals/pending`);
    expect(req.request.headers.get('X-Demo-User')).toBe('bob');
    req.flush([]);
    expect(TestBed.inject(RoleService).isLead()).toBe(true);
  });
});

describe('api helpers', () => {
  it('builds query strings without empty values', () => {
    expect(toQuery({ q: 'react', category: '', client: undefined })).toBe('?q=react');
    expect(toQuery({})).toBe('');
  });

  it('extracts the backend detail and validation errors', () => {
    const err = new HttpErrorResponse({
      status: 422,
      error: { detail: 'Skill does not conform', errors: [{ id: 'name.format', level: 'fail', message: 'bad' }] },
    });
    expect(errorMessage(err)).toBe('Skill does not conform');
    expect(errorDetails(err)).toHaveLength(1);
    expect(errorMessage(new HttpErrorResponse({ status: 0 }))).toContain('Cannot reach the API');
  });
});
