import { INestApplication } from '@nestjs/common';
import * as express from 'express';

// Must run before app.init()/listen(): Nest then skips its own parsers (100 kB limit).
export function useBodyParsers(app: INestApplication) {
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ limit: '5mb', extended: true }));
}
