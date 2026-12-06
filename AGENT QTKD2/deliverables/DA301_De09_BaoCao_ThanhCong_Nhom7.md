# MỞ ĐẦU

## 1. Bối cảnh doanh nghiệp và lý do chọn đề tài

Công ty phân phối thiết bị Thành Công hoạt động theo mô hình bán buôn doanh nghiệp (B2B) với mạng lưới 30 chi nhánh thuộc 03 vùng miền (`BAC`, `TRUNG`, `NAM`), danh mục 120 sản phẩm thuộc 04 nhóm (`PRINTER`, `NETWORK`, `OFFICE`, `SECURITY`), 6.000 khách hàng doanh nghiệp thuộc 03 phân khúc (`NEW`, `REGULAR`, `PRIORITY`) và 03 kênh bán hàng (`DIRECT`, `DEALER`, `PARTNER`). Trong công tác điều hành năm 2025, ba trưởng bộ phận có ba góc nhìn quản trị khác nhau:

- **Giám đốc Kinh doanh:** Tập trung vào tăng trưởng doanh số và các hợp đồng B2B giá trị lớn.
- **Trưởng phòng Tài chính:** Giám sát chặt tỷ lệ chiết khấu (`discount_rate`) và Lợi nhuận gộp (LNG), cảnh báo nguy cơ chạy theo doanh số làm xói mòn biên lợi nhuận.
- **Trưởng phòng Dịch vụ:** Theo dõi thời gian xử lý giao dịch (`cycle_days`) và lịch sử tương tác (`events.csv`) để bảo đảm tốc độ phục vụ khách hàng.

Trước biến động sụt giảm mạnh hiệu quả kinh doanh cuối năm, Ban Giám đốc giao Nhóm 7 xây dựng hệ thống **Data Analytics AI Agent** trả lời câu hỏi trọng tâm: *"Chi nhánh, nhóm khách hàng và nhóm sản phẩm nào đóng góp chính vào sự thay đổi Lợi nhuận gộp giữa Quý III và Quý IV năm 2025?"*

## 2. Mục tiêu, phạm vi và phương pháp nghiên cứu

- **Mục tiêu:** Thiết kế kiến trúc AI Agent 5 tầng gắn cơ chế kiểm duyệt con người (HITL); chuẩn hóa và làm sạch toàn bộ 48.480 dòng giao dịch thô (`Δ = 0`); khám phá dữ liệu (EDA) trên tập giao dịch hoàn tất; tính toán 06 KPI chuẩn công thức có đối chiếu độc lập bằng SQLite; chẩn đoán nguyên nhân sụt giảm LNG Q3 → Q4/2025 và đề xuất khuyến nghị khả thi (**không dự báo tương lai**).
- **Phạm vi dữ liệu:** Bộ dữ liệu `Du_lieu/De_09` gồm 02 tệp giao dịch thô (`source_A.csv`, `source_B.csv`), 06 bảng danh mục/bổ sung (`units.csv`, `items.csv`, `parties.csv`, `events.csv`, `targets.csv`, `context.csv`), tệp ánh xạ `schema_mapping.json` và lô kiểm thử riêng `replay_batch.csv` (không cộng vào lịch sử năm 2025).
- **Phương pháp:** 100% tính toán số liệu thực hiện tất định bằng Python 3 (`Decimal ROUND_HALF_UP` làm tròn tiền VNĐ đến hàng đồng), đối chiếu chéo bằng SQLite 3 (`diff = 0`) và kiểm định phi tham số (Spearman, Mann-Whitney U, Kruskal-Wallis).
- **Kết cấu báo cáo:** Gồm 05 chương tương ứng Task 1–Task 5 cùng phần Phụ lục mã nguồn và sản phẩm bàn giao.

# CHƯƠNG 1 – TASK 1: KIẾN TRÚC HỆ THỐNG AI AGENT VÀ PHÂN CÔNG CÔNG VIỆC

## 1.1. Kiến trúc tổng thể 5 tầng và luồng dữ liệu

Hệ thống AI Agent của Nhóm 7 được thiết kế theo nguyên tắc **tách biệt điều phối (AI Orchestration) và tính toán tất định (Deterministic Python Sandbox)** nhằm loại bỏ hoàn toàn rủi ro AI tự bịa số liệu.

![Hình 1.1: Sơ đồ kiến trúc AI Agent 5 tầng, 04 Core Skills và 03 chốt HITL của Nhóm 7](chart0_agent_architecture.png)

| Tầng kiến trúc | Vai trò chính | Đầu vào / Công cụ thực thi | Đầu ra chuẩn hóa |
| :--- | :--- | :--- | :--- |
| Tầng 1: Tiếp nhận | Đọc nguồn thô chế độ chỉ đọc, ánh xạ cột | `source_A/B.csv`, `schema_mapping.json` | Tập hợp nhất đủ 12 cột chuẩn |
| Tầng 2: Điều phối | Lập kế hoạch theo khung B2A, kích hoạt Skills | Master Orchestrator + 03 chốt HITL | Trạng thái từng chặng & nhật ký |
| Tầng 3: 04 Core Skills | Đóng gói quy trình phân tích theo 06 Skills DA301 | `skills/*.py` (Prep, EDA, KPI, Chẩn đoán) | Dữ liệu sạch, thống kê, KPI, chẩn đoán |
| Tầng 4: Hộp cát tính toán | Thực thi công thức tất định & kiểm chứng chéo | Python `Decimal ROUND_HALF_UP` + SQLite 3 | Bảng kết quả `diff = 0`, 06 biểu đồ |
| Tầng 5: Kiểm thử & Xuất bản | Kiểm thử tự động `T01–T08`, xuất Web & Báo cáo | `test_web_agent.py`, Web Agent, DOCX/PDF | Báo cáo A4, Slide 12 trang, Web online |

