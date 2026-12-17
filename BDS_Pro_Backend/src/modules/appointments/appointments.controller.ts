import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AppointmentsService } from './appointments.service';
import { CreateAppointmentDto, QueryAppointmentDto, UpdateAppointmentStatusDto } from './dto/appointment.dto';
import { CurrentUser, Public } from '@/common/decorators';

@ApiTags('Appointments')
@ApiBearerAuth()
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly service: AppointmentsService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo lịch hẹn xem BĐS' })
  create(@CurrentUser('id') buyerId: string, @Body() dto: CreateAppointmentDto) {
    return this.service.create(buyerId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Danh sách lịch hẹn của tôi' })
  findMine(@CurrentUser('id') userId: string, @Query() dto: QueryAppointmentDto) {
    return this.service.findMyAppointments(userId, dto);
  }

  @Public()
  @Get('agent/:agentId/booked-slots')
  @ApiOperation({ summary: 'Lấy các khung giờ môi giới đã có lịch hẹn trong ngày' })
  getAgentBookedSlots(
    @Param('agentId') agentId: string,
    @Query('date') date: string,
  ) {
    return this.service.getBookedSlots(agentId, date);
  }

  @Get('user/:userId')
  @ApiOperation({ summary: 'Xem danh sách lịch hẹn của một user' })
  findByUser(@Param('userId') userId: string) {
    return this.service.findByUser(userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết lịch hẹn' })
  findOne(@Param('id') id: string, @CurrentUser('id') userId: string) {
    return this.service.findOne(id, userId);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Cập nhật trạng thái lịch hẹn' })
  updateStatus(
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateAppointmentStatusDto,
  ) {
    return this.service.updateStatus(id, userId, dto);
  }
}
