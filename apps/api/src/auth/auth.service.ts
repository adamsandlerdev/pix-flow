import { Injectable, ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) throw new ConflictException('Email already registered');

    const passwordHash = await argon2.hash(dto.password);

    const result = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email: dto.email, name: dto.name, passwordHash },
      });

      const org = await tx.organization.create({
        data: { name: `${dto.name}'s Organization` },
      });

      await tx.organizationMember.create({
        data: { userId: user.id, organizationId: org.id, role: 'OWNER' },
      });

      return { user, org };
    });

    return this.signToken(result.user.id, result.user.email, result.org.id);
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user) throw new UnauthorizedException('Invalid credentials');

    const valid = await argon2.verify(user.passwordHash, dto.password);
    if (!valid) throw new UnauthorizedException('Invalid credentials');

    const membership = await this.prisma.organizationMember.findFirst({
      where: { userId: user.id },
      include: { organization: true },
    });
    if (!membership) throw new UnauthorizedException('No organization membership found');

    return this.signToken(user.id, user.email, membership.organizationId);
  }

  private signToken(userId: string, email: string, organizationId: string) {
    const payload = { sub: userId, email, organizationId };
    return {
      accessToken: this.jwt.sign(payload),
      user: { id: userId, email, organizationId },
    };
  }
}
