import { randomUUID } from 'crypto';
import { DeleteObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import httpStatus from 'http-status';
import multer, { memoryStorage } from 'multer';
import AppError from '../error/AppError';
import config from '../config';
import { s3Client } from '../constants/aws';

const imageExtensions: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

export const image_Upload = multer({
  storage: memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 /* 10 MB */ },
  fileFilter(req, file, cb) {
    if (imageExtensions[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new AppError(httpStatus.BAD_REQUEST, 'Only png, jpg and webp images are allowed'));
    }
  },
});

/** Uploads an image into `folder` under a random name */
export const uploadImageToS3 = async (file: Express.Multer.File, folder: string) => {
  const key = `${folder}/${randomUUID()}.${imageExtensions[file.mimetype]}`;

  try {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: config.aws.bucket,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
      }),
    );
  } catch (error) {
    console.error('S3 upload failed:', error);
    throw new AppError(httpStatus.BAD_GATEWAY, 'File upload failed');
  }

  return { key, url: `https://${config.aws.bucket}.s3.${config.aws.region}.amazonaws.com/${key}` };
};

/** Best effort: a leftover file must not fail the request that replaced it */
export const deleteFromS3 = async (key: string) => {
  try {
    await s3Client.send(new DeleteObjectCommand({ Bucket: config.aws.bucket, Key: key }));
  } catch (error) {
    console.error(`S3 delete failed for ${key}:`, error);
  }
};
