import { Injectable, UnauthorizedException, BadRequestException, InternalServerErrorException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { IsNull, Repository } from "typeorm";
import { JwtService } from "@nestjs/jwt";
import { UsersService } from "src/users/users.service";
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { RegisterDto } from "src/users/dto/users.dto";
import { Roles } from "src/entity/roles.entity";
import { MailService } from "src/mail/mail.service";
import { LoginAttempts } from "./login-attempts";

/** A copy of the database must not contain links that still work. */
const hashOf = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  private readonly loginAttempts = new LoginAttempts();

  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
    private mailService: MailService,
    @InjectRepository(Roles)
    private rolesRepository: Repository<Roles>,
  ) {}

  async register({ username, email, password }: RegisterDto) {
    const role = await this.rolesRepository.findOne({
      where: { name: 'Employee', deleted_at: IsNull() },
    });

    if (!role) {
      throw new InternalServerErrorException('Role Employee belum tersedia');
    }

    // Field disalin satu per satu agar role/departemen kiriman klien tidak ikut.
    return this.usersService.create({ username, email, password, role_id: role.id });
  }

  async login(email: string, password: string) {
    this.loginAttempts.register(email);

    const user = await this.usersService.findByEmail(email);

    if (!user) {
      throw new UnauthorizedException('User tidak ditemukan');
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      throw new UnauthorizedException('Password salah');
    }

    this.loginAttempts.clear(email);

    const payload = {
      id: user.id,
    };

    return {
      access_token: this.jwtService.sign(payload),
    };
  }

  async forgotPassword(email: string) {
    const user = await this.usersService.findByEmail(email);

    if (!user) {
      // For security reasons, don't reveal if user exists
      return { message: 'Jika email terdaftar, instruksi reset password akan dikirim.' };
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date();
    expires.setHours(expires.getHours() + 1); // 1 hour expiry

    await this.usersService.update(user.id, {
      reset_password_token: hashOf(token),
      reset_password_expires: expires,
    });

    await this.mailService.sendResetPasswordEmail(user.email, token);

    return { message: 'Instruksi reset password telah dikirim ke email Anda.' };
  }

  async resetPassword(token: string, newPassword: string) {
    const user = await this.usersService.findByResetToken(hashOf(token));

    if (!user || !user.reset_password_expires || user.reset_password_expires < new Date()) {
      throw new BadRequestException('Token tidak valid atau sudah kedaluwarsa');
    }

    await this.usersService.update(user.id, {
      password: newPassword,
      reset_password_token: null,
      reset_password_expires: null,
    });
    this.loginAttempts.clear(user.email);

    return { message: 'Password berhasil diubah. Silakan login kembali.' };
  }
}
