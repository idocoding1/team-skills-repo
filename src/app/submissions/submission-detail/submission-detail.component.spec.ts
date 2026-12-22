import { HttpBackend, HttpErrorResponse, HttpRequest, HttpResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { catchError, from, map, throwError } from 'rxjs';
import { demoUserInterceptor } from '../../core/api';
import { DEMO_USER_KEY } from '../../core/role.service';
import { FIXTURES } from '../../mocks/fixtures';
import { ApiError, MockDb } from '../../mocks/mock-db';
import { SubmissionDetailComponent } from './submission-detail.component';

describe('SubmissionDetailComponent comments', () => {
  const db = new MockDb(FIXTURES);
  const own = FIXTURES.submissions.find((s) => s.submitter.username === 'alice')!;
  let failNextPost = false;

  /** Answers API calls from the demo data. */
  const backend: HttpBackend = {
    handle: (req: HttpRequest<unknown>) => {
      const url = new URL(req.urlWithParams, 'http://mock');
      const run = async () => {
        if (req.method === 'POST' && failNextPost) {
          failNextPost = false;
          throw new ApiError(502, 'GitHub is down');
        }
        return db.handle({ method: req.method, path: url.pathname, query: url.searchParams, body: req.body, username: req.headers.get('X-Demo-User') });
      };
      return from(run()).pipe(
        map((body) => new HttpResponse({ body, status: 200, url: req.url })),
        catchError((e: ApiError) => throwError(() => new HttpErrorResponse({ status: e.status, error: { detail: e.detail } }))),
      );
    },
  };

  const settle = async (f: ComponentFixture<unknown>) => {
    for (let i = 0; i < 5; i++) {
      f.detectChanges();
      await new Promise((r) => setTimeout(r));
    }
    f.detectChanges();
  };

  beforeEach(() => {
    db.reset();
    failNextPost = false;
    localStorage.clear();
    localStorage.setItem('team-skills-hub.locale', 'en');
    localStorage.setItem(DEMO_USER_KEY, 'alice');
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(withInterceptors([demoUserInterceptor])), { provide: HttpBackend, useValue: backend }],
    });
  });

  it('posts a comment, keeps the draft across tabs and after a failure', async () => {
    const f = TestBed.createComponent(SubmissionDetailComponent);
    f.componentRef.setInput('id', String(own.id));
    await settle(f);
    const el = f.nativeElement as HTMLElement;
    const open = async (tab: string) => {
      el.querySelector<HTMLElement>(`#tab-${tab}`)!.click();
      await settle(f);
    };
    const box = () => el.querySelector<HTMLTextAreaElement>('#new-comment')!;
    const button = () => el.querySelector<HTMLButtonElement>('app-submission-comments button[type="submit"]')!;

    await open('comments');
    expect(el.textContent).toContain('No comments yet.');
    expect(button().disabled).toBe(true);
    box().value = 'Please **review**';
    box().dispatchEvent(new Event('input'));
    await open('files');
    await open('comments');
    expect(box().value).toBe('Please **review**');

    failNextPost = true;
    button().click();
    await settle(f);
    expect(el.textContent).toContain('GitHub is down');
    expect(box().value).toBe('Please **review**');

    button().click();
    await settle(f);
    expect(el.querySelector('app-submission-comments article app-markdown strong')?.textContent).toBe('review');
    expect(el.querySelector('#tab-comments')?.textContent).toContain('Comments (1)');
    expect(el.textContent).not.toContain('GitHub is down');
    expect(box().value).toBe('');

    // Alice started this thread, so she can reply in it, resolve it and reopen it.
    const act = async (name: string) => {
      el.querySelector<HTMLButtonElement>(`article [data-action="${name}"]`)!.click();
      await settle(f);
    };
    await act('reply');
    const reply = el.querySelector<HTMLTextAreaElement>('article textarea')!;
    reply.value = 'Any news?';
    reply.dispatchEvent(new Event('input'));
    await settle(f);
    el.querySelector<HTMLButtonElement>('article button[type="submit"]')!.click();
    await settle(f);
    expect(el.querySelectorAll('article')).toHaveLength(1);
    expect(el.querySelector('[data-reply]')?.textContent).toContain('Any news?');
    expect(el.querySelector('article textarea')).toBeNull();
    expect(el.querySelector('#tab-comments .badge')?.textContent).toBe('1');
    await act('resolve');
    expect(el.querySelector('#tab-comments .badge')).toBeNull();
    expect(el.querySelector('article app-markdown')).toBeNull(); // folded
    await act('resolve');
    expect(el.querySelector('#tab-comments .badge')?.textContent).toBe('1');
  });
});
