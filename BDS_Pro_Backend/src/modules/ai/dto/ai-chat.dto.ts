import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class AiHistoryItemDto {
  @ApiProperty({ enum: ['user', 'model'] })
  @IsIn(['user', 'model'])
  role: 'user' | 'model';

  @ApiProperty()
  @IsString()
  @MaxLength(2000)
  content: string;
}

export class AiCoordsDto {
  @ApiProperty()
  @IsNumber()
  lat: number;

  @ApiProperty()
  @IsNumber()
  lng: number;
}

export class AiChatRequestDto {
  @ApiProperty({ description: 'Nội dung tin nhắn hoặc câu lệnh gửi tới trợ lý AI' })
  @IsString()
  @MaxLength(2000)
  message: string;

  @ApiPropertyOptional({ type: [AiHistoryItemDto], description: 'Lịch sử hội thoại gần nhất (tối đa 8 tin)' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AiHistoryItemDto)
  history?: AiHistoryItemDto[];

  @ApiPropertyOptional({ type: AiCoordsDto, description: 'Tọa độ GPS hiện tại của người dùng' })
  @IsOptional()
  @ValidateNested()
  @Type(() => AiCoordsDto)
  userCoords?: AiCoordsDto;
}
