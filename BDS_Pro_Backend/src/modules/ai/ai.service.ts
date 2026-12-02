import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Property } from '@/modules/properties/entities/property.entity';
import {
  LegalStatus,
  ListingStatus,
  PropertyType,
  TransactionType,
  UserRole,
} from '@/common/enums';
import { AiChatRequestDto } from './dto/ai-chat.dto';

export interface AiPropertyDraft {
  title: string;
  description: string;
  type: PropertyType;
  transactionType: TransactionType;
  price: number;
  area: number;
  bedrooms: number;
  bathrooms: number;
  legalStatus: LegalStatus;
  address: string;
  district: string;
  city: string;
  latitude: number;
  longitude: number;
}

export interface AiChatResponse {
  reply: string;
  matchedProperties: Record<string, any>[];
  draftProperty: AiPropertyDraft | null;
  provider: 'gemini' | 'fallback';
  model: string;
  detectedLocationIntent?: boolean;
  needsLocationPermission?: boolean;
}

const DISTRICT_COORDS: Record<string, { city: string; lat: number; lng: number }> = {
  'Quận 1': { city: 'TP. Hồ Chí Minh', lat: 10.7756, lng: 106.7019 },
  'Quận 2': { city: 'TP. Hồ Chí Minh', lat: 10.7872, lng: 106.7498 },
  'Quận 3': { city: 'TP. Hồ Chí Minh', lat: 10.7844, lng: 106.6844 },
  'Quận 4': { city: 'TP. Hồ Chí Minh', lat: 10.7578, lng: 106.7013 },
  'Quận 5': { city: 'TP. Hồ Chí Minh', lat: 10.7540, lng: 106.6634 },
  'Quận 7': { city: 'TP. Hồ Chí Minh', lat: 10.7340, lng: 106.7218 },
  'Quận 8': { city: 'TP. Hồ Chí Minh', lat: 10.7241, lng: 106.6286 },
  'Quận 10': { city: 'TP. Hồ Chí Minh', lat: 10.7746, lng: 106.6679 },
  'Quận 11': { city: 'TP. Hồ Chí Minh', lat: 10.7626, lng: 106.6501 },
  'Quận 12': { city: 'TP. Hồ Chí Minh', lat: 10.8671, lng: 106.6413 },
  'Bình Thạnh': { city: 'TP. Hồ Chí Minh', lat: 10.8106, lng: 106.7091 },
  'Thành phố Thủ Đức': { city: 'TP. Hồ Chí Minh', lat: 10.8494, lng: 106.7537 },
  'Gò Vấp': { city: 'TP. Hồ Chí Minh', lat: 10.8387, lng: 106.6653 },
  'Tân Bình': { city: 'TP. Hồ Chí Minh', lat: 10.8015, lng: 106.6526 },
  'Tân Phú': { city: 'TP. Hồ Chí Minh', lat: 10.7901, lng: 106.6282 },
  'Bình Tân': { city: 'TP. Hồ Chí Minh', lat: 10.7652, lng: 106.6038 },
  'Huyện Bình Chánh': { city: 'TP. Hồ Chí Minh', lat: 10.6874, lng: 106.5939 },
  'Huyện Nhà Bè': { city: 'TP. Hồ Chí Minh', lat: 10.6953, lng: 106.7049 },
  'Ba Đình': { city: 'Hà Nội', lat: 21.0338, lng: 105.8142 },
  'Cầu Giấy': { city: 'Hà Nội', lat: 21.0362, lng: 105.7906 },
  'Đống Đa': { city: 'Hà Nội', lat: 21.0181, lng: 105.8299 },
  'Hoàn Kiếm': { city: 'Hà Nội', lat: 21.0288, lng: 105.8525 },
  'Tây Hồ': { city: 'Hà Nội', lat: 21.0686, lng: 105.8249 },
  'Thanh Xuân': { city: 'Hà Nội', lat: 20.9937, lng: 105.8048 },
  'Nam Từ Liêm': { city: 'Hà Nội', lat: 21.0174, lng: 105.7543 },
  'Gia Lâm': { city: 'Hà Nội', lat: 21.0199, lng: 105.9403 },
  'Hải Châu': { city: 'Đà Nẵng', lat: 16.0544, lng: 108.2022 },
  'Sơn Trà': { city: 'Đà Nẵng', lat: 16.0912, lng: 108.2485 },
  'Ngũ Hành Sơn': { city: 'Đà Nẵng', lat: 16.0025, lng: 108.2636 },
  'Thành phố Dĩ An': { city: 'Bình Dương', lat: 10.9068, lng: 106.7694 },
  'Thành phố Thuận An': { city: 'Bình Dương', lat: 10.9457, lng: 106.7003 },
  'Thành phố Thủ Dầu Một': { city: 'Bình Dương', lat: 10.9804, lng: 106.6519 },
  'Thành phố Biên Hòa': { city: 'Đồng Nai', lat: 10.9574, lng: 106.8427 },
  'Thành phố Vũng Tàu': { city: 'Bà Rịa - Vũng Tàu', lat: 10.3460, lng: 107.0843 },
};

