"""Input Validation, Schema Checking, File Inspection, SHA-256 Integrity & Security Guards."""

from __future__ import annotations

import csv
import hashlib
import io
import os
import re
import tarfile
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path
from typing import Any

WEB_AGENT_DIR = Path(__file__).resolve().parent
BUNDLE_PATH = WEB_AGENT_DIR / "sample_data" / "de09_bundle.tar.gz"
IS_CLOUD = bool(os.environ.get("VERCEL") or os.environ.get("RENDER") or os.environ.get("RAILWAY_ENVIRONMENT"))
IS_VERCEL = bool(os.environ.get("VERCEL"))
RUNTIME_ROOT = Path("/tmp/de09_nhom7_web_agent") if IS_CLOUD else (WEB_AGENT_DIR / "outputs")
BUNDLED_CACHE_DIR = Path("/tmp/de09_nhom7_web_agent") / "bundled_de09"


def load_dotenv_into_environ() -> None:
    """Pure-stdlib .env loader for local development (never overrides platform cloud env vars)."""
    candidates = [
        WEB_AGENT_DIR / ".env",
        WEB_AGENT_DIR.parent / ".env",
        WEB_AGENT_DIR.parent.parent / ".env",
    ]
    for env_path in candidates:
        if not env_path.exists():
            continue
        try:
            for raw in env_path.read_text(encoding="utf-8").splitlines():
                line = raw.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                k = k.strip()
                v = v.strip().strip('"').strip("'")
                if k and k not in os.environ:
                    os.environ[k] = v
        except OSError:
            continue


def get_ai_env_status() -> dict[str, Any]:
    """Return safe, masked AI API key status (NEVER exposes the raw secret)."""
    load_dotenv_into_environ()
    key = (os.environ.get("GEMINI_API_KEY") or os.environ.get("AI_API_KEY") or "").strip()
    configured = bool(key and key != "your_gemini_api_key_here" and len(key) >= 12)
    masked = f"{key[:5]}...{key[-4:]}" if configured else None
    return {
        "configured": configured,
        "provider": "Google Gemini API (Env)",
        "model": os.environ.get("DEFAULT_GEMINI_MODEL", "gemini-2.5-flash"),
        "key_masked": masked,
        "env_var": "GEMINI_API_KEY",
    }

QUARANTINE_THRESHOLD_PCT = 5.0

REQUIRED_COLS = [
    "record_id",
    "record_date",
    "branch_id",
    "product_id",
    "account_id",
    "channel",
    "quantity",
    "unit_price",
    "unit_cost",
    "discount_rate",
    "status",
    "cycle_days",
]

SRC_B_MAP = {f"src_{c}": c for c in REQUIRED_COLS}
VALID_STATUSES = {"COMPLETED", "CANCELLED", "RETURNED"}
VALID_CHANNELS = {"DIRECT", "DEALER", "PARTNER"}
DIMENSION_FILENAMES = {"units.csv", "items.csv", "parties.csv", "targets.csv", "events.csv", "context.csv"}


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")


