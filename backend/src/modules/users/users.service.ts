import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, FilterQuery, Model, mongo, Types } from 'mongoose';
import { Role, UserSource, UserStatus } from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import { normalizeEmail, normalizePhone } from '../../common/utils/identity.util';
import { startOfDayInLagos, addDays } from '../../common/utils/misc.util';
import { SocialsDto, socialsUpdate } from '../../common/socials';
import { User, UserDocument } from './schemas/user.schema';

export interface CheckoutIdentityInput {
  name: string;
  email: string;
  phone?: string | null;
}

export interface UserCounterStats {
  totalUsers: number;
  newToday: number;
  newThisWeek: number;
  newThisMonth: number;
  attendeesOnly: number;
  hostsOnly: number;
  attendeesAndHosts: number;
  bySource: Record<string, number>;
}

/** Records that count as registered users: everything except deleted accounts. */
export const COUNTED_USER_FILTER: FilterQuery<User> = { status: { $ne: UserStatus.Deleted } };

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(@InjectModel(User.name) private readonly userModel: Model<User>) {}

  findById(id: string | Types.ObjectId): Promise<UserDocument | null> {
    return this.userModel.findById(id).exec();
  }

  async getActiveById(id: string): Promise<UserDocument> {
    const user = await this.userModel.findById(id).exec();
    if (!user || user.status === UserStatus.Deleted) throw AppException.notFound('User');
    return user;
  }

  findByEmail(email: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ email: normalizeEmail(email) }).exec();
  }

  findByPhone(phone: string): Promise<UserDocument | null> {
    const normalized = normalizePhone(phone);
    return normalized ? this.userModel.findOne({ phone: normalized }).exec() : Promise.resolve(null);
  }

  /** Looks up by email or phone identifier (already normalised). */
  findByIdentifier(identifier: { email?: string | null; phone?: string | null }): Promise<UserDocument | null> {
    if (identifier.email) return this.userModel.findOne({ email: identifier.email }).exec();
    if (identifier.phone) return this.userModel.findOne({ phone: identifier.phone }).exec();
    return Promise.resolve(null);
  }

  /**
   * Creates a user, or returns the existing one if a concurrent request
   * created it first (the unique index is the arbiter, not a prior read).
   * This is what guarantees a person is counted exactly once.
   */
  async findOrCreate(
    identity: { email?: string | null; phone?: string | null; fullName?: string },
    source: UserSource,
    extra: Partial<Pick<User, 'emailVerifiedAt' | 'phoneVerifiedAt' | 'googleSubject' | 'passwordHash' | 'roles'>> = {},
    session?: ClientSession,
  ): Promise<{ user: UserDocument; created: boolean }> {
    if (!identity.email && !identity.phone) throw new Error('findOrCreate requires an email or phone');
    const filter = identity.email ? { email: identity.email } : { phone: identity.phone };
    const existing = await this.userModel.findOne(filter).session(session ?? null).exec();
    if (existing) return { user: existing, created: false };
    try {
      const [user] = await this.userModel.create(
        [
          {
            fullName: identity.fullName,
            email: identity.email ?? null,
            phone: identity.phone ?? null,
            firstSeenSource: source,
            roles: extra.roles ?? [Role.Attendee],
            emailVerifiedAt: extra.emailVerifiedAt ?? null,
            phoneVerifiedAt: extra.phoneVerifiedAt ?? null,
            googleSubject: extra.googleSubject ?? null,
            passwordHash: extra.passwordHash ?? null,
          },
        ],
        { session },
      );
      return { user, created: true };
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        const raced = await this.userModel.findOne(filter).session(session ?? null).exec();
        if (raced) return { user: raced, created: false };
        // The duplicate was on the other identifier (e.g. phone belongs to someone else).
        throw AppException.conflict(ErrorCode.IdentityConflict, 'This phone number is already linked to another account');
      }
      throw error;
    }
  }

  /**
   * Guest checkout identity matching (spec 9.3). Email is the primary key:
   *  - Email matches an account: the order is linked to it. The phone is only
   *    attached if that account has none and nobody else owns it.
   *  - New email: a user is created. If the phone already belongs to a
   *    different account, the phone is kept on the order only; we never link
   *    a purchase to someone else's account based on a typed phone number.
   */
  async resolveForCheckout(input: CheckoutIdentityInput): Promise<{ user: UserDocument; phone: string | null }> {
    const email = normalizeEmail(input.email);
    const phone = input.phone ? normalizePhone(input.phone) : null;
    if (input.phone && !phone) {
      throw AppException.badRequest(ErrorCode.ValidationFailed, 'Phone number is not valid');
    }
    const phoneOwner = phone ? await this.userModel.findOne({ phone }, { _id: 1 }).lean().exec() : null;
    const { user } = await this.findOrCreate(
      { email, phone: phone && !phoneOwner ? phone : null, fullName: input.name.trim() },
      UserSource.TicketPurchase,
    );
    if (user.status === UserStatus.Suspended) {
      throw new AppException(ErrorCode.AccountSuspended, 'This account is suspended. Contact support.', HttpStatus.FORBIDDEN);
    }
    if (!user.phone && phone && !phoneOwner) {
      await this.userModel.updateOne({ _id: user._id, phone: null }, { $set: { phone } }).catch((error: unknown) => {
        // Lost a race for the phone; the order still keeps the phone.
        this.logger.debug(`Phone not attached to user ${user.id}: ${(error as Error).message}`);
      });
    }
    if (!user.fullName) await this.userModel.updateOne({ _id: user._id }, { $set: { fullName: input.name.trim() } });
    return { user, phone };
  }

  async addRole(userId: string | Types.ObjectId, role: Role, session?: ClientSession): Promise<void> {
    await this.userModel.updateOne({ _id: userId }, { $addToSet: { roles: role } }, { session });
  }

  async removeRole(userId: string | Types.ObjectId, role: Role): Promise<void> {
    await this.userModel.updateOne({ _id: userId }, { $pull: { roles: role } });
  }

  async updateProfile(userId: string, patch: { fullName?: string; socials?: SocialsDto }): Promise<UserDocument> {
    const socials = socialsUpdate(patch.socials);
    const $set: Record<string, unknown> = { ...socials.$set };
    if (patch.fullName !== undefined) $set.fullName = patch.fullName;
    const update = { ...(Object.keys($set).length ? { $set } : {}), ...(Object.keys(socials.$unset).length ? { $unset: socials.$unset } : {}) };
    const user = await this.userModel.findByIdAndUpdate(userId, update, { new: true }).exec();
    if (!user) throw AppException.notFound('User');
    return user;
  }

  /**
   * The registered-user counter, computed live from the users collection
   * (spec 9.4): nothing to drift out of sync.
   */
  async counterStats(now = new Date()): Promise<UserCounterStats> {
    const today = startOfDayInLagos(now);
    const week = addDays(today, -6);
    const month = addDays(today, -29);
    const [result] = await this.userModel
      .aggregate<{
        total: { n: number }[];
        today: { n: number }[];
        week: { n: number }[];
        month: { n: number }[];
        roles: { _id: { host: boolean; attendee: boolean }; n: number }[];
        sources: { _id: string; n: number }[];
      }>([
        { $match: COUNTED_USER_FILTER },
        {
          $facet: {
            total: [{ $count: 'n' }],
            today: [{ $match: { createdAt: { $gte: today } } }, { $count: 'n' }],
            week: [{ $match: { createdAt: { $gte: week } } }, { $count: 'n' }],
            month: [{ $match: { createdAt: { $gte: month } } }, { $count: 'n' }],
            roles: [
              { $group: { _id: { host: { $in: [Role.Host, '$roles'] }, attendee: { $in: [Role.Attendee, '$roles'] } }, n: { $sum: 1 } } },
            ],
            sources: [{ $group: { _id: '$firstSeenSource', n: { $sum: 1 } } }],
          },
        },
      ])
      .exec();
    const count = (arr: { n: number }[]): number => arr[0]?.n ?? 0;
    const roleCount = (host: boolean, attendee: boolean): number =>
      result.roles.find((r) => r._id.host === host && r._id.attendee === attendee)?.n ?? 0;
    return {
      totalUsers: count(result.total),
      newToday: count(result.today),
      newThisWeek: count(result.week),
      newThisMonth: count(result.month),
      attendeesOnly: roleCount(false, true),
      hostsOnly: roleCount(true, false),
      attendeesAndHosts: roleCount(true, true),
      bySource: Object.fromEntries(result.sources.map((s) => [s._id, s.n])),
    };
  }

  /** Daily new-user counts for the growth chart (Africa/Lagos days). */
  async growthSeries(days: number, now = new Date()): Promise<{ date: string; newUsers: number }[]> {
    const from = addDays(startOfDayInLagos(now), -(days - 1));
    const rows = await this.userModel
      .aggregate<{ _id: string; n: number }>([
        { $match: { ...COUNTED_USER_FILTER, createdAt: { $gte: from } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Africa/Lagos' } }, n: { $sum: 1 } } },
      ])
      .exec();
    const map = new Map(rows.map((r) => [r._id, r.n]));
    const series: { date: string; newUsers: number }[] = [];
    for (let i = 0; i < days; i++) {
      const day = addDays(from, i);
      const key = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(day);
      series.push({ date: key, newUsers: map.get(key) ?? 0 });
    }
    return series;
  }
}