## 1.2. Cơ chế Human-in-the-loop (HITL) 03 điểm chốt

| Chốt kiểm duyệt | Vị trí trên luồng | Điều kiện đi tiếp tự động | Điều kiện bắt buộc DỪNG chờ duyệt | Kết quả thực tế Đề 09 |
| :--- | :--- | :--- | :--- | :--- |
| HITL Gate 1 (Schema) | Sau Tầng 1 | Khớp đủ 12 cột chuẩn & danh mục hợp lệ | Thiếu cột bắt buộc (ngắt mạch bảo toàn `clean.csv`) | ĐẠT — đủ 12/12 cột chuẩn |
| HITL Gate 2 (Quarantine) | Sau Skill 1 | Tỷ lệ cách ly lỗi `≤ 5,0%` | Tỷ lệ cách ly lỗi `> 5,0%` phải rà soát 6 nhóm lỗi | **KÍCH HOẠT (`5,94% > 5,0%`)** → Đã duyệt đi tiếp |
| HITL Gate 3 (Control Total) | Trước phát hành | SQLite `6/6 diff = 0`, 4 chiều cộng khớp 100% | Sai lệch KPI giữa Python & SQLite hoặc có dự báo | ĐẠT — `6/6 PASS`, 0 dự báo |

## 1.3. Thiết kế 04 Core Skills và phân công thành viên Nhóm 7

Bốn Core Skills theo yêu cầu Đề 09 được xây dựng chuẩn hóa, ánh xạ đầy đủ 06 Specialized Skills trong học phần DA301:

| Core Skill (Đề 09) | Ánh xạ Skills DA301 | Nhiệm vụ cốt lõi | Đầu ra bàn giao |
| :--- | :--- | :--- | :--- |
| Skill 1: Chuẩn bị dữ liệu | Data Prep & Quality Skill | Hợp nhất A/B, tách lỗi & lặp, chống nhân bản khi nối bảng | `clean.csv`, `quarantine.csv`, `duplicates.csv` |
| Skill 2: Khám phá (EDA) | EDA & Hypothesis Skill | Thống kê mô tả `COMPLETED`, 4 biểu đồ, tương quan, ngoại lai, H1–H2 | `eda_results.json`, `chart1..4.png` |
| Skill 3: Tính KPI | KPI Framework & Perf. Skill | Tính 06 KPI (toàn năm, tháng, Q3/Q4), đối chiếu SQLite `diff = 0` | `kpi_results.json`, bảng đối chiếu SQLite |
| Skill 4: Chẩn đoán | Diagnostics & Insights Skill | Phân rã ΔLNG 4 chiều, PVM, kiểm định H1–H2, 3 Insights & 2 Actions | `diagnosis_results.json`, `chart5..6.png` |

**Phân công 05 thành viên Nhóm 7 — Lớp QTKD2:**

| STT | Họ và tên thành viên | Phụ trách chuyên môn chính | Sản phẩm bàn giao chính |
| :---: | :--- | :--- | :--- |
| 1 | Hoàng Hiền Anh | Kiến trúc AI Agent 5 tầng, HITL & biên tập Slide | Chương 1, sơ đồ kiến trúc, Slide 12 trang |
| 2 | Lê Thị Quỳnh Anh | Owner Skill 1 — Làm sạch, đối soát `Δ = 0` & Anti-Fan-out | Chương 2, bộ dữ liệu sạch, báo cáo chất lượng |
| 3 | Trần Gia Bảo | Owner Skill 2 — Thống kê mô tả, 4 biểu đồ EDA & H1–H2 | Chương 3, 04 biểu đồ EDA 220 DPI, thanh tra ngoại lai |
| 4 | Hà Thuỳ Dương (`B25DTQT115`) | Owner Skill 3 & Task 5 — 06 KPI, SQLite, kiểm thử & Web | Chương 5, mã nguồn KPI/SQLite, Web AI Agent online |
| 5 | Hoàng Kim Huệ | Owner Skill 4 — Phân rã Q3–Q4, PVM & khuyến nghị | Chương 4, 02 biểu đồ chẩn đoán, 3 Insights & 2 Actions |

# CHƯƠNG 2 – TASK 2: CHUẨN BỊ, LÀM SẠCH VÀ HỢP NHẤT DỮ LIỆU

## 2.1. Khảo sát dữ liệu thô và đánh giá 06 chiều chất lượng

