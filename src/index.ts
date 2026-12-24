import express, { Express, Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import config from './config';
import router from './routs';
import globalErrorHandler from './middleware/globalErrorhandler';
import notFound from './middleware/notfound';
import fs from 'fs';
import path from 'path';
import { UPLOAD_ROOT } from './utils/localUpload';
import './workers';

const app: Express = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: config.client_urls, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ limit: '1mb', extended: true }));
app.use(cookieParser());

app.get('/', (req: Request, res: Response) => {
  res.json({ success: true, message: 'Car Rental API is running' });
});

// uploaded images (profile and car pictures): random names that never change, so they can be cached long
app.use('/uploads', express.static(UPLOAD_ROOT, { index: false, dotfiles: 'deny', maxAge: '7d' }));

// The pages Stripe returns to link back to the website: {{clientUrl}} is filled in here from CLIENT_URL
// (the first origin), never from the request, so the links cannot be pointed elsewhere.
const PUBLIC_ROOT = path.join(process.cwd(), 'public');
const clientUrl = config.client_urls[0].replace(/\/+$/, '').replace(/[<>"']/g, '');
for (const page of ['payment-success.html', 'payment-cancel.html']) {
  const html = fs.readFileSync(path.join(PUBLIC_ROOT, page), 'utf8').replaceAll('{{clientUrl}}', clientUrl);
  app.get(`/${page}`, (_req: Request, res: Response) => {
    res.type('html').send(html);
  });
}

// every other file in public/ is served from the site root, e.g. /view/otp_mail.html.
// Anything put in public/ becomes public, including public/view (the email templates).
app.use(express.static(PUBLIC_ROOT, { index: false, dotfiles: 'deny' }));

app.use('/api/v1', router);

app.use(notFound);
app.use(globalErrorHandler);

export default app;