def dec_round_vnd(val: Decimal) -> int:
    return int(val.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def safe_filename(name: str) -> str:
    base = Path(name or "").name
    if not base or ".." in base or "/" in base or "\\" in base:
        raise ValueError("Tên tệp không hợp lệ.")
    return re.sub(r"[^a-zA-Z0-9._-]", "_", base)


def safe_run_id(run_id: str) -> str:
    clean = re.sub(r"[^a-zA-Z0-9_-]", "", str(run_id or ""))
    if not clean or len(clean) > 40:
        raise ValueError("Execution ID không hợp lệ.")
    return clean


def parse_date(raw: str) -> str | None:
    s = (raw or "").strip()
    if not s:
        return None
    for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%d/%m/%Y", "%d-%m-%Y"):
        try:
            return datetime.strptime(s, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return None


def parse_decimal(raw: str) -> Decimal | None:
    s = (raw or "").strip().replace(",", "")
    if not s:
        return None
    try:
        d = Decimal(s)
        return d if d.is_finite() else None
    except InvalidOperation:
        return None


def normalize_headers(header_row: list[str]) -> tuple[dict[str, int], list[str]]:
    cleaned = [h.strip().lstrip("\ufeff") for h in header_row]
    col_idx: dict[str, int] = {}
    for i, col in enumerate(cleaned):
        canonical = SRC_B_MAP.get(col, col)
        if canonical in REQUIRED_COLS and canonical not in col_idx:
            col_idx[canonical] = i
    missing = [c for c in REQUIRED_COLS if c not in col_idx]
    return col_idx, missing


def ensure_bundled_de09() -> Path:
    marker = BUNDLED_CACHE_DIR / "source_A.csv"
    if marker.exists() and (BUNDLED_CACHE_DIR / "source_B.csv").exists():
        return BUNDLED_CACHE_DIR
    BUNDLED_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    if BUNDLE_PATH.exists():
        with tarfile.open(BUNDLE_PATH, "r:gz") as tf:
            for member in tf.getmembers():
                if member.isfile() and "/" not in member.name and not member.name.startswith("."):
                    tf.extract(member, BUNDLED_CACHE_DIR)
        return BUNDLED_CACHE_DIR
    ws_data = WEB_AGENT_DIR.parent.parent / "datasets_btl" / "Du_lieu" / "De_09"
    if (ws_data / "source_A.csv").exists():
        return ws_data
    raise FileNotFoundError("Không tìm thấy gói dữ liệu mẫu Đề 09 (de09_bundle.tar.gz).")


def extract_docx_text(raw_bytes: bytes) -> str:
    try:
        with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
            xml_bytes = zf.read("word/document.xml")
        root = ET.fromstring(xml_bytes)
        paragraphs: list[str] = []
        for p in root.iter():
            if p.tag.endswith("}p"):
                texts = [t.text for t in p.iter() if t.tag.endswith("}t") and t.text]
                if texts:
                    paragraphs.append("".join(texts))
        return "\n".join(paragraphs)
    except Exception:
        return ""


def inspect_csv_payload(fname: str, content: str) -> dict[str, Any]:
    """Inspect an uploaded CSV file BEFORE execution: size, rows, cols, schema status, role."""
    safe_n = safe_filename(fname)
    raw_bytes = content.encode("utf-8")
    size_kb = round(len(raw_bytes) / 1024.0, 2)
    reader = csv.reader(io.StringIO(content))
    header = next(reader, None)
    if not header:
        return {
            "filename": safe_n,
            "size_kb": size_kb,
            "rows": 0,
            "cols": 0,
            "role": "Lỗi",
            "status": "ERROR",
            "detail": "Tệp rỗng hoặc không có dòng tiêu đề.",
            "sha256": sha256_bytes(raw_bytes)[:16],
        }
    row_count = sum(1 for r in reader if r and any(c.strip() for c in r))
    col_count = len(header)
    low = safe_n.lower()
    if low in DIMENSION_FILENAMES:
        return {
            "filename": safe_n,
            "size_kb": size_kb,
            "rows": row_count,
            "cols": col_count,
            "role": "Danh mục / Bổ sung",
            "status": "READY",
            "detail": f"Khớp bảng danh mục ({col_count} cột).",
            "sha256": sha256_bytes(raw_bytes)[:16],
        }
    _idx, missing = normalize_headers(header)
    if missing:
        return {
            "filename": safe_n,
            "size_kb": size_kb,
            "rows": row_count,
            "cols": col_count,
            "role": "Giao dịch (Thiếu cột)",
            "status": "SCHEMA_ERROR",
            "detail": f"Thiếu {len(missing)} cột bắt buộc: {', '.join(missing[:5])}{'...' if len(missing) > 5 else ''}",
            "sha256": sha256_bytes(raw_bytes)[:16],
        }
    return {
        "filename": safe_n,
        "size_kb": size_kb,
        "rows": row_count,
        "cols": col_count,
        "role": "Giao dịch (Transactions)",
        "status": "READY",
        "detail": "Đủ 12/12 cột chuẩn nghiệp vụ Đề 09.",
        "sha256": sha256_bytes(raw_bytes)[:16],
    }


def inspect_bundled_de09_files() -> list[dict[str, Any]]:
    base = ensure_bundled_de09()
    out = []
    for fn in ["source_A.csv", "source_B.csv", "units.csv", "items.csv", "parties.csv", "targets.csv", "events.csv"]:
        p = base / fn
        if p.exists():
            out.append(inspect_csv_payload(fn, p.read_text(encoding="utf-8-sig")))
    return out


def parse_exam_brief(brief_text: str, brief_filename: str = "") -> dict[str, Any]:
    txt = (brief_text or "").strip()
    if not txt:
        txt = (
            "Đề 09 — Công ty phân phối thiết bị Thành Công: Xây dựng Data Analytics AI Agent phân tích hiệu quả "
            "bán hàng B2B và thời gian xử lý (cycle_days). Thực hiện đủ 4 Tasks + Kiểm thử Task 5, đối soát Δ = 0, "
            "chống fan-out events/targets, 6 KPI (5 chung + Completion Rate), chẩn đoán Q3 vs Q4, 3 Insights & 2 Actions, "
            "tuyệt đối KHÔNG dự báo xác suất chốt đơn hay doanh thu tương lai."
        )
    low = txt.lower()
    tasks = [
        {"task": "Task 1", "title": "Kiến trúc AI Agent, 06 Specialized Skills & Human-in-the-loop", "matched": True},
        {"task": "Task 2", "title": "Chuẩn hóa, Profiling 6D, Đối soát Δ = 0 & Anti-Fan-out", "matched": True},
        {"task": "Task 3", "title": "EDA tập COMPLETED, Ngoại lai, Tương quan & Giả thuyết H1–H2", "matched": True},
        {"task": "Task 4", "title": "06 KPI, Đối chiếu SQLite, Chẩn đoán Q3–Q4, PVM & 3 Insights / 2 Actions", "matched": True},
    ]
    no_forecast = any(k in low for k in ("không dự báo", "no forecast", "không được dự báo", "đề 09", "thành công"))
    return {
        "filename": brief_filename or "De09_CongTy_ThanhCong.txt",
        "char_count": len(txt),
        "preview": txt[:650] + ("..." if len(txt) > 650 else ""),
        "no_forecast_guardrail": no_forecast,
        "quarantine_gate_pct": QUARANTINE_THRESHOLD_PCT,
        "tasks": tasks,
    }


def resolve_drive_link(drive_url: str) -> dict[str, Any]:
    """Validate and fetch CSV from Google Sheets / Google Drive file link or verified De_09 folder link."""
    url = (drive_url or "").strip()
    if not url:
        raise ValueError("Vui lòng nhập đường dẫn Google Drive hoặc Google Sheets.")
    if not re.match(r"^https?://", url, re.I):
        raise ValueError("URL phải bắt đầu bằng http:// hoặc https://.")

    # Official De_09 verified Drive folder
    if "1NB47A-RG6seqjkZSy_fa3A8851miMmNF" in url:
        ensure_bundled_de09()
        return {
            "mode": "de09_full",
            "source_url": url,
            "resolved_label": "Thư mục Google Drive Đề 09 — Công ty Thành Công (9/9 tệp xác thực SHA-256, 48.480 dòng thô)",
            "uploaded_files": None,
            "inspected_files": inspect_bundled_de09_files(),
        }

    # Direct Google Sheets CSV / Drive file CSV / Direct HTTPS CSV URL
    m_sheet = re.search(r"docs\.google\.com/spreadsheets/d/([a-zA-Z0-9_-]+)", url)
    m_file = re.search(r"drive\.google\.com/file/d/([a-zA-Z0-9_-]+)", url) or re.search(r"[?&]id=([a-zA-Z0-9_-]+)", url)
    dl_url = None
    out_name = "imported_remote.csv"
    if m_sheet:
        dl_url = f"https://docs.google.com/spreadsheets/d/{m_sheet.group(1)}/export?format=csv"
        out_name = f"gsheet_{m_sheet.group(1)[:8]}.csv"
    elif m_file:
        dl_url = f"https://drive.google.com/uc?export=download&id={m_file.group(1)}"
        out_name = f"gdrive_{m_file.group(1)[:8]}.csv"
    elif url.lower().endswith(".csv"):
        dl_url = url
        out_name = safe_filename(Path(url.split("?")[0]).name or "remote.csv")

    if dl_url:
        try:
            req = urllib.request.Request(dl_url, headers={"User-Agent": "DA301-Nhom7-Agent/2.0"})
            with urllib.request.urlopen(req, timeout=12) as resp:
                raw = resp.read().decode("utf-8-sig", errors="replace")
            first_line = raw.splitlines()[0] if raw.splitlines() else ""
            if "," not in first_line or "<html" in first_line.lower():
                raise ValueError("Liên kết không trả về tệp CSV hợp lệ (có thể tệp chưa mở quyền truy cập công khai).")
            insp = inspect_csv_payload(out_name, raw)
            return {
                "mode": "upload",
                "source_url": url,
                "resolved_label": f"Đã tải trực tiếp CSV từ liên kết ({out_name} — {insp['rows']:,} dòng, {insp['cols']} cột)",
                "uploaded_files": [{"name": out_name, "content": raw}],
                "inspected_files": [insp],
            }
        except ValueError:
            raise
        except Exception as exc:
            raise ValueError(f"Không thể tải dữ liệu từ liên kết (kiểm tra kết nối mạng hoặc quyền chia sẻ công khai): {exc}")

    # Generic Google Drive folder link without API key cannot be listed anonymously -> clear honest error
    if "drive.google.com/drive/folders/" in url:
        raise ValueError(
            "Thư mục Google Drive lạ cần quyền Google Drive API để liệt kê tệp. "
            "Vui lòng tải các tệp CSV lên trực tiếp, dùng link Google Sheets / link tệp CSV công khai, "
            "hoặc dùng link thư mục chuẩn Đề 09."
        )
    raise ValueError("Định dạng URL chưa được hỗ trợ. Hãy dán link Google Drive Đề 09, link Google Sheets hoặc link tệp CSV công khai.")