- **Mục tiêu:** Nhận diện cấu trúc 09 tệp đầu vào và phát hiện các khuyết tật dữ liệu trước khi tính toán.
- **Phương pháp:** Chuẩn hóa tên cột tệp `source_B.csv` (tiền tố `src_`) về 12 cột chuẩn theo `schema_mapping.json`; kiểm tra 06 chiều chất lượng dữ liệu DA301 (Tính đầy đủ, Hợp lệ, Nhất quán, Duy nhất, Toàn vẹn khóa ngoại và Đúng định dạng ngày).
- **Kết quả & Diễn giải:** Tổng đầu vào thô gồm **48.480 dòng** (`source_A.csv`: 24.000 dòng; `source_B.csv`: 24.480 dòng). Các bảng danh mục đầy đủ 100% khóa chính: `units.csv` (30 chi nhánh), `items.csv` (120 sản phẩm), `parties.csv` (6.000 khách hàng thuộc 03 phân khúc `NEW`, `REGULAR`, `PRIORITY`), `targets.csv` (360 dòng chỉ tiêu tháng–chi nhánh) và `events.csv` (72.076 dòng tương tác cần tổng hợp trước khi nối).
- **Kết luận:** Dữ liệu thô tồn tại bản ghi trùng mã `record_id` và lỗi nghiệp vụ vượt ngưỡng 5%, bắt buộc tách riêng có lưu vết nguồn trước khi phân tích.

## 2.2. Làm sạch, kích hoạt HITL Gate 2 và đối soát số dòng (`Δ = 0`)

- **Mục tiêu:** Phân loại toàn bộ 48.480 dòng thô vào 03 tệp tách biệt (`clean.csv`, `quarantine.csv`, `duplicates.csv`) kèm dấu vết `source_file`, `source_row`, `reason` và kiểm chứng phương trình đối soát.
- **Phương pháp:** Khử trùng lặp theo `record_id` toàn cục (giữ bản ghi hợp lệ đầu tiên, chuyển bản lặp sang `duplicates.csv`, kiểm tra xung đột nội dung); sàng lọc 06 quy tắc nghiệp vụ (mã chi nhánh, khóa ngoại sản phẩm, ngày hợp lệ, số lượng `> 0`, đơn giá `> 0`, chiết khấu trong `[0; 0,5]`).

| Hạng mục đối soát | `source_A.csv` | `source_B.csv` | Tổng cộng (dòng) | Tỷ trọng (%) | Tệp đầu ra |
| :--- | :---: | :---: | :---: | :---: | :--- |
| Tổng dòng thô đầu vào (Raw) | 24.000 | 24.480 | **48.480** | 100,00% | Nguồn gốc (chỉ đọc) |
| Dữ liệu sạch hợp lệ (Clean) | 22.560 | 22.560 | **45.120** | 93,07% | `clean.csv` |
| Dữ liệu cách ly lỗi (Quarantine) | 1.440 | 1.440 | **2.880** | **5,94%** | `quarantine.csv` |
| Bản ghi xuất lặp (Duplicates) | 0 | 480 | **480** | 0,99% | `duplicates.csv` |
| Sai lệch đối soát (`Δ = Raw − Tổng đầu ra`) | **0** | **0** | **0** | **0,00%** | **ĐẠT (PASS)** |

**Chi tiết 06 nhóm lỗi bị cách ly (tổng 2.880 dòng — mỗi nhóm đúng 480 dòng):**

| Lý do cách ly (`reason`) | Số dòng | Tỷ trọng / Raw | Quy tắc nghiệp vụ vi phạm |
| :--- | :---: | :---: | :--- |
| `MISSING_BRANCH_ID` | 480 | 0,99% | Khuyết mã chi nhánh (`branch_id` rỗng) |
| `INVALID_PRODUCT_FK` | 480 | 0,99% | Mã `product_id` không tồn tại trong `items.csv` |
| `INVALID_DATE` | 480 | 0,99% | Ngày giao dịch không đúng định dạng/không tồn tại |
| `NON_POSITIVE_QUANTITY` | 480 | 0,99% | Số lượng bán `quantity ≤ 0` |
| `INVALID_UNIT_PRICE` | 480 | 0,99% | Đơn giá `unit_price ≤ 0` hoặc lỗi ký tự |
| `DISCOUNT_RATE_OUT_OF_RANGE` | 480 | 0,99% | Chiết khấu âm hoặc vượt trần `[0; 50%]` |

- **Diễn giải & Kết luận:** Do tỷ lệ cách ly đạt **5,94% > ngưỡng 5,0%**, hệ thống tự động dừng tại **HITL Gate 2**. Nhóm rà soát xác nhận cả 6 nhóm đều là lỗi kỹ thuật phân bố đều giữa hai nguồn, `0` xung đột trong 480 dòng trùng lặp, và phê duyệt đi tiếp với sai lệch đối soát `Δ = 0`.

## 2.3. Hợp nhất dữ liệu chống nhân bản (Anti-Fan-out)

- **Mục tiêu:** Bổ sung thông tin chi nhánh, sản phẩm, phân khúc khách hàng và lịch sử tương tác mà không làm tăng số dòng hoặc thổi phồng doanh thu.
- **Phương pháp:** Tổng hợp `events.csv` (72.076 dòng) theo `record_id` thành bảng 1–1 (36.001 giao dịch có tương tác, lấy `event_count` và `event_score_mean`) trước khi `left join` vào `clean.csv`. Bảng `targets.csv` không nối vào cấp dòng giao dịch mà chỉ nối sau khi tổng hợp doanh thu theo cấp `(month, branch_id)`.
- **Kết quả & Kết luận:** Số dòng `clean.csv` trước và sau nối giữ nguyên **45.120 dòng**; tổng doanh thu trước và sau nối khớp tuyệt đối **6.941.690.344.032 VNĐ** (`0` nhân bản). Chất lượng dữ liệu tăng từ 93,07% hợp lệ lên **100% sạch** trên bảng `analysis_ready.csv`.

