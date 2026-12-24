import '../config'; // loads .env before the client reads DATABASE_URL
import { PrismaClient } from '../../generated/prisma/client';

const prisma = new PrismaClient({
  log: ['warn', 'error'],
  errorFormat: 'minimal',
});

export default prisma;
