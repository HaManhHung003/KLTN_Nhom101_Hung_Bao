# 🛡️ QUY TRÌNH XỬ LÝ HỦY ĐẶT CỌC & PHÂN XỬ TRANH CHẤP KÝ QUỸ (ESCROW)

> **Hệ thống:** BDS Pro — Nền tảng Mua bán & Cho thuê Bất động sản đa nền tảng (Web & Mobile App)  
> **Cơ sở pháp lý:** Điều 328 Bộ luật Dân sự 2015 (về Đặt cọc) kết hợp Mô hình Ký quỹ Sàn (Escrow Service)  
> **Nhóm thực hiện:** Nhóm 101 — Hà Mạnh Hưng & Cao Văn Bảo  

---

## 1. Về mặt Nghiệp vụ & Pháp lý (Điều 328 Bộ luật Dân sự 2015 + Mô hình Ký quỹ Escrow)

Trong mọi giao dịch đặt cọc trên sàn **BDS Pro**, tiền cọc của người mua/thuê không chuyển thẳng ngay cho môi giới hay chủ nhà mà được tạm giữ an toàn trong **tài khoản Ký quỹ trung gian (Escrow)** của sàn cho đến khi hai bên hoàn tất ký kết hợp đồng công chứng hoặc có quyết định phân xử của Quản trị viên (Admin).

### 🔹 Tình huống A: Khách hàng đã đặt cọc nhưng KHÔNG MUA nữa

Chia thành **2 trường hợp** tùy vào nguyên nhân phát sinh:

1. **Khách tự ý đổi ý (Lỗi bên mua):**
   * **Cơ sở pháp lý:** Theo quy định về đặt cọc (Điều 328 Bộ luật Dân sự 2015), nếu bên đặt cọc từ chối việc giao kết, thực hiện hợp đồng thì **tài sản đặt cọc thuộc về bên nhận đặt cọc (khách mất tiền cọc)**, trừ trường hợp hai bên có thỏa thuận khác.
   * **Cách sàn BDS Pro xử lý:**
     * Khách hàng gửi yêu cầu hủy cọc (`buyer_cancel`) hoặc Môi giới báo cáo khách bỏ cọc/quá hạn ký hợp đồng (`agent_report_buyer`).
     * Khoản cọc được đóng băng (`disputed`) để Admin xác minh.
     * Admin xác nhận bên mua đơn phương hủy ➔ **Giải ngân tiền cọc bồi thường** (hoặc trừ % phí sàn theo quy định) sang cho bên bán/môi giới để bù thiệt hại giữ chỗ ➔ Hủy thương vụ (`cancelled`) ➔ **Tự động mở khóa lại tin đăng BĐS (`active`)** để bán cho khách hàng khác.

2. **Khách hủy vì BĐS có lỗi (sai diện tích, vướng quy hoạch, giấy tờ giả, không đúng mô tả):**
   * **Cơ sở pháp lý:** Khách hàng **không có lỗi**; lỗi thuộc về thông tin sai lệch hoặc tình trạng pháp lý không đúng cam kết của bên bán.
   * **Cách sàn BDS Pro xử lý:**
     * Khách hàng bấm **Khiếu nại / Yêu cầu hoàn cọc** (`buyer_dispute_agent`) kèm lý do và bằng chứng.
     * Hệ thống **đóng băng khoản cọc (`disputed`)** ngay lập tức (không giải ngân cho bên bán, không cho người khác đặt cọc trùng).
     * Admin thẩm định hồ sơ ➔ **Hoàn trả 100% tiền cọc về cho khách hàng (`refunded`)** và xử lý tin đăng/môi giới tùy mức độ sai phạm.

---

### 🔹 Tình huống B: Khách đã đặt cọc nhưng Môi giới / Chủ nhà KHÔNG BÁN nữa

