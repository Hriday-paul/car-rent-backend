import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(process.cwd(), '.env'), quiet: true });

const required = (key: string): string => {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
};

const stripe = {
  stripe_api_key: process.env.STRIPE_API_KEY,
  stripe_api_secret: process.env.STRIPE_API_SECRET,
};


export default {
  NODE_ENV: process.env.NODE_ENV,
  port: Number(process.env.PORT) || 5000,
  client_urls: (process.env.CLIENT_URL || 'http://localhost:3000')
    .split(',')
    .map(url => url.trim()),
  SERVER_URL: process.env.SERVER_URL,
  BASE_URL: process.env.BASE_URL,
  database_url: required('DATABASE_URL'),

  bcrypt_salt_rounds: Number(process.env.BCRYPT_SALT_ROUNDS) || 12,
  password_pepper: required('PASSWORD_PEPPER'),

  jwt_auth_secret: required('JWT_AUTH_SECRET'),
  jwt_access_secret: required('JWT_ACCESS_SECRET'),
  jwt_refresh_secret: required('JWT_REFRESH_SECRET'),

  // optional: Google login answers 503 without it
  firebase_project_id: process.env.FIREBASE_PROJECT_ID,

  nodemailer_host_email: process.env.NODEMAILER_HOST_EMAIL,
  nodemailer_host_pass: process.env.NODEMAILER_HOST_PASS,

  success_url: process.env.PAYMENT_SUCCESS_URL,
  cancel_url: process.env.PAYMENT_CANCEL_URL,

  stripe,

  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: Number(process.env.REDIS_PORT) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
  },
};
