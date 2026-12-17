import { Injectable, NotFoundException, ForbiddenException, UnauthorizedException, ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Deal } from './entities/deal.entity';
import { Transaction } from './entities/transaction.entity';
import { Property } from '@/modules/properties/entities/property.entity';
import {
  CreateDealDto,
  CreateDepositPaymentDto,
  CreateTransactionDto,
  EscrowActionDto,
  QueryDealDto,
  UpdateDealStatusDto,
} from './dto/transaction.dto';
import { paginate } from '@/common/dto/pagination.dto';
import { DealStatus, ListingStatus, PaymentMethod, PaymentStatus } from '@/common/enums';

@Injectable()
export class TransactionsService {
  constructor(
    @InjectRepository(Deal)
    private readonly dealRepo: Repository<Deal>,
    @InjectRepository(Transaction)
    private readonly transRepo: Repository<Transaction>,
    @InjectRepository(Property)
    private readonly propRepo: Repository<Property>,
    private readonly config: ConfigService,
  ) {}

  /** Kiểm tra BĐS đã có giao dịch đặt cọc thanh toán thành công (COMPLETED) hay chưa. */
  private async findCompletedDeposit(propertyId: string): Promise<Transaction | null> {
    return this.transRepo
      .createQueryBuilder('trans')
      .where('(trans.propertyId = :exactId OR LOWER(trans.propertyId) LIKE LOWER(:suffix))', {
        exactId: propertyId,
        suffix: `%${propertyId.slice(-6)}`,
      })
      .andWhere('trans.status = :status', { status: PaymentStatus.COMPLETED })
      .orderBy('trans.createdAt', 'DESC')
      .getOne();
  }

  /**
   * Tạo giao dịch đặt cọc giữ chỗ qua sàn BDS Pro (Escrow Payment)
   * Tự động sinh biên lai, ghi nhận Transaction và tạo Thương vụ Deal
   */
  async createDeposit(buyerId: string, dto: CreateDepositPaymentDto) {
    const property = await this.propRepo.findOne({
      where: { id: dto.propertyId },
      relations: ['media', 'owner'],
    });
    if (!property) {
      throw new NotFoundException('Không tìm thấy bất động sản để đặt cọc');
    }

    const existingCompleted = await this.findCompletedDeposit(property.id);
    if (property.status === ListingStatus.SOLD || existingCompleted) {
      throw new ConflictException(
        'Bất động sản này đã có khách hàng đặt cọc thanh toán thành công. Không thể đặt cọc thêm!',
      );
    }

    const agentId = dto.agentId || property.ownerId || buyerId;
    const receiptCode = `REC_${Date.now()}_${Math.floor(Math.random() * 900 + 100)}`;

    // 1. Tạo Transaction thanh toán ký quỹ
    const transaction = this.transRepo.create({
      propertyId: property.id,
      buyerId,
      agentId,
      buyerName: dto.buyerName || null,
      buyerPhone: dto.buyerPhone || null,
      amount: dto.amount,
      method: dto.method || PaymentMethod.BANK,
      status: PaymentStatus.COMPLETED, // Xác nhận thanh toán thành công vào tài khoản ký quỹ sàn
      receiptId: receiptCode,
      note: dto.note || `Đặt cọc giữ chỗ căn hộ: ${property.title}`,
    });
    const savedTransaction = await this.transRepo.save(transaction);

    // 2. Tạo hoặc cập nhật Thương vụ (Deal) gắn với BĐS này
    const existingDeal = await this.dealRepo.findOne({
      where: { propertyId: property.id, buyerId },
    });

    let savedDeal: Deal;
    if (existingDeal) {
      existingDeal.dealStatus = DealStatus.DEPOSIT_PAID;
      existingDeal.depositAmount = Number(existingDeal.depositAmount) + Number(dto.amount);
      savedDeal = await this.dealRepo.save(existingDeal);
    } else {
      const deal = this.dealRepo.create({
        propertyId: property.id,
        buyerId,
        agentId,
        transactionType: property.transactionType,
        dealStatus: DealStatus.DEPOSIT_PAID,
        price: property.price,
        depositAmount: dto.amount,
      });
      savedDeal = await this.dealRepo.save(deal);
    }

    return {
      success: true,
      message: 'Đặt cọc giữ chỗ thành công qua tài khoản ký quỹ sàn BDS Pro',
      receiptId: receiptCode,
      transaction: savedTransaction,
      deal: savedDeal,
      property: {
        id: property.id,
        title: property.title,
        price: property.price,
        address: property.address,
        image: property.media?.[0]?.url || null,
      },
    };
  }