* **Cơ sở pháp lý:** Theo **Điều 328 Bộ luật Dân sự 2015**, nếu bên nhận đặt cọc từ chối việc giao kết, thực hiện hợp đồng thì phải **trả lại cho bên đặt cọc 100% tài sản đặt cọc và một khoản tiền tương đương giá trị tài sản đặt cọc (phạt cọc gấp đôi)**, trừ trường hợp có thỏa thuận khác.
* **Lợi thế lớn của mô hình Ký quỹ Sàn (Escrow) trên BDS Pro:**
  1. **Khách không bao giờ bị "bùng cọc":** Vì tiền cọc đang nằm trong tài khoản Escrow của sàn giữ hộ (chưa chuyển cho môi giới/chủ nhà) ➔ Sàn lập tức **hoàn trả 100% tiền cọc về cho khách hàng (`refunded`)**.
  2. **Xử lý chế tài đối với Môi giới / Chủ nhà vi phạm:**
     * **Ghi nhận vi phạm & cảnh cáo chính thức:** Lưu vết vi phạm vào hồ sơ giao dịch, trừ điểm uy tín hoặc tạm khóa tài khoản môi giới tái phạm.
     * **Gỡ / ẩn tin đăng BĐS khỏi sàn (`rejected`):** Ngăn chặn hành vi môi giới/chủ nhà cố tình "lật kèo" hủy cọc để rao bán lại với giá cao hơn.
     * **Xuất Biên bản xác nhận vi phạm đặt cọc điện tử:** Hệ thống xuất biên bản có mã giao dịch `#REC_...` và dấu xác nhận của sàn làm căn cứ pháp lý để khách hàng yêu cầu bên bán bồi thường khoản phạt cọc tương đương (hoặc trích từ quỹ ký quỹ bảo đảm của môi giới nếu sàn có thu phí bảo chứng môi giới).

---

## 2. Ma trận Xử lý Trạng thái Hệ thống (State Transitions)

Khi xảy ra yêu cầu hủy cọc hoặc khiếu nại, hệ thống đi qua 2 bước rõ ràng:

### Bước 1: Đóng băng khoản cọc (`POST /api/v1/transactions/deals/:id/cancel-request`)

| Loại yêu cầu (`cancelType`) | Người gửi | Ý nghĩa nghiệp vụ | Trạng thái Transaction | Thông báo gửi tới |
| :--- | :--- | :--- | :---: | :--- |
| `buyer_cancel` | Khách hàng | Khách tự đổi ý không mua/thuê nữa | `disputed` (Đóng băng) | Môi giới + Toàn bộ Admin |
| `buyer_dispute_agent` | Khách hàng | Khiếu nại môi giới hủy bán hoặc BĐS sai sự thật/lỗi pháp lý | `disputed` (Đóng băng) | Môi giới + Toàn bộ Admin |
| `agent_cancel` | Môi giới | Môi giới/Chủ nhà chủ động báo ngừng bán BĐS | `disputed` (Đóng băng) | Khách hàng + Toàn bộ Admin |
| `agent_report_buyer` | Môi giới | Môi giới báo cáo khách bỏ cọc / quá hạn không ký hợp đồng | `disputed` (Đóng băng) | Khách hàng + Toàn bộ Admin |

> **Cơ chế chống đặt cọc trùng:** Trong suốt thời gian giao dịch đang ở trạng thái `disputed`, BĐS vẫn bị khóa đặt cọc để tránh người thứ 3 đặt cọc chồng chéo trước khi Admin có quyết định cuối cùng.

---

### Bước 2: Admin phân xử Escrow (`PATCH /api/v1/transactions/admin/:id/escrow-action`)

