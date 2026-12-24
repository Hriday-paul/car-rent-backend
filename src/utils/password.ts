import bcrypt from 'bcrypt';
import config from '../config';

export const hashPassword = (password: string) =>
  bcrypt.hash(password + config.password_pepper, config.bcrypt_salt_rounds);

export const comparePassword = (password: string, hash: string) =>
  bcrypt.compare(password + config.password_pepper, hash);