  /**
   * Khởi tạo thông tin thanh toán & mã QR đặt cọc Ví điện tử MoMo
   */
  async createMomoPayment(buyerId: string, dto: CreateDepositPaymentDto) {
    const property = await this.propRepo.findOne({ where: { id: dto.propertyId } });
    if (!property) throw new NotFoundException('Không tìm thấy bất động sản');

    const receiverPhone = '0332536815';
    const receiverName = 'Cao Văn Bảo';
    const transferContent = `BDSCOC ${property.id.slice(-6).toUpperCase()}`;
    const momoQrData = `2|99|${receiverPhone}|${receiverName}||0|0|${dto.amount}|${transferContent}|transfer_myqr`;
    const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=350x350&data=${encodeURIComponent(momoQrData)}`;
    const deepLink = `momo://?action=transfer&phone=${receiverPhone}&amount=${dto.amount}&note=${encodeURIComponent(transferContent)}`;
    const orderId = `MOMO_${Date.now()}_${Math.floor(Math.random() * 900 + 100)}`;

    return {
      success: true,
      orderId,
      receiverPhone,
      receiverName: 'Cao Văn Bảo',
      amount: dto.amount,
      transferContent,
      qrCodeUrl,
      deepLink,
      property: {
        id: property.id,
        title: property.title,
        price: property.price,
      },
    };
  }

  // Deals
  async createDeal(buyerId: string, dto: CreateDealDto) {
    const deal = this.dealRepo.create({
      ...dto,
      buyerId,
    });
    return this.dealRepo.save(deal);
  }

  async findDeals(userId: string, dto: QueryDealDto, role?: string) {
    const qb = this.dealRepo
      .createQueryBuilder('deal')
      .leftJoinAndSelect('deal.property', 'property')
      .leftJoinAndSelect('property.media', 'media')
      .leftJoinAndSelect('deal.buyer', 'buyer')
      .leftJoinAndSelect('deal.agent', 'agent');

    if (role !== 'admin') {
      qb.where('(deal.buyerId = :userId OR deal.agentId = :userId)', { userId });
    }

    if (dto.status) {
      qb.andWhere('deal.dealStatus = :status', { status: dto.status });
    }

    qb.orderBy('deal.createdAt', 'DESC')
      .skip((dto.page - 1) * dto.limit)
      .take(dto.limit);

    const [items, total] = await qb.getManyAndCount();
    return paginate(items, total, dto);
  }

  async updateDealStatus(id: string, userId: string, dto: UpdateDealStatusDto, role?: string) {
    const deal = await this.dealRepo.findOne({ where: { id } });
    if (!deal) throw new NotFoundException('Không tìm thấy thương vụ');
    if (role !== 'admin' && deal.buyerId !== userId && deal.agentId !== userId) {
      throw new ForbiddenException('Bạn không có quyền cập nhật');
    }

    deal.dealStatus = dto.dealStatus;
    if (dto.dealStatus === DealStatus.COMPLETED) {
      deal.completedAt = new Date();
    }
    return this.dealRepo.save(deal);
  }

