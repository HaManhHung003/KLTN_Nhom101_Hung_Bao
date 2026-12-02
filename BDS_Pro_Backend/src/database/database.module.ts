import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

/**
 * Kết nối MySQL qua TypeORM.
 * - Tự động nạp tất cả entity qua autoLoadEntities.
 * - synchronize bật ở môi trường dev để tự tạo bảng; production nên dùng migration.
 */
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'mysql',
        host: config.get<string>('database.host'),
        port: config.get<number>('database.port'),
        username: config.get<string>('database.username'),
        password: config.get<string>('database.password'),
        database: config.get<string>('database.database'),
        autoLoadEntities: true,
        synchronize: config.get<boolean>('database.synchronize'),
        logging: config.get<boolean>('database.logging'),
        charset: 'utf8mb4_unicode_ci',
        timezone: 'Z',
        ssl: config.get<boolean>('database.ssl')
          ? { rejectUnauthorized: false }
          : undefined,
        extra: {
          connectionLimit: 20,
        },
      }),
    }),
  ],
})
export class DatabaseModule {}
