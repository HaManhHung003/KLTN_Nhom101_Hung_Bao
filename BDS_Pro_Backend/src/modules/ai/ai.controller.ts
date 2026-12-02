import { Body, Controller, Get, Headers, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Public } from '@/common/decorators';
import { UserRole } from '@/common/enums';
import { AiService } from './ai.service';
import { AiChatRequestDto } from './dto/ai-chat.dto';

@ApiTags('AI Assistant')
@Controller('ai')
export class AiController {
  constructor(
    private readonly aiService: AiService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @Get('status')
  @ApiOperation({ summary: 'Kiểm tra trạng thái kết nối Gemini AI / Fallback' })
  getStatus() {
    return this.aiService.getStatus();
  }

  @Public()
  @Post('chat')
  @ApiOperation({ summary: 'Trò chuyện với Trợ lý AI (hỗ trợ hỏi đáp BĐS và môi giới đăng tin)' })
  async chat(
    @Body() dto: AiChatRequestDto,
    @Headers('authorization') authHeader?: string,
  ) {
    let userRole: UserRole | 'guest' = 'guest';

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      try {
        const secret = this.configService.get<string>('jwt.accessSecret');
        const payload: any = this.jwtService.verify(token, { secret });
        if (payload?.role && Object.values(UserRole).includes(payload.role)) {
          userRole = payload.role as UserRole;
        }
      } catch {
        // Invalid/expired token -> treat safely as guest
      }
    }

    return this.aiService.chat(dto, userRole);
  }
}