| Phương án (`action`) | Áp dụng cho trường hợp | Dòng tiền Escrow | Trạng thái `Transaction` | Trạng thái `Deal` | Trạng thái `Property` |
| :--- | :--- | :--- | :---: | :---: | :---: |
| `payout` | Giao dịch ký HĐ công chứng thành công | Giải ngân cho Môi giới | `completed` (`[ESCROW_PAYOUT]`) | `completed` | `sold` (Đã bán) |
| `forfeit_to_agent` | **Tình huống A1:** Khách đơn phương bỏ cọc (Điều 328 BLDS) | Giải ngân bồi thường cho Bên bán | `completed` (`[ESCROW_FORFEIT_RESOLVED]`) | `cancelled` | **`active` (Mở lại tin & mở khóa cọc)** |
| `refund` | **Tình huống A2 / Thỏa thuận:** Hoàn cọc 100% thỏa thuận hoặc lý do khách quan | Hoàn 100% về cho Khách | `refunded` (`[ESCROW_REFUNDED]`) | `cancelled` | **`active` (Mở lại tin)** |
| `agent_breach_refund` | **Tình huống B:** Môi giới / Chủ nhà hủy bán vi phạm cam kết | Hoàn 100% về cho Khách + Biên bản vi phạm phạt cọc | `refunded` (`[ESCROW_AGENT_BREACH]`) | `cancelled` | **`rejected` (Tạm gỡ tin đăng vi phạm)** |

---

## 3. Luồng tương tác trên Web & Mobile App

```mermaid
flowchart TD
    A[Khách đã đặt cọc thành công<br/>Transaction: completed · Deal: deposit_paid] --> B{Phát sinh hủy cọc / tranh chấp?}
    B -->|Không — Hai bên ký HĐ xong| C[Admin duyệt payout<br/>Deal: completed · Property: sold]
    B -->|Có — Khách hoặc Môi giới gửi yêu cầu| D[Đóng băng khoản cọc<br/>Transaction: disputed<br/>Gửi thông báo cho đối phương & Admin]
    D --> E{Admin xác minh & phân xử Escrow}
    E -->|Tình huống A1: Khách tự ý bỏ cọc| F[forfeit_to_agent<br/>Chuyển cọc bồi thường bên bán<br/>Deal: cancelled · Property: active]
    E -->|Tình huống A2 / Thỏa thuận| G[refund<br/>Hoàn 100% cọc cho khách<br/>Deal: cancelled · Property: active]
    E -->|Tình huống B: Môi giới hủy bán| H[agent_breach_refund<br/>Hoàn 100% cọc cho khách<br/>Deal: cancelled · Property: rejected<br/>Cảnh cáo môi giới + Xuất biên bản vi phạm]
```

### Các màn hình tương ứng trong dự án:
* **Web — Khách hàng & Môi giới:** [MyDealsView.tsx](file:///d:/KLTN_Nhom101_Hung_Bao/BDS_Pro_Frontend_Web/src/pages/shared/MyDealsView.tsx) (`/client/deals`, `/broker/deals`) — Nút **Hủy cọc / Khiếu nại** hoặc **Hủy bán / Báo bỏ cọc**.
* **Web — Quản trị viên (Admin):** [PaymentsView.tsx](file:///d:/KLTN_Nhom101_Hung_Bao/BDS_Pro_Frontend_Web/src/pages/shared/PaymentsView.tsx) (`/admin/transactions`) — Bộ lọc **⚠️ Cần phân xử**, Modal **Phân xử Ký quỹ Escrow (4 phương án)** và nút **In biên bản** có dấu xác nhận theo từng kết luận.
* **Mobile App (React Native / Expo):** [DealsScreen.tsx](file:///d:/KLTN_Nhom101_Hung_Bao/BDS_Pro_Frontend_App/src/screens/DealsScreen.tsx) (Tab **Ký quỹ**) — Hiển thị trạng thái đóng băng/hoàn cọc/bồi thường và Modal gửi yêu cầu hủy cọc/khiếu nại đồng bộ trực tiếp với Backend.
* **Backend API (NestJS):** [transactions.controller.ts](file:///d:/KLTN_Nhom101_Hung_Bao/BDS_Pro_Backend/src/modules/transactions/transactions.controller.ts) & [transactions.service.ts](file:///d:/KLTN_Nhom101_Hung_Bao/BDS_Pro_Backend/src/modules/transactions/transactions.service.ts).
