import { Controller, Post, Body, Res, Req } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AuthService } from "./auth.service";
import { LoginDto } from "./dto/login.dto";
import { ForgotPasswordDto } from "./dto/forgot-password.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { CreateUserDto } from "src/users/dto/users.dto";
import type { CookieOptions, Response, Request } from "express";

@Controller('auth')
export class AuthController {
  constructor(
    private authService: AuthService,
    private configService: ConfigService,
  ) {}

  private isEnvTrue(value: unknown): boolean {
    return String(value ?? '').trim().toLowerCase() === 'true';
  }

  private getCookieSameSite(): 'lax' | 'strict' | 'none' {
    const raw = String(this.configService.get<string>('COOKIE_SAMESITE') ?? '')
      .trim()
      .toLowerCase();
    if (raw === 'strict' || raw === 'none' || raw === 'lax') {
      return raw;
    }
    return 'lax';
  }

  private isCookieSecure(): boolean {
    const raw = this.configService.get<string>('COOKIE_SECURE');
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      return process.env.NODE_ENV === 'production';
    }
    return this.isEnvTrue(raw);
  }

  private buildCookieOptions(): CookieOptions {
    const sameSite = this.getCookieSameSite();
    // Browser menolak SameSite=None tanpa Secure.
    const secure = sameSite === 'none' ? true : this.isCookieSecure();
    return {
      httpOnly: true,
      secure,
      sameSite,
      path: '/',
    };
  }

  @Post('register')
  register(@Body() data: CreateUserDto) {
    return this.authService.register(data);
  }

  @Post('login')
  async login(@Body() body: LoginDto, @Res({ passthrough: true }) response: Response) {
    const { access_token } = await this.authService.login(body.email, body.password);
    
    response.cookie('access_token', access_token, {
      ...this.buildCookieOptions(),
      maxAge: 24 * 60 * 60 * 1000, // 1 day
    });

    return {
      message: 'Login successful',
      access_token: access_token
    };
  }

  @Post('logout')
  async logout(@Res({ passthrough: true }) response: Response) {
    response.clearCookie('access_token', this.buildCookieOptions());
    return {
      message: 'Logout successful'
    };
  }

  @Post('forgot-password')
  async forgotPassword(@Body() body: ForgotPasswordDto) {
    return this.authService.forgotPassword(body.email);
  }

  @Post('reset-password')
  async resetPassword(@Body() body: ResetPasswordDto) {
    return this.authService.resetPassword(body.token, body.password);
  }
}