# CHƯƠNG 3 – TASK 3: KHÁM PHÁ DỮ LIỆU (EDA) VÀ HÌNH THÀNH GIẢ THUYẾT

## 3.1. Thống kê mô tả tập giao dịch hoàn tất (`COMPLETED`)

- **Mục tiêu:** Đánh giá xu hướng trung tâm, mức độ phân tán và cấu trúc phân phối của biến doanh thu trên tập giao dịch thực thu.
- **Phương pháp:** Lọc các bản ghi `status = COMPLETED` (**n = 39.776 giao dịch**, chiếm 88,16% tập sạch); tính 08 chỉ số mô tả bằng Python (độ lệch chuẩn mẫu `ddof = 1` chia cho `n − 1`).

| Chỉ số thống kê (Doanh thu/giao dịch) | Giá trị (VNĐ) | Quy đổi | Ý nghĩa nghiệp vụ |
| :--- | :---: | :---: | :--- |
| Số giao dịch hoàn tất (`n`) | 39.776 | 88,16% Clean | Cơ sở tính doanh thu và lợi nhuận thực thu |
| Trung bình (`Mean`) | 174.519.568 | 174,52 triệu | Cao hơn Trung vị 28,8% do ảnh hưởng đơn dự án lớn |
| Trung vị (`Median / P50`) | 135.517.536 | 135,52 triệu | Đại diện sát nhất cho 1 đơn hàng B2B thông thường |
| Độ lệch chuẩn mẫu (`Std, ddof=1`) | 260.129.097 | 260,13 triệu | Mức biến thiên cao, đặc trưng bán buôn thiết bị B2B |
| Khoảng tứ phân vị (`P25 – P75`) | 74,42 tr – 228,00 tr | IQR = 153,58 tr | 50% đơn hàng tập trung trong khoảng 74–228 triệu |
| Giá trị nhỏ nhất / lớn nhất (`Min / Max`) | 7,30 tr / 17,99 tỷ | Skew = +29,71 | Đuôi phải rất dài gồm các hợp đồng dự án lớn |

- **Kết luận:** Phân phối doanh thu lệch phải mạnh (`Mean > Median`), do đó khi đánh giá xu hướng và kiểm định nhóm cần ưu tiên **Trung vị** và các **kiểm định phi tham số**.

## 3.2. Trực quan hóa dữ liệu khám phá (04 biểu đồ cơ bản)

Nhóm sử dụng 04 dạng biểu đồ trực quan quen thuộc (cột tần suất, đường xu hướng, cột ghép so sánh nhóm và chấm phân tán) để minh họa rõ đặc trưng dữ liệu:

![Hình 3.1: Biểu đồ cột tần suất (Histogram) phân phối doanh thu giao dịch hoàn tất](chart1_revenue_distribution.png)

- **Nhận xét Hình 3.1 (Phân phối):** Đa số giao dịch nằm trong vùng 40–250 triệu VNĐ; đường Trung bình (`174,5 tr`) bị kéo lệch sang phải so với đường Trung vị (`135,5 tr`) do đuôi phải dài gồm các đơn hàng dự án B2B quy mô lớn.

![Hình 3.2: Biểu đồ đường xu hướng Doanh thu và Biên Lợi nhuận gộp 12 tháng năm 2025](chart2_monthly_trend_2025.png)

- **Nhận xét Hình 3.2 (Xu hướng tháng):** Từ Tháng 01 đến Tháng 09/2025, doanh thu duy trì ổn định quanh 563–617 tỷ VNĐ/tháng và Biên LNG đi ngang vững chắc quanh **20,5%–20,8%**. Đột ngột từ **Tháng 10/2025**, doanh thu giảm xuống ~502–522 tỷ VNĐ/tháng và Biên LNG rơi thẳng xuống **15,5%–15,8%** kéo dài hết Quý IV.

![Hình 3.3: Biểu đồ cột ghép so sánh Doanh thu, Lợi nhuận gộp và Thời gian xử lý theo 03 phân khúc khách hàng](chart3_group_comparison.png)

- **Nhận xét Hình 3.3 (So sánh nhóm):** Ba phân khúc `PRIORITY` (458,9 tỷ LNG), `REGULAR` (450,9 tỷ) và `NEW` (442,2 tỷ) có quy mô doanh thu, lợi nhuận gộp và thời gian xử lý trung bình (`20,4 – 20,6 ngày`) gần như tương đương nhau.

![Hình 3.4: Biểu đồ chấm phân tán (Scatter Plot) quan hệ giữa thời gian xử lý và tỷ lệ chiết khấu](chart4_cycle_days_vs_discount_rate.png)

- **Nhận xét Hình 3.4 (Quan hệ 2 biến):** Các điểm giao dịch trải đều theo dải `cycle_days` từ 1 đến 40 ngày ở mọi bậc chiết khấu; đường chiết khấu trung bình theo từng ngày đi ngang gần như phẳng ở mức **~7,8%**, cho thấy hai biến độc lập nhau.

