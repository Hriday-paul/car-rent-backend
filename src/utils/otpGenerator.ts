import { randomInt } from 'crypto';

/** Cryptographically secure 6-digit code */
export const generateOtp = () => randomInt(100000, 1000000).toString();
