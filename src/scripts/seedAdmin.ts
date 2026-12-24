import { Role } from '../../generated/prisma/enums';
import prisma from '../shared/prisma';
import { hashPassword } from '../utils/password';

const seedAdmin = async () => {
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env first');
  }

  const email = ADMIN_EMAIL.trim().toLowerCase();

  if (await prisma.user.findUnique({ where: { email } })) {
    console.log(`${email} already exists, nothing to do`);
    return;
  }

  await prisma.user.create({
    data: {
      name: ADMIN_NAME || 'Admin',
      email,
      auth: {
        create: { password: await hashPassword(ADMIN_PASSWORD), role: Role.ADMIN, isVerified: true },
      },
    },
  });
  console.log(`Admin ${email} created`);
};

seedAdmin()
  .catch(err => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
