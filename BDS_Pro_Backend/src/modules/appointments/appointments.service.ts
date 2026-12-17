import { Injectable, NotFoundException, ForbiddenException, ConflictException } from '@nestjs/common';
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

  async create(buyerId: string, dto: CreateAppointmentDto) {
    const normalizedDate = String(dto.date).split('T')[0];
    const conflict = await this.repo.findOne({
      where: {
        agentId: dto.agentId,
        date: normalizedDate,
        time: dto.time,
        status: In([AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED]),
      },
    });
    if (conflict) {
      throw new ConflictException(
        `Môi giới đã có lịch hẹn vào ${dto.time} ngày ${normalizedDate}. Vui lòng chọn khung giờ khác!`,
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
