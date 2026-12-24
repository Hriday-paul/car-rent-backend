import { randomUUID } from 'crypto';
import { Request } from 'express';
import fs from 'fs';
import httpStatus from 'http-status';
import multer from 'multer';
import path from 'path';
import config from '../config';
import AppError from '../error/AppError';

/** Files saved here are served publicly at `/uploads`; the rest of public/ is served from the site root (see src/index.ts). */
export const UPLOAD_ROOT = path.join(process.cwd(), 'public', 'uploads');

const imageExtensions: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

/** Accepts up to `maxFiles` PNG, JPEG or WebP images of up to 5 MB, saved to public/uploads/<folder> */
export const localImageUpload = (folder: string, maxFiles = 10) =>
  multer({
    storage: multer.diskStorage({
      destination(req, file, cb) {
        const dir = path.join(UPLOAD_ROOT, folder);
        fs.mkdir(dir, { recursive: true }, err => cb(err, dir));
      },
      // a random name: the original name can hold any characters and could collide
      filename(req, file, cb) {
        cb(null, `${randomUUID()}.${imageExtensions[file.mimetype]}`);
      },
    }),
    limits: { fileSize: 5 * 1024 * 1024, files: maxFiles },
    fileFilter(req, file, cb) {
      if (imageExtensions[file.mimetype]) return cb(null, true);
      cb(new AppError(httpStatus.BAD_REQUEST, 'Only PNG, JPEG or WebP images are allowed'));
    },
  });

/** Public origin of this server, without the /api path: SERVER_URL may include it */
const publicOrigin = () => {
  try {
    return new URL(config.SERVER_URL || '').origin;
  } catch {
    return `http://localhost:${config.port}`;
  }
};

export type TStoredFile = { key: string; url: string };

/** `key` is the path under public/uploads, `url` the address it is served at */
export const toStoredFile = (file: Express.Multer.File): TStoredFile => {
  const key = path.relative(UPLOAD_ROOT, file.path).split(path.sep).join('/');
  return { key, url: `${publicOrigin()}/uploads/${key}` };
};

/** Best effort: a leftover file must not fail the request */
export const deleteLocalUpload = async (key: string) => {
  const filePath = path.resolve(UPLOAD_ROOT, key);
  // never delete outside the upload folder
  if (!key || !filePath.startsWith(UPLOAD_ROOT + path.sep)) return;
  await fs.promises.unlink(filePath).catch(err => {
    if (err.code !== 'ENOENT') console.error(`Could not delete upload ${key}:`, err.message);
  });
};

/** Removes the files multer saved for a request that then failed */
export const removeRequestUploads = async (req: Request) => {
  const files = [
    ...(req.file ? [req.file] : []),
    ...(Array.isArray(req.files) ? req.files : Object.values(req.files ?? {}).flat()),
  ];
  await Promise.all(
    files
      .filter(file => file.path?.startsWith(UPLOAD_ROOT))
      .map(file => deleteLocalUpload(toStoredFile(file).key)),
  );
};