## 3.3. Phân tích tương quan, thanh tra ngoại lai và 02 giả thuyết

- **Tương quan `cycle_days` vs `discount_rate` (n = 39.776):**
  - **Phương pháp:** Tính đồng thời **Pearson** (`r = -0,0074; p = 0,1406`) và **Spearman** (`ρ = -0,0066; p = 0,1897`), ưu tiên kết luận theo **Spearman** vì tỷ lệ chiết khấu phân tầng rời rạc và lệch mạnh ở Quý IV.
  - **Kết luận:** Cả hai hệ số đều xấp xỉ 0 với `p > 0,05` → **Không có mối tương quan** giữa thời gian xử lý và tỷ lệ chiết khấu (không có bằng chứng cho rằng giảm giá giúp chốt đơn nhanh hơn). Ngược lại, `discount_rate` tương quan nghịch cực mạnh với biên LNG mỗi đơn (`Spearman ρ = -0,8702; p < 0,001`).
- **Thanh tra ngoại lai (Outlier Analysis):**
  - Theo ngưỡng trên Tukey (`Upper = P75 + 1,5 × IQR = 458,37 triệu VNĐ`), có **1.329 đơn hàng** (3,34% số đơn) vượt ngưỡng nhưng đóng góp tới **14,19% tổng doanh thu**.
  - Kiểm tra 5 đơn lớn nhất (như `D09-046369`: 1.800 thiết bị `OFFICE`, giá 10,31 tr, doanh thu 17,99 tỷ VNĐ; `D09-025008`: 1.320 thiết bị `SECURITY`, doanh thu 15,46 tỷ VNĐ) cho thấy đơn giá và chiết khấu hoàn toàn hợp chuẩn. Đây là **hợp đồng dự án B2B thật**, nên **GIỮ NGUYÊN 100%** (không xóa ngoại lai để tránh làm sai lệch doanh thu).
- **Hai giả thuyết kiểm định cho Task 4:**
  - **Giả thuyết H1:** *Trong Quý IV/2025, tỷ lệ chiết khấu tăng vọt có ý nghĩa thống kê so với Quý III nhưng không làm rút ngắn thời gian xử lý (`cycle_days`), trở thành nguyên nhân chính kéo sụt Biên LNG.*
  - **Giả thuyết H2:** *Có sự khác biệt có ý nghĩa thống kê về thời gian xử lý (`cycle_days`) và tỷ lệ chiết khấu giữa 03 nhóm khách hàng (`PRIORITY`, `REGULAR`, `NEW`).*

# CHƯƠNG 4 – TASK 4: CHỈ SỐ KPI, CHẨN ĐOÁN QUÝ III – QUÝ IV VÀ KHUYẾN NGHỊ

## 4.1. Hệ thống 06 KPI và so sánh Quý III so với Quý IV/2025

- **Mục tiêu:** Đo lường toàn diện hiệu quả tài chính và vận hành qua 05 KPI chung và 01 KPI đặc thù Đề 09 (`Tỷ lệ hoàn tất giao dịch`), làm rõ mức sụt giảm giữa Quý III và Quý IV/2025.
- **Phương pháp:** Tính toàn bộ chỉ tiêu từ `analysis_ready.csv` bằng `Decimal ROUND_HALF_UP`; doanh thu/LNG chỉ cộng đơn `COMPLETED`; tỷ lệ hoàn thành chỉ tiêu đối soát cùng mức hạt `(month, branch_id)` với `targets.csv` (trả về `NA` nếu mẫu số bằng 0).

| STT | Chỉ số KPI (Công thức) | Toàn năm 2025 | Quý III/2025 | Quý IV/2025 | Biến động (Q4 − Q3) |
| :-: | :--- | :---: | :---: | :---: | :---: |
| 1 | Tổng Doanh thu (`Σ Q×P×(1−d)`, `COMPLETED`) | 6.941,69 tỷ | 1.797,64 tỷ | 1.546,26 tỷ | **-251,38 tỷ (-13,98%)** |
| 2 | Tổng Lợi nhuận gộp (`DT − Σ Q×C`) | 1.352,10 tỷ | 368,20 tỷ | 242,17 tỷ | **-126,02 tỷ (-34,23%)** |
| 3 | Biên Lợi nhuận gộp (`LNG / DT × 100`) | 19,48% | 20,48% | 15,66% | **-4,82 điểm %** |
| 4 | Giá trị GD hoàn tất TB — AOV (`DT / n_comp`) | 174,52 tr | 179,94 tr | 157,52 tr | **-22,42 tr (-12,46%)** |
| 5 | Tỷ lệ hoàn thành chỉ tiêu (`DT / Target × 100`) | 96,03% | 96,62% | 94,85% | **-1,78 điểm %** |
| 6 | Tỷ lệ hoàn tất — Completion Rate (`n_comp / n_clean`) | 88,16% | 88,73% | 86,12% | **-2,61 điểm %** |

- **Diễn giải & Kết luận:** Quý IV/2025 ghi nhận cú sụt giảm nghiêm trọng khi Lợi nhuận gộp mất **126,02 tỷ VNĐ (-34,23%)**, gấp hơn 2,4 lần tốc độ giảm doanh thu (-13,98%), do Biên LNG bị thu hẹp tới **-4,82 điểm %**.

