# Nhóm 7 — Web AI Agent Phân tích Dữ liệu (DA301 | Đề 09: Công ty Thiết bị Thành Công)

Kho mã nguồn siêu gọn (**46 tệp**, **~10,5 MB**, 100% Python Standard Library), chạy mượt trên **mọi nền tảng online**: **Vercel**, **GitHub Pages**, **Netlify**, **Render**, **Railway** và **Localhost** — không bao giờ gặp lỗi `404`!

## Cấu trúc thư mục
```text
├── index.html              # Trang chủ Web AI Agent đặt ngay thư mục gốc (chạy được cả Vercel & GitHub Pages)
├── style.css / app.js      # Giao diện Soft Earth Premium 10 bước + bảng phân khúc KH + 06 biểu đồ cơ bản
├── de09_fallback.js        # Bộ dữ liệu kiểm chứng tự động dự phòng (chạy 100% mượt cả khi host tĩnh không có Python)
├── api/index.py            # Backend Python chuẩn Vercel (class handler(BaseHTTPRequestHandler))
├── skills/                 # 06 Specialized DA301 Skills (Prep, EDA, KPI, Perf, Diagnostics, Insights)
├── sample_data/            # Bộ dữ liệu chuẩn Đề 09 nén gọn (de09_bundle.tar.gz — 1,28 MB)
├── deliverables/           # Báo cáo A4 18 trang (DOCX/PDF/MD), Slide 12 trang, 06 biểu đồ, Excel & code Task 1–4
├── tests/                  # Bộ kiểm thử tự động 6/6 PASS (test_web_agent.py)
└── vercel.json / Procfile / render.yaml / railway.json
```

## 1. Đẩy lên GitHub
```bash
git push -u origin main
```

## 2. Mở Web Online (Chọn 1 trong 2 cách đều miễn phí & chạy ngay)
- **Cách 1 — GitHub Pages (nhanh nhất, không cần Vercel, 30 giây có link):**
  Trên repo GitHub → **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**. Chờ 30 giây mở link `https://<username>.github.io/<ten-repo>/`.
- **Cách 2 — Vercel:**
  Vào **Vercel → Add New Project → Import** repo GitHub → giữ nguyên **Framework Preset = Other**, **Root Directory = `./`**, **Output Directory = (để trống)** → thêm `GEMINI_API_KEY` trong Environment Variables → **Deploy**.

## 3. Chạy Local
```bash
python3 api/index.py --host 127.0.0.1 --port 8090
```
Mở trình duyệt tại: **http://127.0.0.1:8090**
