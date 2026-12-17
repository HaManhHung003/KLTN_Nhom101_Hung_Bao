import { Injectable, NotFoundException, ForbiddenException, ConflictException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Appointment } from './entities/appointment.entity';
import { CreateAppointmentDto, QueryAppointmentDto, UpdateAppointmentStatusDto } from './dto/appointment.dto';
import { paginate } from '@/common/dto/pagination.dto';
import { AppointmentStatus } from '@/common/enums';

@Injectable()
export class AppointmentsService {
  constructor(
    @InjectRepository(Appointment)
    private readonly repo: Repository<Appointment>,
  ) {}

  private formatAppointment(app: Appointment) {
    const rawDate: any = app.date;
    const dateStr =
      rawDate instanceof Date
        ? rawDate.toISOString().split('T')[0]
        : typeof rawDate === 'string'
        ? rawDate.split('T')[0]
        : String(rawDate || '');

    const media = (app.property as any)?.media ?? [];
    const sortedMedia = Array.isArray(media)
      ? [...media].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      : [];

    return {
      ...app,
      date: dateStr,
      propertyTitle: app.property?.title || 'Bất động sản',
      propertyImage:
        sortedMedia[0]?.url ||
        'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800',
      buyerName: app.buyer?.name || 'Khách hàng',
      buyerPhone: app.buyer?.phone || undefined,
      buyerEmail: app.buyer?.email || undefined,
      agentName: app.agent?.name || 'Môi giới BĐS',
      agentPhone: app.agent?.phone || undefined,
    };
  }

  async getBookedSlots(agentId: string, date: string) {
    if (!agentId || !date) {
      return { agentId, date: date || '', bookedSlots: [] };
    }
    const normalizedDate = date.split('T')[0];
    const rows = await this.repo.find({
      where: {
        agentId,
        date: normalizedDate,
        status: In([AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED]),
      },
      select: ['id', 'time', 'status'],
    });
    const bookedSlots = Array.from(new Set(rows.map((r) => r.time).filter(Boolean)));
    return {
      agentId,
      date: normalizedDate,
      bookedSlots,
    };
  }

  private parseTimeToMinutes(hhmm: string): number | null {
    const match = /^(\d{2}):(\d{2})$/.exec(String(hhmm || '').trim());
    if (!match) return null;
    const h = Number(match[1]);
    const m = Number(match[2]);
    if (h < 0 || h > 23 || m < 0 || m > 59) return null;
    return h * 60 + m;
  }

  async create(buyerId: string, dto: CreateAppointmentDto) {
    const normalizedDate = String(dto.date).split('T')[0];
    const selectedMinutes = this.parseTimeToMinutes(dto.time);
    if (selectedMinutes === null) {
      throw new BadRequestException('Định dạng giờ không hợp lệ (HH:mm)');
    }
    if (selectedMinutes < 8 * 60 || selectedMinutes > 18 * 60) {
      throw new BadRequestException('Chỉ hỗ trợ đặt lịch xem nhà trong khung giờ từ 08:00 đến 18:00');
    }

    // So sánh theo giờ Việt Nam (UTC+7) để tránh lệch múi giờ UTC trên Render
    const nowVn = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const todayVn = nowVn.toISOString().split('T')[0];
    const nowMinutesVn = nowVn.getUTCHours() * 60 + nowVn.getUTCMinutes();

    if (normalizedDate < todayVn || (normalizedDate === todayVn && selectedMinutes <= nowMinutesVn)) {
      throw new BadRequestException('Không thể đặt lịch vào thời gian trong quá khứ');
    }

    const existingSameDay = await this.repo.find({
      where: {
        agentId: dto.agentId,
        date: normalizedDate,
        status: In([AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED]),
      },
      select: ['id', 'time'],
    });
    const conflict = existingSameDay.find((app) => {
      const slotMins = this.parseTimeToMinutes(app.time);
      if (slotMins === null) return app.time === dto.time;
      return Math.abs(slotMins - selectedMinutes) < 30;
    });
    if (conflict) {
      throw new ConflictException(
        `Môi giới đã có lịch hẹn lúc ${conflict.time} ngày ${normalizedDate}. Vui lòng chọn giờ cách ít nhất 30 phút!`,
      );
    }

    const appointment = this.repo.create({
      ...dto,
      date: normalizedDate,
      buyerId,
    });
    const saved = await this.repo.save(appointment);
    const full = await this.repo.findOne({
      where: { id: saved.id },
      relations: ['property', 'property.media', 'buyer', 'agent'],
    });
    return this.formatAppointment(full || saved);
  }

  async findByUser(userId: string) {
    const rows = await this.repo
      .createQueryBuilder('app')
      .leftJoinAndSelect('app.property', 'property')
      .leftJoinAndSelect('property.media', 'media')
      .leftJoinAndSelect('app.buyer', 'buyer')
      .leftJoinAndSelect('app.agent', 'agent')
      .where('(app.buyerId = :userId OR app.agentId = :userId)', { userId })
      .orderBy('app.createdAt', 'DESC')
      .getMany();
    return rows.map((r) => this.formatAppointment(r));
  }

  async findMyAppointments(userId: string, dto: QueryAppointmentDto) {
    const qb = this.repo
      .createQueryBuilder('app')
      .leftJoinAndSelect('app.property', 'property')
      .leftJoinAndSelect('property.media', 'media')
      .leftJoinAndSelect('app.buyer', 'buyer')
      .leftJoinAndSelect('app.agent', 'agent')
      .where('(app.buyerId = :userId OR app.agentId = :userId)', { userId });

    if (dto.status) {
      qb.andWhere('app.status = :status', { status: dto.status });
    }

    qb.orderBy('app.createdAt', 'DESC')
      .skip((dto.page - 1) * dto.limit)
      .take(dto.limit);

    const [items, total] = await qb.getManyAndCount();
    return paginate(
      items.map((r) => this.formatAppointment(r)),
      total,
      dto,
    );
  }

  async findOne(id: string, userId: string) {
    const appointment = await this.repo.findOne({
      where: { id },
      relations: ['property', 'property.media', 'buyer', 'agent'],
    });

    if (!appointment) throw new NotFoundException('Không tìm thấy lịch hẹn');
    if (appointment.buyerId !== userId && appointment.agentId !== userId) {
      throw new ForbiddenException('Bạn không có quyền truy cập lịch hẹn này');
    }

    return appointment;
  }

  async updateStatus(id: string, userId: string, dto: UpdateAppointmentStatusDto) {
    const appointment = await this.findOne(id, userId);
    appointment.status = dto.status;
    const saved = await this.repo.save(appointment);
    return this.formatAppointment(saved);
  }
}
