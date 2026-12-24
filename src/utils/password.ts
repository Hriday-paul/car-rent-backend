import bcrypt from 'bcrypt';
import config from '../config';

export const hashPassword = (password: string) =>
  bcrypt.hash(password + config.password_pepper, config.bcrypt_salt_rounds);

/** `hash` is null for accounts that only use Google login: no password matches those */
export const comparePassword = async (password: string, hash: string | null) =>
  hash !== null && bcrypt.compare(password + config.password_pepper, hash);
