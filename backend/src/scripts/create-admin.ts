import readline from 'readline';
import bcrypt from 'bcryptjs';
import { AccountStatus, UserRole } from '@prisma/client';
import { prisma } from '../utils/prisma';

function ask(rl: readline.Interface, question: string): Promise<string> {
  return new Promise((resolve) => rl.question(question, (ans) => resolve(ans.trim())));
}

async function main() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const email = (process.env.ADMIN_EMAIL || (await ask(rl, 'Admin Email: '))).toLowerCase();
    const fullName = process.env.ADMIN_NAME || (await ask(rl, 'Admin Full Name: '));
    const phone = process.env.ADMIN_PHONE || (await ask(rl, 'Admin Phone: ')) || '9999999999';
    const password = process.env.ADMIN_PASSWORD || (await ask(rl, 'Admin Password (min 8 chars): '));

    if (!email || !fullName || password.length < 8) {
      console.error('Valid email, full name, and password (min 8 characters) are required.');
      process.exit(1);
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      await prisma.user.update({
        where: { id: existing.id },
        data: {
          fullName,
          phone,
          passwordHash,
          role: UserRole.ADMIN,
          status: AccountStatus.ACTIVE,
        },
      });
      console.log(`Promoted existing user ${email} to ADMIN.`);
    } else {
      await prisma.user.create({
        data: {
          fullName,
          email,
          phone,
          passwordHash,
          role: UserRole.ADMIN,
          status: AccountStatus.ACTIVE,
        },
      });
      console.log(`Created ADMIN user ${email}.`);
    }
  } finally {
    rl.close();
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Admin creation failed:', err);
  process.exit(1);
});

