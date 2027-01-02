# Đảo Toán Học 3D — Trò chơi Học & Ôn Từ Vựng Toán Tiếng Anh Tiểu Học

Web app trò chơi giáo dục 3D tương tác giúp học sinh Tiểu học (Lớp 1–2) và sinh viên Sư phạm Tiểu học học, phát âm và ghi nhớ toàn bộ từ vựng, mẫu câu giao tiếp toán học bằng tiếng Anh theo tài liệu *Dạy Toán bằng tiếng Anh ở Tiểu học - 1* (TS. Nguyễn Phương Thảo, ĐH An Giang), đã áp dụng đầy đủ bản hiệu đính học thuật và phân tách chuẩn Chương trình GDPT 2018.

## Tính năng nổi bật

- **Không gian 3D phong cách Genshin Impact (Stylized-Realistic Natlan):** Địa hình 7 đảo nổi vách đá trầm tích đất nung pha vân xanh ngọc lam bằng Triplanar Terrain Blending Shader, thảm cỏ xanh ngọc–vàng nắng cùng lối mòn đất, vật liệu PBR tự sinh (Albedo + Normal + Roughness), cầu gỗ vòm có đèn lồng phát sáng, kính khúc xạ vật lý (`MeshPhysicalMaterial`), ánh sáng HDRI bầu trời xanh tạo bóng đổ xanh thiên thanh, sương mù thung lũng khí quyển, viễn cảnh cao nguyên mở và hậu kỳ Selective Bloom + Color Grading. Hỗ trợ nút chuyển **Đồ họa: Genshin (Cao) / Tiêu chuẩn (Nhẹ)** giữ vững 60 FPS (< 70 draw calls), tự động giải phóng bộ nhớ GPU (`dispose()`) và tôn trọng `prefers-reduced-motion`.
- **Chuẩn học thuật & Sư phạm:**
  - Hiệu đính chuẩn các thuật ngữ: `Circle`, `Difference = Hiệu`, `9 divided by 3 equals 3`, `According to`.
  - Bộ lọc 3 phạm vi: **Lớp 1**, **Lớp 2 chuẩn CT GDPT 2018**, và **Mở rộng (Phiếu bài tập & Lớp 3: one half, one third, one fourth, perimeter)**.
  - Nút chuyển đổi nhất quán chuẩn chính tả **Anh–Mỹ** (`centimeter, meter, liter`) ↔ **Anh–Anh** (`centimetre, metre, litre`).
- **Học thực chất:** Phát âm tự động qua Web Speech API, hiệu ứng âm thanh Web Audio nhẹ nhàng, phản hồi giải thích hướng nhiệm vụ (Task-level Feedback), lặp lại ngắt quãng (**Ôn ngay X từ vừa sai**) lưu bằng `localStorage`, và **Sổ tay Từ vựng 3D (Word Vault)** tra cứu toàn bộ 155+ thuật ngữ.

## 7 Chế độ chơi 3D (8–10 câu / lượt)

1. **Cầu Pha Lê Điền Từ (`Fill-in-the-Blank & Sentence Frame`):** 64 câu hỏi bám sát 6 mẫu câu Mục 1.3.viii, thành phần phép tính, hình học, đo lường và xác suất. Cấp 1 (Word Bank) hiện bảng giải nghĩa đầy đủ cả 4 phương án khi chọn sai; Cấp 2 (Tự gõ có Hint) so sánh nghĩa từ vừa gõ với đáp án chuẩn.
2. **Đài Mây Gõ Phím (`Falling Math Words`):** Khối mây 3D mang nghĩa tiếng Việt rơi theo chiều sâu, gõ đúng tiếng Anh bắn tia sáng phá vỡ thành hạt VFX và phát âm to. Đủ 3 cấp độ giàn giáo (có **Zen Mode** không trừ tim ở Cấp 1 và thẻ sửa lỗi 2 giây).
3. **Bảo Tàng Hình 3D (`Visual Matching & 3D Memory Flip`):** Dual Coding đúng bản chất khái niệm — thẻ số đếm & phép tính dùng biểu đồ số học/ký hiệu sắc nét không che chữ, hình học & vật thể cụ thể dùng mô hình 3D mini xoay mượt (*cube, rectangular prism, sphere, trapezoid, crescent, star, clock, beaker...*).
4. **Quảng Trường 4 Cổng (`Math Category Sorter`):** Kéo thả, bấm cổng 3D hoặc phím `1–4` / mũi tên để phân loại theo **4 Mạch kiến thức** hoặc **4 Nhóm thành phần phép tính (`+ − × ÷`)**, kèm thanh phản hồi xanh lá cố định hiển thị rõ nghĩa tiếng Việt ngay khi xếp đúng.
5. **Tháp Biểu Đồ, Xác Suất & Đúng/Sai (`Mini Chart, Probability & T/F Blitz`):** Biểu đồ cột 3D tương tác, Hũ thủy tinh Xác suất 3D và thẻ Đúng/Sai tốc độ (`T`/`F`), kèm danh sách chip **"Từ vựng trong câu này"** giải nghĩa toàn bộ từ khóa/đối tượng bấm nghe được.
6. **Phòng Thí Nghiệm Nghe Lệnh 3D (`Listen & Act 3D Lab`):** 27 nhiệm vụ luyện nghe khẩu lệnh toán học tiếng Anh với nút **Nghe lại (1.0x)**, **Nghe chậm (0.75x)**, **Hiện chữ gợi ý**, tương tác trực tiếp trên **Đồng hồ 3D**, **Bình chia vạch chất lỏng 3D (0–1000 ml / 1 L)** và **Bàn hình học & so sánh độ dài 3D**.
7. **Xếp Khối Thành Câu 3D (`3D Math Sentence Builder`):** 34 câu toán học và mẫu câu lập luận Mục 1.3.viii chia 2 cấp độ (Cấp 1: 4–6 khối có đánh dấu khối mở đầu; Cấp 2: 7–10 khối + 1 khối từ "bẫy" thừa), khối từ 3D bay lên bệ đá phát sáng, đọc trọn câu khi hoàn thành và giải nghĩa từng từ khóa lẫn từ bẫy.

## Cài đặt và Chạy Local

Yêu cầu: **Node.js >= 18** và **npm**.

```bash
# 1. Cài đặt thư viện
npm install

# 2. Chạy môi trường phát triển (Hot Reload)
npm run dev

# 3. Biên dịch & đóng gói bản Production
npm run build

# 4. Xem trước bản Production
npm run preview
```

## Công nghệ sử dụng

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React
- **Đồ họa 3D & Âm thanh:** Three.js (WebGLRenderer, EffectComposer, Selective UnrealBloomPass, Genshin Color Grading ShaderPass, Procedural HDRI PMREM, Triplanar Terrain Blending, Procedural PBR Maps, GLTF/Draco Pipeline, InstancedMesh Wind-Sway Foliage & VFX), Web Audio API, Web Speech API
