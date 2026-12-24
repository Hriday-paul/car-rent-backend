import { App, getApps, initializeApp } from 'firebase-admin/app';
import { DecodedIdToken, getAuth } from 'firebase-admin/auth';
import httpStatus from 'http-status';
import config from '../config';
import AppError from '../error/AppError';

// ID tokens are checked against Google's public keys: only the project id is needed, no service account
const getFirebaseApp = (): App => {
  if (!config.firebase_project_id) {
    throw new AppError(httpStatus.SERVICE_UNAVAILABLE, 'Google login is not configured');
  }
  return getApps()[0] ?? initializeApp({ projectId: config.firebase_project_id });
};

/** Verifies a Firebase ID token and accepts only tokens from a Google sign-in */
export const verifyGoogleIdToken = async (idToken: string): Promise<DecodedIdToken> => {
  const app = getFirebaseApp();

  let decoded: DecodedIdToken;
  try {
    decoded = await getAuth(app).verifyIdToken(idToken);
  } catch {
    throw new AppError(httpStatus.UNAUTHORIZED, 'Invalid or expired Google login');
  }

  if (decoded.firebase.sign_in_provider !== 'google.com') {
    throw new AppError(httpStatus.BAD_REQUEST, 'Only Google login is supported');
  }

  return decoded;
};