const DISTRICT_ALIASES: { pattern: string; canonical: string }[] = [
  { pattern: 'thủ đức', canonical: 'Thành phố Thủ Đức' },
  { pattern: 'thu duc', canonical: 'Thành phố Thủ Đức' },
  { pattern: 'bình thạnh', canonical: 'Bình Thạnh' },
  { pattern: 'binh thanh', canonical: 'Bình Thạnh' },
  { pattern: 'gò vấp', canonical: 'Gò Vấp' },
  { pattern: 'go vap', canonical: 'Gò Vấp' },
  { pattern: 'tân bình', canonical: 'Tân Bình' },
  { pattern: 'tan binh', canonical: 'Tân Bình' },
  { pattern: 'tân phú', canonical: 'Tân Phú' },
  { pattern: 'tan phu', canonical: 'Tân Phú' },
  { pattern: 'bình tân', canonical: 'Bình Tân' },
  { pattern: 'binh tan', canonical: 'Bình Tân' },
  { pattern: 'bình chánh', canonical: 'Huyện Bình Chánh' },
  { pattern: 'nhà bè', canonical: 'Huyện Nhà Bè' },
  { pattern: 'quận 12', canonical: 'Quận 12' },
  { pattern: 'quận 11', canonical: 'Quận 11' },
  { pattern: 'quận 10', canonical: 'Quận 10' },
  { pattern: 'quận 8', canonical: 'Quận 8' },
  { pattern: 'quận 7', canonical: 'Quận 7' },
  { pattern: 'quận 5', canonical: 'Quận 5' },
  { pattern: 'quận 4', canonical: 'Quận 4' },
  { pattern: 'quận 3', canonical: 'Quận 3' },
  { pattern: 'quận 2', canonical: 'Quận 2' },
  { pattern: 'quận 1', canonical: 'Quận 1' },
  { pattern: 'q12', canonical: 'Quận 12' },
  { pattern: 'q10', canonical: 'Quận 10' },
  { pattern: 'q7', canonical: 'Quận 7' },
  { pattern: 'q3', canonical: 'Quận 3' },
  { pattern: 'q2', canonical: 'Quận 2' },
  { pattern: 'q1', canonical: 'Quận 1' },
  { pattern: 'ba đình', canonical: 'Ba Đình' },
  { pattern: 'cầu giấy', canonical: 'Cầu Giấy' },
  { pattern: 'đống đa', canonical: 'Đống Đa' },
  { pattern: 'hoàn kiếm', canonical: 'Hoàn Kiếm' },
  { pattern: 'tây hồ', canonical: 'Tây Hồ' },
  { pattern: 'thanh xuân', canonical: 'Thanh Xuân' },
  { pattern: 'nam từ liêm', canonical: 'Nam Từ Liêm' },
  { pattern: 'gia lâm', canonical: 'Gia Lâm' },
  { pattern: 'ocean park', canonical: 'Gia Lâm' },
  { pattern: 'hải châu', canonical: 'Hải Châu' },
  { pattern: 'sơn trà', canonical: 'Sơn Trà' },
  { pattern: 'ngũ hành sơn', canonical: 'Ngũ Hành Sơn' },
  { pattern: 'dĩ an', canonical: 'Thành phố Dĩ An' },
  { pattern: 'thuận an', canonical: 'Thành phố Thuận An' },
  { pattern: 'thủ dầu một', canonical: 'Thành phố Thủ Dầu Một' },
  { pattern: 'biên hòa', canonical: 'Thành phố Biên Hòa' },
  { pattern: 'vũng tàu', canonical: 'Thành phố Vũng Tàu' },
];

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    @InjectRepository(Property)
    private readonly propRepo: Repository<Property>,
    private readonly config: ConfigService,
  ) {}

  getStatus() {
    const apiKey = this.config.get<string>('ai.apiKey') || '';
    const model = this.config.get<string>('ai.model') || 'gemini-2.5-flash';
    return {
      configured: Boolean(apiKey.trim()),
      provider: apiKey.trim() ? 'gemini' : 'fallback',
      model: apiKey.trim() ? model : 'local-bds-engine',
    };
  }

  async chat(
    dto: AiChatRequestDto,
    userRole: UserRole | 'guest' = 'guest',
  ): Promise<AiChatResponse> {
    const message = dto.message.trim();
    const lower = message.toLowerCase();
    const canPublish = userRole === UserRole.AGENT || userRole === UserRole.ADMIN;

    // 1. Load real active properties from MySQL
    const rawProperties = await this.propRepo.find({
      where: { status: ListingStatus.ACTIVE },
      relations: ['media', 'owner'],
      order: { createdAt: 'DESC' },
      take: 80,
    });

    const normalizedAll = rawProperties.map((p) => this.serializeProperty(p, dto.userCoords));
    const isNearMe = this.detectNearMeIntent(lower);

    if (isNearMe && !dto.userCoords) {
      return {
        reply:
          '📍 **Tôi nhận thấy bạn muốn tìm BĐS gần vị trí hiện tại!**\n\n' +
          'Vui lòng nhấn nút **🎯 Bật định vị GPS** để chia sẻ tọa độ, tôi sẽ tính chính xác khoảng cách (km) tới từng BĐS đang có trên hệ thống.',
        matchedProperties: normalizedAll.slice(0, 3),
        draftProperty: null,
        provider: this.getStatus().provider as 'gemini' | 'fallback',
        model: this.getStatus().model,
        detectedLocationIntent: true,
        needsLocationPermission: true,
      };
    }

    // 2. Pre-filter top relevant properties for compact LLM context (saves tokens!)
    const isPublishIntent = this.detectPublishIntent(lower);
    const candidateProperties = this.rankRelevantProperties(normalizedAll, lower, dto.userCoords);

    // 3. If user asks to post listing without agent/admin role
    if (isPublishIntent && !canPublish) {
      return {
        reply:
          '🔐 Tính năng **đăng tin bất động sản tự động qua AI** chỉ dành cho tài khoản **Môi giới (Agent)** hoặc **Quản trị viên**.\n\n' +
          'Vui lòng đăng nhập bằng tài khoản Môi giới để tôi có thể tự động soạn tin, bóc tách giá/diện tích/địa chỉ và đăng bài giúp bạn!',
        matchedProperties: [],
        draftProperty: null,
        provider: this.getStatus().provider as 'gemini' | 'fallback',
        model: this.getStatus().model,
      };
    }

    // 4. Try Gemini API if configured
    const apiKey = (this.config.get<string>('ai.apiKey') || '').trim();
    const preferredModel = this.config.get<string>('ai.model') || 'gemini-2.5-flash';

    if (apiKey) {
      try {
        const geminiResult = await this.callGemini(
          apiKey,
          preferredModel,
          dto,
          userRole,
          canPublish,
          isPublishIntent,
          candidateProperties.slice(0, 10),
          normalizedAll,
        );
        if (geminiResult) {
          return geminiResult;
        }
      } catch (err: any) {
        this.logger.warn(`Gemini call failed, falling back to local DB engine: ${err?.message}`);
      }
    }

    // 5. Built-in Smart Fallback Engine (grounded 100% on real MySQL data)
    return this.buildFallbackReply(
      message,
      lower,
      canPublish,
      isPublishIntent,
      isNearMe,
      candidateProperties,
      normalizedAll,
      dto.userCoords,
    );
  }

  private async callGemini(
    apiKey: string,
    preferredModel: string,
    dto: AiChatRequestDto,
    userRole: UserRole | 'guest',
    canPublish: boolean,
    isPublishIntent: boolean,
    topCandidates: Record<string, any>[],
    allProperties: Record<string, any>[],
  ): Promise<AiChatResponse | null> {
    const modelsToTry = Array.from(new Set([preferredModel, 'gemini-2.5-flash', 'gemini-2.0-flash']));

    const compactCatalog = topCandidates.map((p) => ({
      id: p.id,
      title: p.title,
      type: p.type,
      transactionType: p.transactionType,
      price: p.price,
      priceLabel: this.formatVnd(p.price, p.transactionType),
      area: p.area,
      bedrooms: p.bedrooms,
      bathrooms: p.bathrooms,
      legalStatus: p.legalStatus,
      district: p.district,
      city: p.city,
      address: p.address,
      distanceKm: p.distanceKm ?? null,
    }));

    const roleLabel =
      userRole === UserRole.ADMIN
        ? 'Quản trị viên (Admin)'
        : userRole === UserRole.AGENT
        ? 'Môi giới BĐS (Agent)'
        : userRole === UserRole.BUYER
        ? 'Khách hàng (Người mua / thuê)'
        : 'Khách vãng lai';

    const systemInstruction = [
      'Bạn là Trợ lý AI chính thức của sàn bất động sản BDS Pro (Việt Nam). Trả lời tiếng Việt tự nhiên, súc tích, thân thiện và chính xác.',
      `Vai trò người dùng hiện tại: ${roleLabel}.`,
      `Tổng số tin BĐS đang hoạt động trong hệ thống: ${allProperties.length}.`,
      'NGUYÊN TẮC BẮT BUỘC:',
      '1. Chỉ tư vấn, trích dẫn hoặc so sánh BĐS dựa trên DANH SÁCH BĐS THẬT được cung cấp bên dưới. TUYỆT ĐỐI không bịa thêm dự án hay giá không có trong danh sách.',
      '2. Nếu khách hỏi vay ngân hàng, tính toán minh bạch (trả trước 30%, vay 70%, lãi suất tham khảo ~8-9%/năm).',
      '3. Nếu khách hỏi đặt cọc/pháp lý, giải thích rõ quy trình đặt cọc ký quỹ Escrow an toàn trên BDS Pro và sổ hồng/sổ đỏ.',
      canPublish
        ? '4. Người dùng LÀ MÔI GIỚI/ADMIN: Nếu người dùng yêu cầu đăng tin / tạo bài / soạn bài đăng BĐS (từ văn bản hoặc giọng nói), hãy điền đầy đủ đối tượng "draftProperty" với tiêu đề hấp dẫn, mô tả chuyên nghiệp, đúng enum (type: apartment|house|land|villa|office; transactionType: sale|rent; legalStatus: so_hong|so_do|hop_dong|cho_so; price bằng số VND; area bằng m2; tọa độ lat/lng hợp lệ theo khu vực Việt Nam) và mời môi giới kiểm tra thẻ xem trước rồi bấm Xác nhận đăng tin.'
        : '4. Người dùng KHÔNG phải môi giới nên trường "draftProperty" BẮT BUỘC phải là null.',
      '5. Luôn trả về DUY NHẤT JSON hợp lệ theo cấu trúc:',
      '{ "reply": string, "matchedPropertyIds": string[], "draftProperty": null | { "title": string, "description": string, "type": "apartment"|"house"|"land"|"villa"|"office", "transactionType": "sale"|"rent", "price": number, "area": number, "bedrooms": number, "bathrooms": number, "legalStatus": "so_hong"|"so_do"|"hop_dong"|"cho_so", "address": string, "district": string, "city": string, "latitude": number, "longitude": number } }',
      `6. Bối cảnh yêu cầu hiện tại có khả năng đăng bài: ${isPublishIntent ? 'CÓ' : 'KHÔNG'}.`,
      `DANH SÁCH BĐS THẬT TỪ CƠ SỞ DỮ LIỆU (tối đa 10 căn phù hợp nhất):\n${JSON.stringify(compactCatalog)}`,
    ].join('\n');

    const recentHistory = (dto.history || []).slice(-8).map((h) => ({
      role: h.role === 'model' ? 'model' : 'user',
      parts: [{ text: h.content }],
    }));

    const contents = [
      ...recentHistory,
      {
        role: 'user',
        parts: [
          {
            text: dto.userCoords
              ? `${dto.message}\n[Tọa độ GPS người dùng: ${dto.userCoords.lat.toFixed(5)}, ${dto.userCoords.lng.toFixed(5)}]`
              : dto.message,
          },
        ],
      },
    ];

    for (const model of modelsToTry) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents,
          generationConfig: {
            temperature: 0.35,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (response.status === 404) {
        continue;
      }

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`HTTP ${response.status}: ${errText.slice(0, 200)}`);
      }

      const data: any = await response.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) continue;

      const parsed = this.safeJsonParse(rawText);
      if (!parsed || typeof parsed.reply !== 'string') continue;

      const byId = new Map(allProperties.map((p) => [p.id, p]));
      const matchedIds: string[] = Array.isArray(parsed.matchedPropertyIds)
        ? parsed.matchedPropertyIds
        : [];
      const matchedProperties = matchedIds
        .map((id) => byId.get(id))
        .filter(Boolean) as Record<string, any>[];

      const draftProperty =
        canPublish && parsed.draftProperty
          ? this.sanitizeDraft(parsed.draftProperty, dto.message)
          : null;

      return {
        reply: parsed.reply,
        matchedProperties:
          matchedProperties.length > 0
            ? matchedProperties
            : draftProperty
            ? []
            : topCandidates.slice(0, 3),
        draftProperty,
        provider: 'gemini',
        model,
      };
    }

    return null;
  }

  private buildFallbackReply(
    raw: string,
    lower: string,
    canPublish: boolean,
    isPublishIntent: boolean,
    isNearMe: boolean,
    candidates: Record<string, any>[],
    allProperties: Record<string, any>[],
    userCoords?: { lat: number; lng: number },
  ): AiChatResponse {
    // 1. Broker AI Listing Draft (works seamlessly even before GEMINI_API_KEY is added!)
    if (canPublish && isPublishIntent) {
      const draft = this.extractDraftFromVietnameseText(raw, userCoords);
      const priceText = this.formatVnd(draft.price, draft.transactionType);
      return {
        reply:
          `📝 **Tôi đã tự động soạn xong bản nháp tin đăng cho bạn!**\n\n` +
          `• **Tiêu đề**: ${draft.title}\n` +
          `• **Loại**: ${draft.transactionType === 'rent' ? 'Cho thuê' : 'Bán'} · ${this.typeLabel(draft.type)}\n` +
          `• **Giá**: ${priceText} · **Diện tích**: ${draft.area} m²\n` +
          `• **Khu vực**: ${draft.district}, ${draft.city}\n` +
          `• **Pháp lý**: ${this.legalLabel(draft.legalStatus)}\n\n` +
          `👉 Bạn có thể **chỉnh sửa nhanh, tải ảnh/video đính kèm** ngay trên thẻ xem trước bên dưới rồi bấm **"Xác nhận đăng tin"**!`,
        matchedProperties: [],
        draftProperty: draft,
        provider: 'fallback',
        model: 'local-bds-engine',
      };
    }

    // 2. Near-me GPS query
    if (isNearMe && userCoords) {
      const nearest = candidates.slice(0, 4);
      if (nearest.length > 0) {
        const listLines = nearest
          .map(
            (p, idx) =>
              `${idx + 1}. **${p.title}** (${p.district}) — ${this.formatVnd(p.price, p.transactionType)}${
                p.distanceKm != null ? ` · cách ~${p.distanceKm.toFixed(1)} km` : ''
              }`,
          )
          .join('\n');
        return {
          reply:
            `📍 **Dựa trên vị trí GPS của bạn**, tôi tìm thấy **${nearest.length} bất động sản gần nhất** đang mở trên hệ thống:\n\n${listLines}\n\nBạn có thể nhấn vào thẻ BĐS bên dưới để xem chi tiết, bản đồ và đặt lịch xem nhà!`,
          matchedProperties: nearest,
          draftProperty: null,
          provider: 'fallback',
          model: 'local-bds-engine',
          detectedLocationIntent: true,
        };
      }
    }

    // 3. Mortgage / Loan advice
    if (lower.includes('vay') || lower.includes('ngân hàng') || lower.includes('lãi suất') || lower.includes('trả góp')) {
      const priceConstraint = this.parsePrice(lower);
      const samplePrice = priceConstraint.value || 3_000_000_000;
      const loan = samplePrice * 0.7;
      const monthlyRate = 0.085 / 12;
      const months = 240; // 20 years
      const monthlyPayment =
        (loan * monthlyRate * Math.pow(1 + monthlyRate, months)) /
        (Math.pow(1 + monthlyRate, months) - 1);

      return {
        reply:
          `🏦 **Tư vấn tài chính & ước tính vay mua nhà (BDS Pro)**:\n\n` +
          `• **Giá trị BĐS tham khảo**: ${this.formatVnd(samplePrice, 'sale')}\n` +
          `• **Vốn tự có (30%)**: ${this.formatVnd(samplePrice * 0.3, 'sale')}\n` +
          `• **Hạn mức vay (70%)**: ${this.formatVnd(loan, 'sale')}\n` +
          `• **Kỳ hạn 20 năm · Lãi suất ước tính 8.5%/năm**: Góp khoảng **${Math.round(monthlyPayment / 1_000_000)} triệu/tháng**.\n\n` +
          `Dưới đây là một số căn hộ/nhà phù hợp ngân sách để bạn tham khảo:`,
        matchedProperties: candidates.slice(0, 3),
        draftProperty: null,
        provider: 'fallback',
        model: 'local-bds-engine',
      };
    }

    // 4. Legal & Escrow advice
    if (lower.includes('pháp lý') || lower.includes('sổ hồng') || lower.includes('sổ đỏ') || lower.includes('escrow') || lower.includes('đặt cọc')) {
      const legalProps = candidates.filter((p) => p.legalStatus === 'so_hong' || p.legalStatus === 'so_do');
      return {
        reply:
          `📋 **Hướng dẫn pháp lý & Đặt cọc an toàn (BDS Pro Escrow)**:\n\n` +
          `1. **Sổ hồng / Sổ đỏ riêng**: Ưu tiên chọn các tin đã xác minh pháp lý để sang tên công chứng nhanh.\n` +
          `2. **Đặt cọc ký quỹ Escrow**: Tiền cọc được sàn BDS Pro giữ trung gian an toàn, chỉ giải ngân khi hai bên hoàn tất ký công chứng bàn giao.\n` +
          `3. **Kiểm tra quy hoạch**: Xem tọa độ thực tế ngay trên bản đồ chi tiết của từng tin đăng.\n\n` +
          `Hiện hệ thống có **${legalProps.length} BĐS sẵn sổ hồng/sổ đỏ** tiêu biểu bên dưới:`,
        matchedProperties: (legalProps.length > 0 ? legalProps : candidates).slice(0, 3),
        draftProperty: null,
        provider: 'fallback',
        model: 'local-bds-engine',
      };
    }

    // 5. Compare properties
    if (lower.includes('so sánh') && candidates.length >= 2) {
      const [a, b] = candidates;
      const ppmA = a.area > 0 ? Math.round(a.price / a.area / 1_000_000) : 0;
      const ppmB = b.area > 0 ? Math.round(b.price / b.area / 1_000_000) : 0;
      return {
        reply:
          `⚖️ **So sánh nhanh 2 BĐS nổi bật từ dữ liệu hệ thống**:\n\n` +
          `**1. ${a.title}**\n` +
          `• Giá: ${this.formatVnd(a.price, a.transactionType)} (${a.area} m²${ppmA ? ` · ~${ppmA} tr/m²` : ''})\n` +
          `• Vị trí: ${a.district}, ${a.city} · Pháp lý: ${this.legalLabel(a.legalStatus)}\n\n` +
          `**2. ${b.title}**\n` +
          `• Giá: ${this.formatVnd(b.price, b.transactionType)} (${b.area} m²${ppmB ? ` · ~${ppmB} tr/m²` : ''})\n` +
          `• Vị trí: ${b.district}, ${b.city} · Pháp lý: ${this.legalLabel(b.legalStatus)}\n\n` +
          `💡 Bạn muốn tôi tư vấn sâu hơn về phương án nào?`,
        matchedProperties: [a, b],
        draftProperty: null,
        provider: 'fallback',
        model: 'local-bds-engine',
      };
    }

    // 6. Broker price valuation / market insight
    if (lower.includes('định giá') || lower.includes('giá trung bình') || lower.includes('gợi ý giá')) {
      const saleCandidates = candidates.filter((p) => p.transactionType === 'sale' && p.area > 0 && p.price > 0);
      const avgPpm =
        saleCandidates.length > 0
          ? Math.round(
              saleCandidates.reduce((sum, p) => sum + p.price / p.area, 0) /
                saleCandidates.length /
                1_000_000,
            )
          : 55;
      return {
        reply:
          `📊 **Phân tích giá tham khảo từ dữ liệu thật BDS Pro**:\n\n` +
          `• Dựa trên **${saleCandidates.length || candidates.length} bất động sản** cùng nhóm khu vực/loại hình trên sàn:\n` +
          `• Đơn giá bán trung bình hiện tại khoảng **~${avgPpm} triệu/m²**.\n` +
          `• Mẹo đăng bài nhanh chốt: Đặt giá cạnh tranh trong biên độ ±5% và đính kèm ảnh thật rõ nét + sổ hồng.\n\n` +
          `Bạn có thể nói *"Đăng bán căn hộ..."* để tôi soạn ngay bài đăng giúp bạn!`,
        matchedProperties: candidates.slice(0, 3),
        draftProperty: null,
        provider: 'fallback',
        model: 'local-bds-engine',
      };
    }

    // 7. General property search from real DB
    const top = candidates.slice(0, 4);
    if (top.length > 0) {
      const summary = top
        .map(
          (p, i) =>
            `${i + 1}. **${p.title}** — ${this.formatVnd(p.price, p.transactionType)} · ${p.area} m² (${p.district})`,
        )
        .join('\n');

      return {
        reply:
          `✨ Dựa trên yêu cầu *"${raw}"*, tôi đã tra cứu dữ liệu thật trên **BDS Pro** (${allProperties.length} tin đang mở) và chọn ra **${top.length} BĐS phù hợp nhất**:\n\n${summary}\n\n` +
          (canPublish
            ? `💡 *Mẹo cho Môi giới*: Bạn có thể nói hoặc gõ *"Đăng bán căn hộ 2PN 75m² Bình Thạnh 4.8 tỷ sổ hồng"* để AI tự tạo tin đăng!`
            : `Bạn muốn xem chi tiết, so sánh giá hay tính khoản vay cho căn nào?`),
        matchedProperties: top,
        draftProperty: null,
        provider: 'fallback',
        model: 'local-bds-engine',
      };
    }

    return {
      reply:
        `Hiện chưa có tin đăng nào khớp hoàn toàn với *"${raw}"* trên hệ thống. Bạn thử mở rộng khu vực hoặc tầm giá để tôi tìm thêm các lựa chọn gần nhất nhé!`,
      matchedProperties: allProperties.slice(0, 3),
      draftProperty: null,
      provider: 'fallback',
      model: 'local-bds-engine',
    };
  }

  private detectNearMeIntent(lower: string): boolean {
    return (
      lower.includes('gần tôi') ||
      lower.includes('gần đây') ||
      lower.includes('quanh đây') ||
      lower.includes('quanh tôi') ||
      lower.includes('gần nhất') ||
      lower.includes('bán kính') ||
      lower.includes('xung quanh')
    );
  }

  private detectPublishIntent(lower: string): boolean {
    return (
      lower.includes('đăng bài') ||
      lower.includes('đăng tin') ||
      lower.includes('tạo tin') ||
      lower.includes('soạn tin') ||
      lower.includes('tạo bài') ||
      lower.includes('rao bán') ||
      lower.includes('đăng bán') ||
      lower.includes('đăng cho thuê') ||
      lower.includes('đăng căn') ||
      lower.includes('đăng nhà') ||
      lower.includes('đăng đất') ||
      lower.includes('đăng biệt thự')
    );
  }

  private rankRelevantProperties(
    all: Record<string, any>[],
    lower: string,
    userCoords?: { lat: number; lng: number },
  ): Record<string, any>[] {
    let list = [...all];

    // Filter by transaction type
    if (lower.includes('thuê') || lower.includes('cho thuê') || lower.includes('/tháng')) {
      const rentOnly = list.filter((p) => p.transactionType === TransactionType.RENT);
      if (rentOnly.length > 0) list = rentOnly;
    } else if (lower.includes('mua') || lower.includes('bán')) {
      const saleOnly = list.filter((p) => p.transactionType === TransactionType.SALE);
      if (saleOnly.length > 0) list = saleOnly;
    }

    // Filter by property type
    if (lower.includes('căn hộ') || lower.includes('chung cư')) {
      const sub = list.filter((p) => p.type === PropertyType.APARTMENT);
      if (sub.length > 0) list = sub;
    } else if (lower.includes('biệt thự') || lower.includes('villa')) {
      const sub = list.filter((p) => p.type === PropertyType.VILLA);
      if (sub.length > 0) list = sub;
    } else if (lower.includes('đất')) {
      const sub = list.filter((p) => p.type === PropertyType.LAND);
      if (sub.length > 0) list = sub;
    } else if (lower.includes('văn phòng') || lower.includes('office')) {
      const sub = list.filter((p) => p.type === PropertyType.OFFICE);
      if (sub.length > 0) list = sub;
    } else if (lower.includes('nhà phố') || lower.includes('nhà riêng') || lower.includes('nhà mặt tiền')) {
      const sub = list.filter((p) => p.type === PropertyType.HOUSE);
      if (sub.length > 0) list = sub;
    }

    // Filter by district / city
    const matchedDistricts = DISTRICT_ALIASES.filter((d) => lower.includes(d.pattern)).map(
      (d) => d.canonical.toLowerCase(),
    );
    if (matchedDistricts.length > 0) {
      const sub = list.filter((p) =>
        matchedDistricts.some(
          (d) =>
            (p.district || '').toLowerCase().includes(d) ||
            (p.address || '').toLowerCase().includes(d),
        ),
      );
      if (sub.length > 0) list = sub;
    } else if (lower.includes('hà nội')) {
      const sub = list.filter((p) => (p.city || '').toLowerCase().includes('hà nội'));
      if (sub.length > 0) list = sub;
    } else if (lower.includes('đà nẵng')) {
      const sub = list.filter((p) => (p.city || '').toLowerCase().includes('đà nẵng'));
      if (sub.length > 0) list = sub;
    } else if (lower.includes('bình dương')) {
      const sub = list.filter((p) => (p.city || '').toLowerCase().includes('bình dương'));
      if (sub.length > 0) list = sub;
    }

    // Filter by max price
    const price = this.parsePrice(lower);
    if (price.value) {
      const maxBudget = price.value * 1.15;
      const sub = list.filter((p) => Number(p.price) > 0 && Number(p.price) <= maxBudget);
      if (sub.length > 0) list = sub;
    }

    // Filter by bedrooms
    const bedMatch = lower.match(/(\d+)\s*(?:pn|phòng ngủ)/);
    if (bedMatch) {
      const beds = parseInt(bedMatch[1], 10);
      const sub = list.filter((p) => Number(p.bedrooms) >= beds);
      if (sub.length > 0) list = sub;
    }

    // Sort by GPS distance if near-me intent
    if (userCoords && this.detectNearMeIntent(lower)) {
      list.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
    }

    return list;
  }

  private extractDraftFromVietnameseText(
    raw: string,
    userCoords?: { lat: number; lng: number },
  ): AiPropertyDraft {
    const lower = raw.toLowerCase();

    const transactionType: TransactionType =
      lower.includes('cho thuê') || lower.includes('thuê') || lower.includes('/tháng')
        ? TransactionType.RENT
        : TransactionType.SALE;

    let type: PropertyType = PropertyType.APARTMENT;
    if (lower.includes('biệt thự') || lower.includes('villa')) type = PropertyType.VILLA;
    else if (lower.includes('đất nền') || lower.includes('đất thổ cư') || lower.includes('lô đất') || lower.includes('đất'))
      type = PropertyType.LAND;
    else if (lower.includes('văn phòng') || lower.includes('shophouse') || lower.includes('mặt bằng'))
      type = PropertyType.OFFICE;
    else if (lower.includes('nhà phố') || lower.includes('nhà riêng') || lower.includes('nhà mặt tiền') || lower.includes('nhà'))
      type = PropertyType.HOUSE;

    const parsedPrice = this.parsePrice(lower);
    const price =
      parsedPrice.value ||
      (transactionType === TransactionType.RENT ? 15_000_000 : 3_500_000_000);

    const areaMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:m2|m²|mét vuông|m\b)/);
    const area = areaMatch ? parseFloat(areaMatch[1].replace(',', '.')) : type === PropertyType.HOUSE ? 80 : 70;

    const bedMatch = lower.match(/(\d+)\s*(?:pn|phòng ngủ|ngủ)/);
    const bedrooms = bedMatch ? parseInt(bedMatch[1], 10) : type === PropertyType.LAND ? 0 : 2;

    const bathMatch = lower.match(/(\d+)\s*(?:wc|toilet|phòng tắm|nhà vệ sinh)/);
    const bathrooms = bathMatch ? parseInt(bathMatch[1], 10) : type === PropertyType.LAND ? 0 : Math.max(1, bedrooms);

    let legalStatus: LegalStatus = LegalStatus.SO_HONG;
    if (lower.includes('sổ đỏ')) legalStatus = LegalStatus.SO_DO;
    else if (lower.includes('hợp đồng')) legalStatus = LegalStatus.HOP_DONG;
    else if (lower.includes('chờ sổ')) legalStatus = LegalStatus.CHO_SO;

    // Detect District & City
    let district = 'Quận 1';
    let city = 'TP. Hồ Chí Minh';
    let latitude = userCoords?.lat || 10.7769;
    let longitude = userCoords?.lng || 106.7009;

    const aliasHit = DISTRICT_ALIASES.find((d) => lower.includes(d.pattern));
    if (aliasHit && DISTRICT_COORDS[aliasHit.canonical]) {
      district = aliasHit.canonical;
      const meta = DISTRICT_COORDS[district];
      city = meta.city;
      latitude = meta.lat;
      longitude = meta.lng;
    } else if (lower.includes('hà nội')) {
      city = 'Hà Nội';
      district = 'Cầu Giấy';
      latitude = 21.0362;
      longitude = 105.7906;
    } else if (lower.includes('đà nẵng')) {
      city = 'Đà Nẵng';
      district = 'Hải Châu';
      latitude = 16.0544;
      longitude = 108.2022;
    } else if (lower.includes('bình dương')) {
      city = 'Bình Dương';
      district = 'Thành phố Dĩ An';
      latitude = 10.9068;
      longitude = 106.7694;
    }

    // Extract optional street/project after "tại" or "ở" or "đường"
    const addrMatch = raw.match(/(?:tại|đường|dự án)\s+([^,.;\n]{4,80})/i);
    const streetPart = addrMatch ? addrMatch[1].trim() : '';
    const address = streetPart
      ? `${streetPart}, ${district}, ${city}`
      : `${district}, ${city}`;

    const actionWord = transactionType === TransactionType.RENT ? 'Cho thuê' : 'Bán';
    const typeName = this.typeLabel(type);
    const bedPart = bedrooms > 0 ? ` ${bedrooms}PN` : '';
    const title = `${actionWord} ${typeName}${bedPart} ${area}m² tại ${streetPart || district} - ${this.legalLabel(legalStatus)}`;

    const description =
      `${actionWord} ${typeName.toLowerCase()} vị trí đẹp tại ${address}.\n` +
      `• Diện tích: ${area} m²${bedrooms > 0 ? ` — Thiết kế ${bedrooms} phòng ngủ, ${bathrooms} WC` : ''}.\n` +
      `• Giá ${transactionType === TransactionType.RENT ? 'thuê' : 'bán'}: ${this.formatVnd(price, transactionType)}.\n` +
      `• Pháp lý: ${this.legalLabel(legalStatus)}, giao dịch minh bạch và hỗ trợ xem nhà trực tiếp.\n` +
      `• Thông tin bổ sung từ môi giới: ${raw}`;

    return {
      title: title.slice(0, 250),
      description,
      type,
      transactionType,
      price,
      area,
      bedrooms,
      bathrooms,
      legalStatus,
      address: address.slice(0, 480),
      district,
      city,
      latitude: Number(latitude.toFixed(6)),
      longitude: Number(longitude.toFixed(6)),
    };
  }

  private sanitizeDraft(rawDraft: any, fallbackPrompt: string): AiPropertyDraft {
    const fallback = this.extractDraftFromVietnameseText(fallbackPrompt);
    const validTypes = Object.values(PropertyType);
    const validTrans = Object.values(TransactionType);
    const validLegal = Object.values(LegalStatus);

    const district =
      typeof rawDraft.district === 'string' && rawDraft.district.trim()
        ? rawDraft.district.trim()
        : fallback.district;
    const coords = DISTRICT_COORDS[district];

    const lat = Number(rawDraft.latitude);
    const lng = Number(rawDraft.longitude);
    const hasValidLatLng =
      Number.isFinite(lat) && Number.isFinite(lng) && lat >= 8 && lat <= 24 && lng >= 102 && lng <= 110;

    return {
      title: (typeof rawDraft.title === 'string' && rawDraft.title.trim()) || fallback.title,
      description:
        (typeof rawDraft.description === 'string' && rawDraft.description.trim()) ||
        fallback.description,
      type: validTypes.includes(rawDraft.type) ? rawDraft.type : fallback.type,
      transactionType: validTrans.includes(rawDraft.transactionType)
        ? rawDraft.transactionType
        : fallback.transactionType,
      price: Number(rawDraft.price) > 0 ? Number(rawDraft.price) : fallback.price,
      area: Number(rawDraft.area) > 0 ? Number(rawDraft.area) : fallback.area,
      bedrooms: Number.isFinite(Number(rawDraft.bedrooms))
        ? Math.max(0, Math.round(Number(rawDraft.bedrooms)))
        : fallback.bedrooms,
      bathrooms: Number.isFinite(Number(rawDraft.bathrooms))
        ? Math.max(0, Math.round(Number(rawDraft.bathrooms)))
        : fallback.bathrooms,
      legalStatus: validLegal.includes(rawDraft.legalStatus)
        ? rawDraft.legalStatus
        : fallback.legalStatus,
      address: (typeof rawDraft.address === 'string' && rawDraft.address.trim()) || fallback.address,
      district,
      city:
        (typeof rawDraft.city === 'string' && rawDraft.city.trim()) ||
        coords?.city ||
        fallback.city,
      latitude: hasValidLatLng ? Number(lat.toFixed(6)) : coords?.lat ?? fallback.latitude,
      longitude: hasValidLatLng ? Number(lng.toFixed(6)) : coords?.lng ?? fallback.longitude,
    };
  }

  private parsePrice(lower: string): { value?: number } {
    const decTy = lower.match(/(\d+)[,.](\d+)\s*tỷ/);
    if (decTy) return { value: Math.round(parseFloat(`${decTy[1]}.${decTy[2]}`) * 1_000_000_000) };

    const tySub = lower.match(/(\d+)\s*tỷ\s*(\d+)/);
    if (tySub) return { value: Math.round(parseFloat(`${tySub[1]}.${tySub[2]}`) * 1_000_000_000) };

    const intTy = lower.match(/(\d+)\s*tỷ/);
    if (intTy) return { value: parseInt(intTy[1], 10) * 1_000_000_000 };

    const decTr = lower.match(/(\d+)[,.](\d+)\s*(?:triệu|tr\b)/);
    if (decTr) return { value: Math.round(parseFloat(`${decTr[1]}.${decTr[2]}`) * 1_000_000) };

    const intTr = lower.match(/(\d+)\s*(?:triệu|tr\b)/);
    if (intTr) return { value: parseInt(intTr[1], 10) * 1_000_000 };

    return {};
  }

  private serializeProperty(
    p: Property,
    userCoords?: { lat: number; lng: number },
  ): Record<string, any> {
    const lat = Number(p.latitude) || 0;
    const lng = Number(p.longitude) || 0;
    const distanceKm =
      userCoords && lat && lng
        ? this.haversineKm(userCoords.lat, userCoords.lng, lat, lng)
        : undefined;

    const images = (p.media || [])
      .slice()
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map((m) => m.url)
      .filter(Boolean);

    return {
      id: p.id,
      title: p.title,
      type: p.type,
      transactionType: p.transactionType,
      price: Number(p.price) || 0,
      area: Number(p.area) || 0,
      legalStatus: p.legalStatus,
      address: p.address,
      district: p.district,
      city: p.city,
      latitude: lat,
      longitude: lng,
      amenities: p.amenities || [],
      status: p.status,
      description: p.description,
      bedrooms: p.bedrooms ?? 0,
      bathrooms: p.bathrooms ?? 0,
      views: p.viewCount ?? 0,
      favorites: p.favoriteCount ?? 0,
      images,
      ownerId: p.ownerId,
      agentName: p.owner?.name || 'Môi giới BDS Pro',
      agentAvatar: p.owner?.avatar || '',
      agentPhone: p.owner?.phone || '',
      createdAt: p.createdAt,
      distanceKm,
    };
  }

  private haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  private formatVnd(price: number, txType: string): string {
    if (txType === 'rent') {
      return `${(price / 1_000_000).toFixed(price % 1_000_000 === 0 ? 0 : 1)} triệu/tháng`;
    }
    if (price >= 1_000_000_000) {
      const ty = price / 1_000_000_000;
      return `${Number.isInteger(ty) ? ty : ty.toFixed(2).replace(/\.?0+$/, '')} tỷ`;
    }
    return `${Math.round(price / 1_000_000)} triệu`;
  }

  private typeLabel(type: PropertyType): string {
    const map: Record<PropertyType, string> = {
      [PropertyType.APARTMENT]: 'Căn hộ',
      [PropertyType.HOUSE]: 'Nhà phố',
      [PropertyType.LAND]: 'Đất nền',
      [PropertyType.VILLA]: 'Biệt thự',
      [PropertyType.OFFICE]: 'Văn phòng',
    };
    return map[type] || 'Bất động sản';
  }

  private legalLabel(status: LegalStatus): string {
    const map: Record<LegalStatus, string> = {
      [LegalStatus.SO_HONG]: 'Sổ hồng riêng',
      [LegalStatus.SO_DO]: 'Sổ đỏ chính chủ',
      [LegalStatus.HOP_DONG]: 'Hợp đồng mua bán',
      [LegalStatus.CHO_SO]: 'Đang chờ sổ',
    };
    return map[status] || 'Pháp lý rõ ràng';
  }

  private safeJsonParse(raw: string): any {
    try {
      return JSON.parse(raw);
    } catch {
      const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      try {
        return JSON.parse(cleaned);
      } catch {
        return null;
      }
    }
  }
}
