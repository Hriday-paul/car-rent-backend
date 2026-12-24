import express, { Express, Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import config from './config';
import router from './routs';
import globalErrorHandler from './middleware/globalErrorhandler';
import notFound from './middleware/notfound';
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

// every other file in public/ is served from the site root, e.g. /payment-success.html.
// Anything put in public/ becomes public, including public/view (the email templates).
app.use(express.static(path.join(process.cwd(), 'public'), { index: false, dotfiles: 'deny' }));

app.use('/api/v1', router);

app.use(notFound);
app.use(globalErrorHandler);

export default app;
