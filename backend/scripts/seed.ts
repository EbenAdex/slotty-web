/**
 * Bootstraps the first SUPER_ADMIN (the only admin that cannot be created
 * through the API, because granting admin access requires an admin).
 *
 *   npm run seed -- --super-admin-email=owner@slotty.africa --name="Owner Name"
 *
 * The person then signs in with a one-time code to that email and must set
 * up TOTP (POST /auth/mfa/setup + /auth/mfa/enable) before using admin routes.
 * Idempotent: running it again changes nothing.
 */
import mongoose, { Types } from 'mongoose';
import { Role, UserSource, UserStatus } from '../src/common/enums';
import { SUPER_ADMIN_ROLE } from '../src/common/constants/permissions';
import { normalizeEmail } from '../src/common/utils/identity.util';
import { AdminUserSchema } from '../src/modules/admin/schemas/admin.schemas';
import { UserSchema } from '../src/modules/users/schemas/user.schema';

function arg(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((a) => a.startsWith(prefix))?.slice(prefix.length);
}

async function main(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  const rawEmail = arg('super-admin-email');
  if (!uri) throw new Error('MONGODB_URI is required');
  if (!rawEmail) throw new Error('Usage: npm run seed -- --super-admin-email=you@example.com [--name="Full Name"]');
  const email = normalizeEmail(rawEmail);

  await mongoose.connect(uri);
  const User = mongoose.model('User', UserSchema);
  const AdminUser = mongoose.model('AdminUser', AdminUserSchema);

  let user = await User.findOne({ email });
  if (!user) {
    // Email is marked verified because the operator vouches for it; sign-in still requires an OTP to that inbox.
    user = await User.create({ email, fullName: arg('name') ?? 'Slotty Admin', emailVerifiedAt: new Date(), firstSeenSource: UserSource.Registration, roles: [Role.Attendee, Role.Admin] });
  } else if (user.status !== UserStatus.Active) {
    throw new Error(`User ${email} is ${user.status}`);
  } else {
    await User.updateOne({ _id: user._id }, { $addToSet: { roles: Role.Admin } });
  }
  await AdminUser.updateOne(
    { userId: user._id },
    { $setOnInsert: { userId: new Types.ObjectId(String(user._id)), roleKeys: [SUPER_ADMIN_ROLE], isActive: true } },
    { upsert: true },
  );
  console.error(`Super admin ready: ${email}. Sign in with a one-time code, then enable TOTP at POST /api/v1/auth/mfa/setup.`);
  await mongoose.disconnect();
}

main().catch(async (error: unknown) => {
  console.error((error as Error).message);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
