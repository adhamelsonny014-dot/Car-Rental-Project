import { CurrentUserData, JwtPayload, Paginated, Role } from '@app/common';
import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException,
  OnModuleInit, UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { compare, hash, hashSync } from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { sign, SignOptions } from 'jsonwebtoken';
import { Model } from 'mongoose';
import { ChangePasswordDto, ListUsersQuery, LoginDto, SignupDto } from './dto';
import { RefreshToken, User, UserDocument } from './schemas';

const BCRYPT_ROUNDS = 10;
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Compared against when the email is unknown, so "no such user" and "wrong password" take the same time.
const DUMMY_HASH = hashSync('not-a-real-password', BCRYPT_ROUNDS);

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly log = new Logger(AuthService.name);

  constructor(
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(RefreshToken.name) private readonly tokens: Model<RefreshToken>,
  ) {}

  /** Creates the first admin from ADMIN_EMAIL / ADMIN_PASSWORD if no user has that email yet. */
  async onModuleInit() {
    const email = process.env.ADMIN_EMAIL?.toLowerCase();
    const password = process.env.ADMIN_PASSWORD;
    if (!email || !password) return;
    if (await this.users.exists({ email })) return;
    await this.users.create({ email, passwordHash: await hash(password, BCRYPT_ROUNDS), name: 'Admin', role: Role.ADMIN });
    this.log.log(`Seeded admin ${email}`);
  }

  /** Public signup always creates a customer; staff/admin are granted by an admin. */
  async signup(dto: SignupDto) {
    try {
      const user = await this.users.create({ email: dto.email, passwordHash: await hash(dto.password, BCRYPT_ROUNDS), name: dto.name });
      return this.issue(user);
    } catch (e: any) {
      if (e?.code === 11000) throw new ConflictException({ code: 'EMAIL_EXISTS', message: 'Email is already registered' });
      throw e;
    }
  }

  async login(dto: LoginDto) {
    const user = await this.users.findOne({ email: dto.email.toLowerCase() });
    const ok = await compare(dto.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' });
    this.assertActive(user);
    return this.issue(user);
  }

  /** Rotates the refresh token. Reusing an old one means it was stolen: every session of that user is revoked. */
  async refresh(refreshToken: string) {
    const record = await this.tokens.findOne({ tokenHash: sha256(refreshToken) });
    const invalid = new UnauthorizedException({ code: 'INVALID_REFRESH_TOKEN', message: 'Invalid or expired refresh token' });
    if (!record || record.expiresAt <= new Date()) throw invalid;
    if (record.revokedAt) {
      // A token that was already rotated is being used again: it was stolen, so end every session of this user.
      if (record.rotated) await this.revokeAll(record.userId);
      throw invalid;
    }
    // Only one concurrent refresh may win the rotation.
    const claimed = await this.tokens.updateOne({ _id: record._id, revokedAt: null }, { revokedAt: new Date(), rotated: true });
    if (!claimed.modifiedCount) throw invalid;
    const user = await this.users.findById(record.userId);
    if (!user) throw invalid;
    this.assertActive(user);
    return this.issue(user, false);
  }

  async logout(refreshToken: string) {
    await this.tokens.updateOne({ tokenHash: sha256(refreshToken), revokedAt: null }, { revokedAt: new Date() });
    return null;
  }

  async me(userId: string) {
    return this.findUser(userId);
  }

  /** New password + new tokens; every other session is logged out. */
  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.findUser(userId);
    if (!(await compare(dto.currentPassword, user.passwordHash))) {
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Current password is incorrect' });
    }
    if (dto.currentPassword === dto.newPassword) throw new BadRequestException('New password must be different');
    user.passwordHash = await hash(dto.newPassword, BCRYPT_ROUNDS);
    await user.save();
    await this.revokeAll(userId);
    return this.issue(user, false);
  }

  // ---------- admin ----------

  async listUsers(q: ListUsersQuery) {
    const search = q.search?.trim();
    const filter: Record<string, unknown> = {
      ...(q.role && { role: q.role }),
      ...(q.status && { status: q.status }),
      ...(search && { $or: [{ name: new RegExp(escapeRegex(search), 'i') }, { email: new RegExp(escapeRegex(search), 'i') }] }),
    };
    const [items, total] = await Promise.all([
      this.users.find(filter).sort({ createdAt: -1 }).skip(q.skip).limit(q.limit),
      this.users.countDocuments(filter),
    ]);
    return Paginated.of(items, total, q);
  }

  async setRole(admin: CurrentUserData, id: string, role: Role) {
    if (admin.userId === String(id) && role !== Role.ADMIN) throw new BadRequestException('You cannot remove your own admin role');
    const user = await this.findUser(id);
    user.role = role;
    await user.save();
    return user; // takes effect at the next refresh (<= 15 min)
  }

  async setStatus(admin: CurrentUserData, id: string, status: 'active' | 'disabled') {
    if (admin.userId === String(id) && status === 'disabled') throw new BadRequestException('You cannot disable yourself');
    const user = await this.findUser(id);
    user.status = status;
    await user.save();
    if (status === 'disabled') await this.revokeAll(id);
    return user;
  }

  // ---------- internal ----------

  async findUser(id: string): Promise<UserDocument> {
    const user = await this.users.findById(id);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  private assertActive(user: UserDocument) {
    if (user.status !== 'active') throw new ForbiddenException({ code: 'ACCOUNT_DISABLED', message: 'This account is disabled' });
  }

  private revokeAll(userId: string) {
    return this.tokens.updateMany({ userId, revokedAt: null }, { revokedAt: new Date() });
  }

  /** Access token (JWT, contract: { sub, role }) + a new random refresh token stored hashed. */
  private async issue(user: UserDocument, withUser = true) {
    const payload: JwtPayload = { sub: String(user._id), role: user.role };
    const accessToken = sign(payload, process.env.JWT_ACCESS_SECRET!, {
      algorithm: 'HS256',
      expiresIn: (process.env.JWT_ACCESS_TTL ?? '15m') as SignOptions['expiresIn'],
    });
    const refreshToken = randomBytes(48).toString('base64url');
    const days = Number(process.env.JWT_REFRESH_TTL_DAYS ?? 7);
    await this.tokens.create({ userId: payload.sub, tokenHash: sha256(refreshToken), expiresAt: new Date(Date.now() + days * 86_400_000) });
    return withUser ? { accessToken, refreshToken, user } : { accessToken, refreshToken };
  }
}
