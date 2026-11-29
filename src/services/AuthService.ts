import { signAccessToken } from '../auth/jwt';
import { hashPassword, verifyPassword } from '../auth/password';
import { AppError } from '../errors/AppError';
import { newId } from '../utils/id';
import type { Repository } from '../repositories/Repository';
import type { LoginInput, RegisterInput } from '../validation/schemas';
import { toPublicUser as toPublic } from '../types';
import type { AuthUser, PublicUser, Role } from '../types';

export interface AuthResult {
  user: PublicUser;
  token: string;
}

export class AuthService {
  constructor(private readonly repo: Repository) {}

  async register(input: RegisterInput, role: Role = 'user'): Promise<AuthResult> {
    const email = input.email.toLowerCase();
    const existing = await this.repo.findUserByEmail(email);
    if (existing) {
      throw AppError.conflict('An account with this email already exists');
    }

    const passwordHash = await hashPassword(input.password);
    const user = await this.repo.createUser({
      id: newId(),
      name: input.name,
      email,
      passwordHash,
      role,
    });

    const token = signAccessToken(toAuthUser(user));
    return { user: toPublic(user), token };
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const email = input.email.toLowerCase();
    const user = await this.repo.findUserByEmail(email);
    // Constant-ish work even when user missing to reduce user enumeration.
    if (!user) {
      await verifyPassword(input.password, '$2a$10$invalidinvalidinvalidinvalidinv');
      throw AppError.unauthorized('Invalid email or password');
    }
    const ok = await verifyPassword(input.password, user.passwordHash);
    if (!ok) throw AppError.unauthorized('Invalid email or password');

    const token = signAccessToken(toAuthUser(user));
    return { user: toPublic(user), token };
  }

  async getPublicUserById(id: string): Promise<PublicUser> {
    const user = await this.repo.findUserById(id);
    if (!user) throw AppError.notFound('User not found');
    return toPublic(user);
  }
}

function toAuthUser(user: { id: string; email: string; role: Role }): AuthUser {
  return { id: user.id, email: user.email, role: user.role };
}
