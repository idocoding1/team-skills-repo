/** Netlify Function: the Express API, reached at /api/* (see public/_redirects). */
import serverless from 'serverless-http';
import { createApp } from '../../server/app';

export const handler = serverless(createApp(), { binary: ['application/zip'] });