## 4.2. Phân rã chẩn đoán 4 chiều và xác định nguyên nhân gốc (PVM)

- **Mục tiêu:** Trả lời trực tiếp câu hỏi của Ban Giám đốc về kênh bán, nhóm sản phẩm, vùng miền, phân khúc và chi nhánh đóng góp chính vào mức giảm `-126,02 tỷ VNĐ`.
- **Phương pháp:** Phân rã cộng tính `ΔLNG = LNG_Q4 − LNG_Q3` trên từng chiều độc lập (tổng các nhóm trên mỗi chiều bắt buộc khớp tuyệt đối **-126.024.304.992 VNĐ**, sai lệch `0` đồng) kết hợp phân tách 3 cơ chế Giá – Sản lượng – Giá vốn (PVM).

![Hình 4.1: Biểu đồ cột ngang phân rã mức sụt giảm LNG Quý IV so với Quý III theo Kênh bán và Nhóm sản phẩm](chart5_q3_vs_q4_gp_decomposition.png)

| Chiều phân rã | Phân nhóm | LNG Q3 (tỷ) | LNG Q4 (tỷ) | ΔLNG (tỷ) | Tỷ trọng ΔLNG | Biên LNG (Q3 → Q4) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Kênh bán** | **PARTNER** | 123,85 | 28,78 | **-95,07** | **75,44%** | 20,46% → **6,71%** |
| | DEALER | 125,55 | 105,28 | -20,27 | 16,08% | 20,45% → 19,15% |
| | DIRECT | 118,80 | 108,12 | -10,68 | 8,48% | 20,54% → 19,03% |
| **Nhóm SP** | **PRINTER** | 94,05 | 46,85 | **-47,19** | **37,45%** | 20,23% → 15,68% |
| | SECURITY | 97,38 | 65,56 | -31,83 | 25,25% | 20,65% → 15,52% |
| | NETWORK | 89,78 | 65,74 | -24,03 | 19,07% | 20,61% → 15,96% |
| | OFFICE | 86,99 | 64,02 | -22,97 | 18,23% | 20,45% → 15,50% |
| **Vùng miền** | **NAM** | 122,79 | 70,29 | **-52,50** | **41,66%** | 20,46% → **12,99%** |
| | TRUNG | 129,01 | 86,92 | -42,09 | 33,40% | 20,69% → 16,94% |
| | BAC | 116,39 | 84,96 | -31,44 | 24,94% | 20,28% → 17,26% |
| **Phân khúc** | PRIORITY / REGULAR / NEW | 125,3 / 122,6 / 120,2 | 80,5 / 81,2 / 80,5 | -44,8 / -41,5 / -39,7 | 35,6% / 32,9% / 31,5% | Đều ~20,5% → ~15,7% |

![Hình 4.2: Biểu đồ cột ngang Top 5 chi nhánh giảm LNG sâu nhất và điểm sáng tăng trưởng U014](chart6_root_cause_3_shocks.png)

- **Diễn giải 03 cú sốc nguyên nhân gốc:**
  1. **Cú sốc Chiết khấu — Kênh `PARTNER` (75,44% tổng ΔLNG = -95,07 tỷ):** Tỷ lệ chiết khấu bình quân kênh `PARTNER` tăng vọt từ ~6,9% (Q3) lên ~18,9% (Q4), đánh sập biên LNG kênh này từ `20,46%` xuống chỉ còn `6,71%`.
  2. **Cú sốc Sản lượng — Nhóm `PRINTER` (37,45% tổng ΔLNG = -47,19 tỷ):** Sản lượng tiêu thụ máy in giảm mạnh `-33,5%` trong Q4, dẫn đầu mức hụt doanh thu toàn danh mục sản phẩm.
  3. **Cú sốc Giá vốn — Vùng `NAM` (41,66% tổng ΔLNG = -52,50 tỷ):** Tỷ lệ giá vốn trên giá niêm yết tại miền Nam tăng từ ~74,1% lên ~78,2%, kéo biên LNG vùng Nam xuống thấp nhất cả nước (`12,99%`).
  4. **Cấp chi nhánh:** 29/30 chi nhánh giảm LNG; 5 chi nhánh giảm sâu nhất (`U002`, `U005`, `U028`, `U023`, `U022`) chiếm **30,07%** mức giảm (`-37,90 tỷ`). Riêng chi nhánh **`U014`** là điểm sáng duy nhất tăng trưởng dương (**`+0,52 tỷ VNĐ`**).

## 4.3. So sánh phân khúc khách hàng và kiểm định 02 giả thuyết

| Phân khúc khách hàng | Đơn hoàn tất | Doanh thu (tỷ) | LNG (tỷ) | Biên LNG (%) | `cycle_days` TB | Chiết khấu TB |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **PRIORITY** (Ưu tiên) | 13.395 | 2.344,29 | 458,93 | 19,58% | 20,36 ngày | 7,75% |
| **REGULAR** (Thường xuyên) | 13.052 | 2.317,96 | 450,93 | 19,45% | 20,60 ngày | 7,73% |
| **NEW** (Khách mới) | 13.329 | 2.279,45 | 442,23 | 19,40% | 20,52 ngày | 7,79% |
| **Toàn công ty** | **39.776** | **6.941,69** | **1.352,10** | **19,48%** | **20,49 ngày** | **7,76%** |

