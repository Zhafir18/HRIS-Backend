import { ArgumentMetadata, BadRequestException, ValidationPipe } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { CreateUserDto } from 'src/users/dto/users.dto';

describe('Validasi body registrasi', () => {
  // Opsi sama dengan ValidationPipe global di main.ts.
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });

  // Tipe DTO yang benar-benar dipakai handler POST /auth/register.
  const [registerBody] = Reflect.getMetadata(
    'design:paramtypes',
    AuthController.prototype,
    'register',
  );
  const metadata: ArgumentMetadata = { type: 'body', metatype: registerBody };

  const input = {
    username: 'budi',
    email: 'budi@example.com',
    password: 'rahasia123',
  };
  const uuid = '3f2b1c9e-5d4a-4b8f-9c1e-2a7d6e5f4b3a';

  it('menerima username, email, dan password', async () => {
    await expect(pipe.transform(input, metadata)).resolves.toMatchObject(input);
  });

  it.each(['role_id', 'department_id'])('menolak %s pada registrasi publik', async (field) => {
    await expect(pipe.transform({ ...input, [field]: uuid }, metadata)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('DTO admin (POST /users) tetap menerima role_id dan department_id', async () => {
    const body = { ...input, role_id: uuid, department_id: uuid };

    await expect(
      pipe.transform(body, { type: 'body', metatype: CreateUserDto }),
    ).resolves.toMatchObject(body);
  });
});
