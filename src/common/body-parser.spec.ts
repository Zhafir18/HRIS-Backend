import {
  Body,
  Controller,
  INestApplication,
  Module,
  Post,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { useBodyParsers } from './body-parser';

@Controller('echo')
class EchoController {
  @Post()
  echo(@Body() body: { data?: string }) {
    return { length: body.data?.length };
  }
}

@Module({ controllers: [EchoController] })
class EchoModule {}

// About 4.3 MB, a 3 MB attachment once base64 encoded.
const data = 'A'.repeat(4_300_000);

describe('request body parsing', () => {
  let app: INestApplication;

  const boot = async (configure?: (app: INestApplication) => void) => {
    app = await NestFactory.create(EchoModule, { logger: false });
    configure?.(app);
    await app.init();
    return request(app.getHttpServer()).post('/echo').send({ data });
  };

  afterEach(() => app.close());

  it('delivers a 4.3 MB JSON body to the handler with the parsers of main.ts', async () => {
    const response = await boot(useBodyParsers);
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ length: data.length });
  });

  it('would reject that body with the default parser', async () => {
    const response = await boot();
    expect(response.status).toBe(413);
  });
});
