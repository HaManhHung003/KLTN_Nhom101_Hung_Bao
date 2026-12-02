import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { Property } from '@/modules/properties/entities/property.entity';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';

@Module({
  imports: [TypeOrmModule.forFeature([Property]), JwtModule.register({})],
  controllers: [AiController],
  providers: [AiService],
  exports: [AiService],
})
export class AiModule {}