**Kết quả kiểm định thống kê (`α = 0,05`):**

| Giả thuyết | Kiểm định sử dụng | Kết quả & p-value | Phán quyết |
| :--- | :--- | :--- | :--- |
| **H1** (Chiết khấu Q4 tăng nhưng `cycle_days` không giảm) | Mann-Whitney U (Q4 vs Q3) | Chiết khấu: `p = 7,49 × 10^-255`; `cycle_days`: `p = 0,7406` | **ỦNG HỘ MẠNH H1** |
| **H2** (Khác biệt `cycle_days` & chiết khấu giữa 3 phân khúc) | Kruskal-Wallis H (3 nhóm) | `cycle_days`: `H = 2,85; p = 0,2404`; Chiết khấu: `H = 0,75; p = 0,6862` | **BÁC BỎ H2** |

- **Kết luận:** Nhóm khách hàng **không phải** nguyên nhân gây sụt giảm (ba phân khúc biến động đồng đều và không có chính sách ưu tiên tốc độ xử lý riêng cho nhóm `PRIORITY`).

## 4.4. Ba nhận định cốt lõi và hai khuyến nghị hành động (Không dự báo)

**A. Ba nhận định cốt lõi (tách bạch số liệu và phát hiện):**
1. **Lạm dụng chiết khấu kênh `PARTNER` làm sụt biên lợi nhuận mà không cải thiện tốc độ chốt đơn:** Chiết khấu Q4 tăng cực mạnh (`p < 10^-250`) kéo biên LNG kênh `PARTNER` rơi từ `20,46%` xuống `6,71%` (chiếm `75,44%` tổng mức giảm LNG), trong khi `cycle_days` không đổi (`p = 0,7406`) và tương quan gần như bằng 0 (`ρ = -0,0066`).
2. **Sụt giảm cộng hưởng theo trục `PARTNER` – `PRINTER` – Vùng `NAM`:** Ba tâm điểm này đồng thời gây mất `75,44%`, `37,45%` và `41,66%` tổng ΔLNG (giao thoa qua các đơn hàng đồng thời thuộc nhiều chiều), tập trung mạnh ở nhóm chi nhánh đầu bảng như `U002 (-8,17 tỷ)` và `U005 (-8,05 tỷ)`.
3. **Chưa có sự phân hóa dịch vụ cho khách hàng `PRIORITY`:** Dù đóng góp LNG cao nhất (`458,93 tỷ`), nhóm `PRIORITY` vẫn chịu thời gian xử lý (`20,36 ngày`) và mức chiết khấu (`7,75%`) tương đương nhóm `NEW` (`20,52 ngày`, `p = 0,2404`).

**B. Hai khuyến nghị hành động khả thi (chỉ dựa trên bằng chứng lịch sử, không dự báo):**
1. **Siết chặt khung phê duyệt chiết khấu kênh `PARTNER` và kiểm soát giá vốn vùng `NAM`:** Áp trần chiết khấu mặc định theo mức ổn định Q1–Q3 (~7%–10%), yêu cầu Trưởng phòng Tài chính phê duyệt mọi đơn vượt trần nhằm bảo vệ sàn biên LNG tối thiểu; đồng thời rà soát hợp đồng cung ứng nhóm `PRINTER` và chi phí vận chuyển tại 05 chi nhánh giảm sâu nhất (`U002`, `U005`, `U028`, `U023`, `U022`), lấy quy trình vận hành của chi nhánh `U014 (+0,52 tỷ)` làm chuẩn đối chiếu nội bộ.
2. **Thiết kế quy trình xử lý ưu tiên (SLA riêng) cho phân khúc `PRIORITY` và hợp đồng dự án lớn:** Tách luồng phê duyệt nhanh cho khách hàng `PRIORITY` và nhóm đơn hàng giá trị lớn (`> 458,4 triệu VNĐ`, chiếm `14,19%` tổng doanh thu) thay vì dùng chiết khấu tràn lan vốn đã được chứng minh không rút ngắn thời gian xử lý.

# CHƯƠNG 5 – TASK 5: KIỂM THỬ HỆ THỐNG, TRIỂN KHAI VÀ KẾT LUẬN

## 5.1. Ma trận kiểm thử tự động (`T01–T08`) và đối chiếu độc lập SQLite

| Mã | Hạng mục kiểm thử | Kết quả thực tế ghi nhận | Trạng thái |
| :-: | :--- | :--- | :---: |
| T01 | Đọc & chuẩn hóa lược đồ 12 cột nguồn A/B | 48.480 dòng khớp đủ 12/12 cột chuẩn | **PASS** |
| T02 | Tách bản ghi trùng lặp toàn cục | 480 dòng lặp vào `duplicates.csv`, 0 xung đột | **PASS** |
| T03 | Cách ly lỗi, HITL Gate 2 & đối soát `Δ = 0` | 2.880 lỗi (`5,94% > 5%`) dừng duyệt, `Δ = 0` | **PASS** |
| T04 | Bảo toàn ngoại lai B2B hợp lệ | Giữ nguyên 1.329 đơn lớn (`14,19%` DT) | **PASS** |
| T05 | Chống nhân bản khi nối `events` & `targets` | Clean 45.120 → 45.120 dòng, 0 fan-out | **PASS** |
| T06 | Đối chiếu độc lập 06 KPI qua SQLite 3 | 6/6 KPI khớp tuyệt đối (`diff = 0`) | **PASS** |
| T07 | Nạp lại `replay_batch.csv` 2 lần (Idempotent) | Lần 1 nạp mới hợp lệ; lần 2 nạp `+0`; `2026-01 target = NA` | **PASS** |
| T08 | Ngắt mạch thiếu cột bắt buộc (`unit_price`) | Bắt lỗi `MISSING_REQUIRED_COLUMNS`, bảo toàn SHA-256 `clean.csv` | **PASS** |

