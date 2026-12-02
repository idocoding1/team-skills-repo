import { bootstrapApplication } from '@angular/platform-browser';
import { AppComponent } from './app/app.component';
import { appConfig } from './app/app.config';
import { USE_BACKEND } from './app/core/config';

// With the server, GitHub tokens live only in its HttpOnly cookie: drop any token left in this
// browser by the browser-only mode.
if (USE_BACKEND) {
  try {
    localStorage.removeItem('team-skills-hub.github');
  } catch {
    /* storage unavailable */
  }
}

bootstrapApplication(AppComponent, appConfig).catch((err) => console.error(err));
