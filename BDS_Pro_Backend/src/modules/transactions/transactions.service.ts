import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Deal } from './entities/deal.entity';
import { Transaction } from './entities/transaction.entity';
import { Property } from '@/modules/properties/entities/property.entity';
import { User } from '@/modules/users/entities/user.entity';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import {
  CancelDepositRequestDto,
  CreateDealDto,
  CreateDepositPaymentDto,
  CreateTransactionDto,
  EscrowActionDto,
  QueryDealDto,
  UpdateDealStatusDto,
} from './dto/transaction.dto';
import { paginate } from '@/common/dto/pagination.dto';
import {
  DealStatus,
  ListingStatus,
  NotificationType,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '@/common/enums';

@Injectable()
export class TransactionsService {
  constructor(
    @InjectRepository(Deal)
    private readonly dealRepo: Repository<Deal>,
    @InjectRepository(Transaction)
    private readonly transRepo: Repository<Transaction>,
    @InjectRepository(Property)
    private readonly propRepo: Repository<Property>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService,
  ) {}

  /** Helper gửi thông báo an toàn (không làm gián đoạn luồng chính nếu lỗi) */
  private async notifySafe(
    userId: string | null | undefined,
    title: string,
    message: string,
    type: NotificationType = NotificationType.INFO,
    link?: string,
  ) {
    if (!userId || userId === '00000000-0000-0000-0000-000000000000') return;
    try {
      await this.notifications.create({ userId, title, message, type, link });
    } catch {
      // Bỏ qua lỗi phụ khi ghi notification
    }
  }

  /** Gửi thông báo đến toàn bộ Quản trị viên (Admin) */
  private async notifyAdmins(title: string, message: string, link = '/admin/transactions') {
    try {
      const admins = await this.userRepo.find({ where: { role: UserRole.ADMIN } });
      await Promise.all(
        admins.map((admin) =>
          this.notifySafe(admin.id, title, message, NotificationType.WARNING, link),
        ),
      );
    } catch {
      // Bỏ qua lỗi phụ
    }
  }

  /** Kiểm tra BĐS đang có giao dịch đặt cọc giữ chỗ hiệu lực (COMPLETED hoặc DISPUTED chưa mở khóa) hay chưa. */
  private async findCompletedDeposit(propertyId: string): Promise<Transaction | null> {
    return this.transRepo
      .createQueryBuilder('trans')
      .where('(trans.propertyId = :exactId OR LOWER(trans.propertyId) LIKE LOWER(:suffix))', {
        exactId: propertyId,
        suffix: `%${propertyId.slice(-6)}`,
      })
      .andWhere('trans.status IN (:...statuses)', {
        statuses: [PaymentStatus.COMPLETED, PaymentStatus.DISPUTED],
      })
      .andWhere('(trans.note IS NULL OR trans.note NOT LIKE :forfeitMarker)', {
        forfeitMarker: '%[ESCROW_FORFEIT_RESOLVED]%',
      })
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
    if (property.status === ListingStatus.REJECTED) {
      throw new ConflictException(
        'Tin đăng BĐS này đang bị tạm gỡ hoặc không còn giao dịch.',
      );
    }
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
      const wasCancelled = existingDeal.dealStatus === DealStatus.CANCELLED;
      existingDeal.dealStatus = DealStatus.DEPOSIT_PAID;
      existingDeal.depositAmount = wasCancelled
        ? Number(dto.amount)
        : Number(existingDeal.depositAmount) + Number(dto.amount);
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

    // Đính kèm giao dịch ký quỹ mới nhất cho mỗi Deal để hiển thị trạng thái tranh chấp / hoàn cọc
    if (items.length > 0) {
      const propIds = [...new Set(items.map((d) => d.propertyId))];
      const txs = await this.transRepo.find({
        where: { propertyId: In(propIds) },
        order: { createdAt: 'DESC' },
      });
      const enriched = items.map((deal) => {
        const latestTx = txs.find(
          (tx) => tx.propertyId === deal.propertyId && tx.buyerId === deal.buyerId,
        );
        return {
          ...deal,
          latestTransaction: latestTx
            ? {
                id: latestTx.id,
                status: latestTx.status,
                receiptId: latestTx.receiptId,
                note: latestTx.note,
                amount: Number(latestTx.amount),
                method: latestTx.method,
                createdAt: latestTx.createdAt,
              }
            : null,
        };
      });
      return paginate(enriched, total, dto);
    }

    return paginate(items, total, dto);
  }

  /**
   * Xử lý 2 tình huống hủy cọc / tranh chấp từ phía Khách hàng hoặc Môi giới:
   * - buyer_cancel: Khách đổi ý không mua nữa (Điều 328 BLDS -> chờ Admin phân xử bồi thường cọc)
   * - buyer_dispute_agent: Khách khiếu nại môi giới không bán nữa / BĐS sai sự thật -> yêu cầu hoàn cọc 100%
   * - agent_cancel: Môi giới/Chủ nhà chủ động báo không bán BĐS nữa -> hoàn cọc 100% cho khách & chịu chế tài
   * - agent_report_buyer: Môi giới báo cáo khách bỏ cọc / không ký HĐ -> yêu cầu giải ngân bồi thường & mở lại tin
   */
  async requestCancelDeposit(
    dealId: string,
    userId: string,
    role: string,
    dto: CancelDepositRequestDto,
  ) {
    const deal = await this.dealRepo.findOne({
      where: { id: dealId },
      relations: ['property', 'buyer', 'agent'],
    });
    if (!deal) throw new NotFoundException('Không tìm thấy thương vụ đặt cọc');

    const isBuyer = deal.buyerId === userId;
    const isAgent = deal.agentId === userId;
    if (role !== UserRole.ADMIN && !isBuyer && !isAgent) {
      throw new ForbiddenException('Bạn không có quyền gửi yêu cầu trên thương vụ này');
    }

    if (deal.dealStatus === DealStatus.COMPLETED || deal.dealStatus === DealStatus.CANCELLED) {
      throw new BadRequestException('Thương vụ này đã hoàn tất hoặc đã hủy trước đó');
    }

    if (isBuyer && !isAgent && role !== UserRole.ADMIN) {
      if (dto.cancelType !== 'buyer_cancel' && dto.cancelType !== 'buyer_dispute_agent') {
        throw new BadRequestException('Loại yêu cầu không hợp lệ cho vai trò Khách hàng');
      }
    }
    if (isAgent && !isBuyer && role !== UserRole.ADMIN) {
      if (dto.cancelType !== 'agent_cancel' && dto.cancelType !== 'agent_report_buyer') {
        throw new BadRequestException('Loại yêu cầu không hợp lệ cho vai trò Môi giới');
      }
    }

    // Tìm giao dịch Escrow gần nhất của thương vụ này
    let transaction = await this.transRepo.findOne({
      where: { propertyId: deal.propertyId, buyerId: deal.buyerId },
      order: { createdAt: 'DESC' },
    });

    if (!transaction) {
      // Dự phòng nếu Deal được tạo thủ công chưa có Transaction
      transaction = this.transRepo.create({
        propertyId: deal.propertyId,
        buyerId: deal.buyerId,
        agentId: deal.agentId,
        buyerName: deal.buyer?.name || null,
        buyerPhone: deal.buyer?.phone || null,
        amount: Number(deal.depositAmount || 0),
        method: PaymentMethod.BANK,
        status: PaymentStatus.DISPUTED,
        receiptId: `REC_DSP_${Date.now()}`,
        note: '',
      });
    }

    const labelMap: Record<string, string> = {
      buyer_cancel: '[KHÁCH ĐỔI Ý HỦY MUA - ĐIỀU 328 BLDS]',
      buyer_dispute_agent: '[KHÁCH KHIẾU NẠI MÔI GIỚI HỦY BÁN / SAI CAM KẾT]',
      agent_cancel: '[MÔI GIỚI THÔNG BÁO KHÔNG BÁN NỮA - YÊU CẦU HOÀN CỌC KHÁCH]',
      agent_report_buyer: '[MÔI GIỚI BÁO CÁO KHÁCH BỎ CỌC / QUÁ HẠN KÝ HĐ]',
    };

    const tag = labelMap[dto.cancelType] || '[YÊU CẦU HỦY CỌC / TRANH CHẤP]';
    const timeStr = new Date().toLocaleString('vi-VN');

    // Đóng băng khoản cọc (DISPUTED) để Admin sàn kiểm tra & phân xử
    transaction.status = PaymentStatus.DISPUTED;
    transaction.note = `${transaction.note ? transaction.note + ' | ' : ''}${tag} (${timeStr}): ${dto.reason.trim()}`;
    const savedTx = await this.transRepo.save(transaction);

    const propTitle = deal.property?.title || 'Bất động sản';
    const amountStr = Number(transaction.amount || deal.depositAmount || 0).toLocaleString('vi-VN');

    // Gửi thông báo realtime đến đối phương & toàn bộ Admin sàn
    if (dto.cancelType === 'buyer_cancel') {
      await this.notifySafe(
        deal.agentId,
        'Khách hàng yêu cầu hủy cọc không mua nữa',
        `Khách hàng đã gửi yêu cầu hủy mua "${propTitle}" (cọc ${amountStr}đ). Lý do: ${dto.reason}. Khoản cọc đang được sàn đóng băng chờ Admin giải ngân bồi thường theo Điều 328 BLDS.`,
        NotificationType.WARNING,
        '/broker/deals',
      );
      await this.notifyAdmins(
        'Yêu cầu xử lý khách bỏ cọc (Escrow)',
        `Khách báo hủy mua "${propTitle}" (${amountStr}đ). Lý do: ${dto.reason}. Vào Quản lý giao dịch để phân xử.`,
      );
    } else if (dto.cancelType === 'buyer_dispute_agent') {
      await this.notifySafe(
        deal.agentId,
        'Khách hàng khiếu nại giao dịch đặt cọc',
        `Khách hàng đã khiếu nại giao dịch "${propTitle}" (${amountStr}đ): ${dto.reason}. Khoản cọc đã bị đóng băng chờ Admin thẩm định.`,
        NotificationType.WARNING,
        '/broker/deals',
      );
      await this.notifyAdmins(
        'Khiếu nại khẩn: Môi giới hủy bán / Sai cam kết',
        `Khách hàng khiếu nại "${propTitle}" (${amountStr}đ): ${dto.reason}. Vui lòng kiểm tra để hoàn cọc 100% & xử lý vi phạm.`,
      );
    } else if (dto.cancelType === 'agent_cancel') {
      await this.notifySafe(
        deal.buyerId,
        'Môi giới thông báo ngừng bán BĐS bạn đã đặt cọc',
        `Môi giới/Chủ nhà thông báo không tiếp tục bán "${propTitle}" (cọc ${amountStr}đ). Lý do: ${dto.reason}. Tiền cọc của bạn đang được sàn BDS Pro giữ an toàn 100% và chờ Admin hoàn trả kèm biên bản vi phạm.`,
        NotificationType.WARNING,
        '/client/deals',
      );
      await this.notifyAdmins(
        'Môi giới đơn phương hủy bán BĐS đã có cọc!',
        `Môi giới báo không bán nữa "${propTitle}" (${amountStr}đ). Lý do: ${dto.reason}. Cần xác nhận hoàn cọc 100% cho khách & xử lý tin đăng.`,
      );
    } else if (dto.cancelType === 'agent_report_buyer') {
      await this.notifySafe(
        deal.buyerId,
        'Môi giới báo cáo quá hạn / hủy giao dịch đặt cọc',
        `Môi giới đã báo cáo giao dịch "${propTitle}" (${amountStr}đ): ${dto.reason}. Vui lòng kiểm tra hoặc phản hồi trước khi Admin phân xử.`,
        NotificationType.WARNING,
        '/client/deals',
      );
      await this.notifyAdmins(
        'Môi giới báo cáo khách bỏ cọc (Escrow)',
        `Môi giới yêu cầu giải ngân bồi thường cọc "${propTitle}" (${amountStr}đ): ${dto.reason}.`,
      );
    }

    return {
      success: true,
      message:
        'Đã ghi nhận yêu cầu và đóng băng khoản cọc Escrow an toàn. Quản trị viên sàn BDS Pro sẽ xác minh và xử lý sớm nhất!',
      transaction: savedTx,
      deal,
    };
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

    const propTitle = transaction.property?.title || 'Bất động sản';
    const amountStr = Number(transaction.amount || 0).toLocaleString('vi-VN');
    const customReason = dto.reason?.trim();

    if (dto.action === 'payout') {
      // Giao dịch mua bán / thuê thành công
      transaction.status = PaymentStatus.COMPLETED;
      await this.dealRepo.update(
        { propertyId: transaction.propertyId, buyerId: transaction.buyerId },
        { dealStatus: DealStatus.COMPLETED, completedAt: new Date() },
      );
      await this.propRepo.update(
        { id: transaction.propertyId },
        { status: ListingStatus.SOLD },
      );
      transaction.note = `${transaction.note ? transaction.note + ' | ' : ''}[ESCROW_PAYOUT] Giải ngân thành công cho Môi giới${customReason ? `: ${customReason}` : ''}`;

      await this.notifySafe(
        transaction.buyerId,
        'Giao dịch đặt cọc đã hoàn tất',
        `Sàn BDS Pro đã xác nhận hoàn tất giao dịch "${propTitle}" (${amountStr}đ). Chúc mừng bạn!`,
        NotificationType.SUCCESS,
        '/client/deals',
      );
      await this.notifySafe(
        transaction.agentId,
        'Đã giải ngân tiền cọc Escrow',
        `Admin đã giải ngân khoản cọc ${amountStr}đ của "${propTitle}" vào tài khoản của bạn.`,
        NotificationType.SUCCESS,
        '/broker/deals',
      );
    } else if (dto.action === 'forfeit_to_agent') {
      // TÌNH HUỐNG 1: Khách hàng bỏ cọc (Lỗi bên mua - Điều 328 BLDS 2015)
      // -> Giải ngân tiền cọc bồi thường cho Môi giới/Chủ nhà, hủy Deal và MỞ LẠI TIN ĐĂNG (ACTIVE)
      transaction.status = PaymentStatus.COMPLETED;
      await this.dealRepo.update(
        { propertyId: transaction.propertyId, buyerId: transaction.buyerId },
        { dealStatus: DealStatus.CANCELLED },
      );
      await this.propRepo.update(
        { id: transaction.propertyId },
        { status: ListingStatus.ACTIVE },
      );
      transaction.note = `${transaction.note ? transaction.note + ' | ' : ''}[ESCROW_FORFEIT_RESOLVED] Khách hàng đơn phương hủy mua (Điều 328 BLDS): Giải ngân bồi thường cọc ${amountStr}đ cho bên bán & mở lại tin đăng${customReason ? ` — ${customReason}` : ''}`;

      await this.notifySafe(
        transaction.buyerId,
        'Quyết định xử lý hủy cọc (Điều 328 BLDS)',
        `Thương vụ "${propTitle}" đã hủy do bên mua đơn phương chấm dứt. Theo thỏa thuận đặt cọc, khoản cọc ${amountStr}đ được chuyển bồi thường cho bên bán.`,
        NotificationType.WARNING,
        '/client/deals',
      );
      await this.notifySafe(
        transaction.agentId,
        'Đã bồi thường tiền cọc & mở lại tin đăng',
        `Admin xác nhận khách hàng hủy mua "${propTitle}". Khoản cọc bồi thường ${amountStr}đ đã được giải ngân và tin đăng đã mở bán lại.`,
        NotificationType.SUCCESS,
        '/broker/deals',
      );
    } else if (dto.action === 'refund') {
      // Hoàn cọc 100% thỏa thuận hoặc lý do khách quan -> Hủy Deal & Mở lại tin đăng
      transaction.status = PaymentStatus.REFUNDED;
      await this.dealRepo.update(
        { propertyId: transaction.propertyId, buyerId: transaction.buyerId },
        { dealStatus: DealStatus.CANCELLED },
      );
      if (transaction.property?.status === ListingStatus.SOLD) {
        await this.propRepo.update({ id: transaction.propertyId }, { status: ListingStatus.ACTIVE });
      }
      transaction.note = `${transaction.note ? transaction.note + ' | ' : ''}[ESCROW_REFUNDED] Hoàn trả 100% tiền cọc (${amountStr}đ) cho Khách hàng${customReason ? `: ${customReason}` : ''}`;

      await this.notifySafe(
        transaction.buyerId,
        'Đã hoàn cọc 100% về tài khoản của bạn',
        `Sàn BDS Pro đã duyệt hoàn trả ${amountStr}đ tiền cọc cho "${propTitle}"${customReason ? `. Lý do: ${customReason}` : ''}.`,
        NotificationType.SUCCESS,
        '/client/deals',
      );
      await this.notifySafe(
        transaction.agentId,
        'Giao dịch đặt cọc đã hoàn tiền & hủy',
        `Admin đã duyệt hoàn cọc ${amountStr}đ cho khách đối với "${propTitle}". Tin đăng đã được mở lại.`,
        NotificationType.INFO,
        '/broker/deals',
      );
    } else if (dto.action === 'agent_breach_refund') {
      // TÌNH HUỐNG 2: Môi giới/Chủ nhà không bán nữa / Vi phạm cam kết (Điều 328 BLDS 2015)
      // -> Hoàn 100% cọc từ quỹ Escrow cho khách, hủy Deal, TẠM GỠ TIN ĐĂNG (REJECTED) & cảnh cáo vi phạm môi giới
      transaction.status = PaymentStatus.REFUNDED;
      await this.dealRepo.update(
        { propertyId: transaction.propertyId, buyerId: transaction.buyerId },
        { dealStatus: DealStatus.CANCELLED },
      );
      await this.propRepo.update(
        { id: transaction.propertyId },
        {
          status: ListingStatus.REJECTED,
          rejectReason: `Tin đăng bị tạm gỡ do môi giới/chủ nhà đơn phương hủy bán sau khi khách đã đặt cọc${customReason ? `: ${customReason}` : ''}`,
        },
      );
      transaction.note = `${transaction.note ? transaction.note + ' | ' : ''}[ESCROW_AGENT_BREACH] Môi giới/Chủ nhà đơn phương hủy bán: Hoàn cọc 100% (${amountStr}đ) cho Khách, tạm gỡ tin đăng & lập biên bản cảnh cáo vi phạm (căn cứ yêu cầu phạt cọc gấp đôi Điều 328 BLDS)${customReason ? ` — ${customReason}` : ''}`;

      await this.notifySafe(
        transaction.buyerId,
        'Hoàn cọc 100% & Biên bản vi phạm bên bán',
        `Sàn BDS Pro đã hoàn trả 100% tiền cọc (${amountStr}đ) cho "${propTitle}" do bên bán đơn phương hủy giao dịch, đồng thời tạm gỡ tin đăng vi phạm và lưu biên bản làm căn cứ bồi thường phạt cọc theo Điều 328 BLDS.`,
        NotificationType.SUCCESS,
        '/client/deals',
      );
      await this.notifySafe(
        transaction.agentId,
        'Cảnh cáo vi phạm cam kết đặt cọc!',
        `Tin đăng "${propTitle}" đã bị tạm gỡ do đơn phương hủy bán sau khi khách đã đặt cọc ${amountStr}đ. Sàn đã hoàn cọc 100% cho khách và ghi nhận vi phạm uy tín (bên bán chịu trách nhiệm phạt cọc theo Điều 328 BLDS).`,
        NotificationType.WARNING,
        '/broker/deals',
      );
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
      .andWhere('(trans.note IS NULL OR trans.note NOT LIKE :forfeitMarker)', {
        forfeitMarker: '%[ESCROW_FORFEIT_RESOLVED]%',
      })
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