**Bảng đối chiếu độc lập 06 KPI giữa Python và động cơ thứ hai SQLite 3 (Checkpoint 3):**

| Chỉ số KPI toàn năm 2025 | Python (`Decimal`) | SQLite 3 (SQL độc lập) | Sai lệch (`diff`) | Kết luận |
| :--- | :---: | :---: | :---: | :---: |
| Tổng Doanh thu (VNĐ) | 6.941.690.344.032 | 6.941.690.344.032 | 0 | **PASS** |
| Tổng Lợi nhuận gộp (VNĐ) | 1.352.095.339.872 | 1.352.095.339.872 | 0 | **PASS** |
| Biên Lợi nhuận gộp (%) | 19,4779% | 19,4779% | 0 | **PASS** |
| Giá trị GD hoàn tất TB — AOV (VNĐ) | 174.519.568,18 | 174.519.568,18 | 0 | **PASS** |
| Tỷ lệ hoàn thành chỉ tiêu (%) | 96,0294% | 96,0294% | 0 | **PASS** |
| Tỷ lệ hoàn tất — Completion Rate (%) | 88,1560% | 88,1560% | 0 | **PASS** |

## 5.2. Triển khai Web AI Agent trực tuyến, kết luận và hạn chế

- **Triển khai trực tuyến:** Nhóm đóng gói hoàn chỉnh ứng dụng **Web AI Agent Nhóm 7** (giao diện 10 bước, trang Mở đầu bối cảnh doanh nghiệp, chạy thực tế dữ liệu Đề 09 hoặc tải CSV mới, tích hợp HITL Gate 2, đối chiếu SQLite, bảng phân khúc khách hàng, biểu đồ trực quan và xuất báo cáo) sẵn sàng chạy cục bộ (`http://127.0.0.1:8090`) và triển khai trực tuyến trên Vercel/Render/Railway bằng 100% Python Standard Library.
- **Kết luận chung:** Hệ thống đã giải quyết trọn vẹn 05 nhiệm vụ Đề 09 với độ tin cậy cao (`Δ = 0`, SQLite `6/6 diff = 0`, `8/8` bài kiểm thử đạt), chỉ rõ bộ ba nguyên nhân gốc (`PARTNER`, `PRINTER`, vùng `NAM`) gây sụt giảm `-126,02 tỷ VNĐ` LNG Quý IV/2025.
- **Hạn chế:** Dữ liệu chưa có chi phí bán hàng/quản lý dưới mức lợi nhuận gộp và chưa có chỉ tiêu doanh thu cho tháng `2026-01` (nên ghi nhận `NA` theo nguyên tắc không suy diễn).

# PHỤ LỤC

## Phụ lục A: Danh mục mã nguồn tái lập và sản phẩm bàn giao

| Nhóm sản phẩm | Tệp / Thư mục bàn giao | Nội dung chính |
| :--- | :--- | :--- |
| Báo cáo & Slide | `Bao_cao_tong_hop.docx/.pdf`, `Slide_ThuyetTrinh_Nhom7.pptx` | Báo cáo A4 (~20 trang) & Slide thuyết trình 12 trang |
| Dữ liệu sau xử lý | `clean.csv`, `quarantine.csv`, `duplicates.csv`, `analysis_ready.csv`, `data_quality_report.xlsx` | 45.120 sạch, 2.880 lỗi, 480 lặp (`Δ = 0`) và sổ Excel 5 sheet |
| Hệ thống biểu đồ | `chart0..6.png` (220 DPI) | Sơ đồ kiến trúc + 06 biểu đồ cơ bản dễ trình bày |
| Mã nguồn & Web | `04_Code/*.py`, `main.ipynb`, gói `Nhom7/` (`Nhom7.zip`) | 04 module Python chuẩn hóa, Notebook & Web AI Agent |

## Phụ lục B: Trích đoạn cốt lõi làm tròn tiền tệ và chống nhân bản (Anti-Fan-out)

```python
from decimal import Decimal, ROUND_HALF_UP

QUARANTINE_THRESHOLD_PCT = 5.0  # Ngưỡng kích hoạt HITL Gate 2

def round_half_up_vnd(val: Decimal) -> int:
    return int(val.quantize(Decimal("1"), rounding=ROUND_HALF_UP))

# Tổng hợp events về 1 dòng / record_id trước khi left join (Anti-Fan-out)
events_agg = df_events.groupby("record_id", as_index=False).agg(
    event_count=("event_id", "count"),
    event_score_mean=("event_score", "mean"),
)
df_ready = df_clean.merge(events_agg, on="record_id", how="left", validate="one_to_one")
assert len(df_ready) == len(df_clean)  # 45.120 == 45.120 (0 fan-out)
```