  // Transactions / Payments
  async createTransaction(buyerId: string, dto: CreateTransactionDto) {
    const transaction = this.transRepo.create({
      ...dto,
      buyerId,
      status: PaymentStatus.PENDING,
      receiptId: `REC_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    });
    return this.transRepo.save(transaction);
  }

  async findTransactions(userId: string) {
    return this.transRepo.find({
      where: [{ buyerId: userId }, { agentId: userId }],
      relations: ['property', 'property.media', 'buyer', 'agent'],
      order: { createdAt: 'DESC' },
    });
  }

  async findAllAdminTransactions() {
    return this.transRepo.find({
      relations: ['property', 'property.media', 'buyer', 'agent'],
      order: { createdAt: 'DESC' },
    });
  }

  async handleEscrowAction(transactionId: string, dto: EscrowActionDto) {
    const transaction = await this.transRepo.findOne({
      where: { id: transactionId },
      relations: ['property'],
    });
    if (!transaction) {
      throw new NotFoundException('Không tìm thấy giao dịch');
    }

    if (dto.action === 'payout') {
      transaction.status = PaymentStatus.COMPLETED;
      // Cập nhật deal liên quan nếu có
      await this.dealRepo.update(
        { propertyId: transaction.propertyId, buyerId: transaction.buyerId },
        { dealStatus: DealStatus.COMPLETED, completedAt: new Date() },
      );
    } else if (dto.action === 'refund') {
      transaction.status = PaymentStatus.REFUNDED;
      // Cập nhật deal thành đã hủy/hoàn cọc và mở lại tin nếu đang khóa
      await this.dealRepo.update(
        { propertyId: transaction.propertyId, buyerId: transaction.buyerId },
        { dealStatus: DealStatus.CANCELLED },
      );
      if (transaction.property?.status === ListingStatus.SOLD) {
        await this.propRepo.update({ id: transaction.propertyId }, { status: ListingStatus.ACTIVE });
      }
    }

    if (dto.reason) {
      transaction.note = `${transaction.note || ''} | Xử lý Escrow: ${dto.reason}`;
    }

    return this.transRepo.save(transaction);
  }

  /**
   * Xử lý IPN từ SePay (Payment Gateway hoặc Webhook Ngân hàng tự động)
   */
  async handleSepayIpn(payload: any, secretKey?: string) {
    console.log('[SEPAY IPN] Nhận gói tin:', JSON.stringify(payload, null, 2));

    const expectedSecret = this.config.get<string>('sepay.secretKey')?.trim();
    if (expectedSecret) {
      if (!secretKey || secretKey !== expectedSecret) {
        console.warn('[SEPAY IPN] Từ chối gói tin do Secret/API Key không hợp lệ');
        throw new UnauthorizedException('SePay secret key không hợp lệ');
      }
    }

    // 1. Phản hồi thành công ngay lập tức nếu SePay gửi gói test ping
    if (
      payload?.notification_type === 'TEST' ||
      payload?.is_test ||
      payload?.test ||
      (!payload?.order && !payload?.content && !payload?.id)
    ) {
      console.log('[SEPAY IPN] Đã xác nhận gói tin TEST từ SePay');
      return {
        success: true,
        message: 'Kết nối SePay IPN thành công',
      };
    }

    // Bỏ qua nếu là giao dịch chuyển tiền ra (chỉ xử lý tiền vào)
    if (payload.transferType && String(payload.transferType).toLowerCase() === 'out') {
      return {
        success: true,
        ignored: true,
        message: 'Bỏ qua giao dịch chuyển tiền ra',
      };
    }

    // Chống trùng lặp giao dịch khi SePay gửi lại cùng một webhook id (Idempotency)
    if (payload.id) {
      const existingBySepayId = await this.transRepo.findOne({
        where: { receiptId: `REC_SEPAY_${payload.id}` },
      });
      if (existingBySepayId) {
        return {
          success: true,
          duplicate: true,
          receiptId: existingBySepayId.receiptId,
          message: 'Giao dịch SePay đã được ghi nhận trước đó',
        };
      }
    }

    // 2. Trích xuất thông tin giao dịch & mã tham chiếu
    let refContent = '';
    let amount = 0;

    if (payload.order) {
      refContent = payload.order.order_id || payload.order.order_invoice_number || '';
      amount = Number(payload.order.order_amount) || 0;
    } else if (payload.content) {
      refContent = payload.content;
      amount = Number(payload.transferAmount) || 0;
    }

    console.log(`[SEPAY IPN] Phân tích nội dung: "${refContent}", Số tiền: ${amount}`);

    // Nội dung chuyển khoản có dạng: "BDSCOC 3B92AC" hoặc ngân hàng ghép liền "BDSCOC3B92AC-FT..."
    const match =
      refContent.match(/BDSCOC\s*([0-9a-fA-F]{6})/i) ||
      refContent.match(/BDSCOC\s*([A-Za-z0-9]+)/i);
    const code = match ? match[1].trim() : '';

    let property: Property | null = null;
    let pendingTransaction: Transaction | null = null;

    if (code) {
      // Tìm BĐS có ID khớp hoặc kết thúc bằng mã code
      property = await this.propRepo
        .createQueryBuilder('prop')
        .where('LOWER(prop.id) LIKE LOWER(:kw)', { kw: `%${code}` })
        .getOne();

      // Chỉ cập nhật nếu có giao dịch đang ở trạng thái PENDING
      pendingTransaction = await this.transRepo
        .createQueryBuilder('trans')
        .where('(LOWER(trans.receiptId) LIKE LOWER(:kw) OR LOWER(trans.propertyId) LIKE LOWER(:kw))', {
          kw: `%${code}%`,
        })
        .andWhere('trans.status = :pending', { pending: PaymentStatus.PENDING })
        .orderBy('trans.createdAt', 'DESC')
        .getOne();
    }

    if (property) {
      const alreadyCompleted = await this.findCompletedDeposit(property.id);
      if (property.status === ListingStatus.SOLD || alreadyCompleted) {
        console.warn(`[SEPAY IPN] Bỏ qua vì BĐS ${property.id} đã có khách đặt cọc thành công trước đó.`);
        return {
          success: true,
          alreadyDeposited: true,
          matched: false,
          message: 'Bất động sản này đã được khách hàng khác đặt cọc thành công',
        };
      }
    }

    if (pendingTransaction) {
      pendingTransaction.status = PaymentStatus.COMPLETED;
      if (amount > 0) pendingTransaction.amount = amount;
      pendingTransaction.note = `${pendingTransaction.note || ''} | Tự động xác thực qua SePay IPN (+${amount.toLocaleString('vi-VN')}đ)`;
      await this.transRepo.save(pendingTransaction);

      await this.dealRepo.update(
        { propertyId: pendingTransaction.propertyId, buyerId: pendingTransaction.buyerId },
        { dealStatus: DealStatus.DEPOSIT_PAID },
      );
      console.log(`[SEPAY IPN] Đã cập nhật giao dịch chờ: ${pendingTransaction.receiptId}`);
    } else if (property) {
      // Khách quét VietQR chuyển khoản trực tiếp -> tạo mới Transaction & Deal
      const receiptCode = payload.id ? `REC_SEPAY_${payload.id}` : `REC_SEPAY_${Date.now()}`;
      const fallbackUserId = property.ownerId || '00000000-0000-0000-0000-000000000000';
      const paidAmount = amount > 0 ? amount : 50000000;

      const newTrans = this.transRepo.create({
        propertyId: property.id,
        buyerId: fallbackUserId,
        agentId: fallbackUserId,
        amount: paidAmount,
        method: PaymentMethod.BANK,
        status: PaymentStatus.COMPLETED,
        receiptId: receiptCode,
        note: `Thanh toán cọc tự động qua SePay (${payload.gateway || 'VPBank'}). Nội dung: ${refContent}`,
      });
      await this.transRepo.save(newTrans);

      const deal = this.dealRepo.create({
        propertyId: property.id,
        buyerId: fallbackUserId,
        agentId: fallbackUserId,
        transactionType: property.transactionType,
        dealStatus: DealStatus.DEPOSIT_PAID,
        price: property.price,
        depositAmount: paidAmount,
      });
      await this.dealRepo.save(deal);

      console.log(`[SEPAY IPN] Đã tạo giao dịch cọc mới (${receiptCode}) cho BĐS: ${property.title}`);
    }

    return {
      success: true,
      message: 'SePay IPN processed successfully',
      matched: !!(pendingTransaction || property),
    };
  }

  /**
   * Kiểm tra trạng thái đặt cọc tự động theo propertyId (Dùng cho Polling Frontend)
   * Tự động hủy các giao dịch PENDING quá 5 phút và báo hết hạn nếu phiên thanh toán quá 5 phút.
   */
  async checkPaymentStatus(propertyId: string, since?: string) {
    const TIMEOUT_MS = 5 * 60 * 1000;
    const expireCutoff = new Date(Date.now() - TIMEOUT_MS);

    // Tự động hủy các giao dịch đang PENDING quá 5 phút của BĐS này
    await this.transRepo
      .createQueryBuilder()
      .update(Transaction)
      .set({
        status: PaymentStatus.FAILED,
        note: 'Tự động hủy do quá thời gian thanh toán 5 phút',
      })
      .where('LOWER(property_id) LIKE LOWER(:propId)', { propId: `%${propertyId.slice(-6)}%` })
      .andWhere('status = :pending', { pending: PaymentStatus.PENDING })
      .andWhere('created_at < :expireCutoff', { expireCutoff })
      .execute();

    const existingDeposit = await this.findCompletedDeposit(propertyId);
    const propertyRecord = await this.propRepo
      .createQueryBuilder('prop')
      .where('(prop.id = :exactId OR LOWER(prop.id) LIKE LOWER(:suffix))', {
        exactId: propertyId,
        suffix: `%${propertyId.slice(-6)}`,
      })
      .getOne();
    const alreadyDeposited = !!existingDeposit || propertyRecord?.status === ListingStatus.SOLD;

    let parsedSinceMs: number | null = null;
    if (since) {
      const ms = /^\d+$/.test(since) ? Number(since) : Date.parse(since);
      if (!Number.isNaN(ms)) {
        parsedSinceMs = ms;
        if (Date.now() - ms > TIMEOUT_MS) {
          return {
            isPaid: false,
            expired: true,
            alreadyDeposited,
            message: 'Giao dịch đã tự động hủy do quá 5 phút chưa nhận được chuyển khoản',
          };
        }
      }
    }

    const qb = this.transRepo
      .createQueryBuilder('trans')
      .leftJoinAndSelect('trans.property', 'property')
      .where('LOWER(trans.propertyId) LIKE LOWER(:propId)', { propId: `%${propertyId.slice(-6)}%` })
      .andWhere('trans.status = :status', { status: PaymentStatus.COMPLETED })
      .orderBy('trans.createdAt', 'DESC');

    if (parsedSinceMs !== null) {
      // Trừ 10 giây đệm để tránh lệch nhẹ đồng hồ giữa client và server
      qb.andWhere('trans.createdAt >= :sinceDate', {
        sinceDate: new Date(parsedSinceMs - 10_000),
      });
    }

    const transaction = await qb.getOne();

    if (transaction) {
      return {
        isPaid: true,
        expired: false,
        alreadyDeposited: true,
        transaction,
        receiptId: transaction.receiptId,
        amount: transaction.amount,
        createdAt: transaction.createdAt,
      };
    }

    return {
      isPaid: false,
      expired: false,
      alreadyDeposited,
    };
  }

  /**
   * Giả lập SePay IPN thanh toán thành công (Dùng cho Demo trực tiếp)
   */
  async simulateSepayPayment(propertyId: string, amount: number = 50000000) {
    const existingCompleted = await this.findCompletedDeposit(propertyId);
    if (existingCompleted) {
      throw new ConflictException(
        'Bất động sản này đã có khách hàng đặt cọc thành công. Không thể đặt cọc thêm!',
      );
    }
    const payload = {
      id: Math.floor(Math.random() * 900000 + 100000),
      gateway: 'VPBank',
      accountNumber: '0332536815',
      content: `BDSCOC ${propertyId.slice(-6).toUpperCase()}`,
      transferAmount: amount,
      transferType: 'in',
    };
    const configuredSecret = this.config.get<string>('sepay.secretKey')?.trim();
    return this.handleSepayIpn(payload, configuredSecret);
  }
}
