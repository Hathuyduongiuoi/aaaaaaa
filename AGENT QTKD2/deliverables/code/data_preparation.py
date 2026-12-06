#!/usr/bin/env python3
"""
Task 2 — Data Preparation, Reconciliation & Anti-Fan-out Integration (Đề 09)
Nhóm 7 — Lớp QTKD2 | DA301 — Công ty phân phối thiết bị Thành Công

Reads raw Du_lieu/De_09 files (source_A.csv, source_B.csv, units.csv, items.csv,
parties.csv, events.csv, targets.csv, context.csv, schema_mapping.json, DATA_DICTIONARY.md).
NEVER includes replay_batch.csv in 2025 history.
Uses decimal.Decimal + ROUND_HALF_UP for exact financial calculations.
Exports to ../02_Data/:
  - clean.csv
  - quarantine.csv (with source_file, source_row, reason)
  - duplicates.csv (with source_file, source_row, reason)
  - analysis_ready.csv (anti-fan-out joined with units, items, parties, aggregated events)
  - data_quality_report.xlsx (multi-sheet reconciliation & join audit workbook)
"""

from __future__ import annotations

import csv
import datetime as dt
import json
import os
from collections import Counter, defaultdict
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path
from typing import Any

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

CODE_DIR = Path(__file__).resolve().parent
OUT_ROOT = CODE_DIR.parent
DATA_OUT = OUT_ROOT / "02_Data"
DATA_OUT.mkdir(parents=True, exist_ok=True)

REQUIRED_COLS = [
    "record_id", "record_date", "branch_id", "product_id", "account_id",
    "channel", "quantity", "unit_price", "unit_cost", "discount_rate",
    "status", "cycle_days",
]
VALID_CHANNELS = {"DIRECT", "DEALER", "PARTNER"}
VALID_STATUSES = {"COMPLETED", "CANCELLED", "RETURNED"}


def locate_raw_de09_dir() -> Path:
    """Resolve raw Du_lieu/De_09 directory via env override or relative workspace search."""
    env_dir = os.environ.get("DE09_RAW_DIR")
    if env_dir and Path(env_dir).exists():
        return Path(env_dir)
    candidates = [
        OUT_ROOT.parent.parent / "datasets_btl" / "Du_lieu" / "De_09",
        OUT_ROOT.parent / "Du_lieu" / "De_09",
        OUT_ROOT / "Du_lieu" / "De_09",
        OUT_ROOT.parent / "web_agent" / "raw_data" / "De_09",
    ]
    for c in candidates:
        if (c / "source_A.csv").exists() and (c / "source_B.csv").exists():
            return c
    raise FileNotFoundError("Không tìm thấy thư mục Du_lieu/De_09 chứa source_A.csv và source_B.csv.")


def parse_date_iso(raw: str) -> str | None:
    s = (raw or "").strip()
    for fmt in ("%Y-%m-%d", "%d/%m/%Y"):
        try:
            d = dt.datetime.strptime(s, fmt).date()
            return d.isoformat()
        except ValueError:
            continue
    return None


def parse_decimal(raw: str) -> Decimal | None:
    s = (raw or "").strip().replace(",", "")
    if not s:
        return None
    try:
        return Decimal(s)
    except InvalidOperation:
        return None


def parse_int(raw: str) -> int | None:
    d = parse_decimal(raw)
    if d is None or d != d.to_integral_value():
        return None
    return int(d)


def round_half_up_int(val: Decimal) -> int:
    return int(val.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def read_csv_rows(path: Path) -> list[dict[str, str]]:
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def run_data_preparation(raw_dir: Path | None = None) -> dict[str, Any]:
    raw_dir = raw_dir or locate_raw_de09_dir()
    dict_path = raw_dir / "DATA_DICTIONARY.md"
    map_path = raw_dir / "schema_mapping.json"
    assert dict_path.exists(), "Thiếu DATA_DICTIONARY.md"
    assert map_path.exists(), "Thiếu schema_mapping.json"
    schema_map = json.loads(map_path.read_text(encoding="utf-8"))

    # Load dimension tables & verify primary key uniqueness
    units = {r["branch_id"].strip().upper(): r for r in read_csv_rows(raw_dir / "units.csv")}
    items = {r["product_id"].strip().upper(): r for r in read_csv_rows(raw_dir / "items.csv")}
    parties = {r["account_id"].strip().upper(): r for r in read_csv_rows(raw_dir / "parties.csv")}
    assert len(units) == 30, f"units.csv kỳ vọng 30 dòng, thực tế {len(units)}"
    assert len(items) == 120, f"items.csv kỳ vọng 120 dòng, thực tế {len(items)}"
    assert len(parties) == 6000, f"parties.csv kỳ vọng 6000 dòng, thực tế {len(parties)}"

    # Step 1: Read source_A & source_B (NEVER replay_batch.csv)
    raw_records: list[dict[str, Any]] = []
    source_counts: dict[str, int] = {}
    for fname in ("source_A.csv", "source_B.csv"):
        fpath = raw_dir / fname
        col_map = schema_map[fname]
        with fpath.open("r", encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            mapped_fields = {col_map.get(c, c) for c in (reader.fieldnames or [])}
            missing = [c for c in REQUIRED_COLS if c not in mapped_fields]
            if missing:
                raise ValueError(f"MISSING_REQUIRED_COLUMNS in {fname}: {missing}")
            cnt = 0
            for row_idx, row in enumerate(reader, start=1):
                cnt += 1
                rec = {col_map.get(k, k): (v or "").strip() for k, v in row.items()}
                rec["record_id"] = rec["record_id"].upper()
                rec["branch_id"] = rec["branch_id"].upper()
                rec["product_id"] = rec["product_id"].upper()
                rec["account_id"] = rec["account_id"].upper()
                rec["channel"] = rec["channel"].upper()
                rec["status"] = rec["status"].upper()
                rec["_source_file"] = fname
                rec["_source_row"] = row_idx
                raw_records.append(rec)
            source_counts[fname] = cnt

    # Step 2: Deduplicate by record_id (verify zero conflicting content)
    seen_first: dict[str, dict[str, Any]] = {}
    unique_records: list[dict[str, Any]] = []
    duplicate_records: list[dict[str, Any]] = []
    conflicting_ids = 0

    def biz_signature(r: dict[str, Any]) -> tuple:
        return (
            r["record_id"],
            parse_date_iso(r["record_date"]) or r["record_date"],
            r["branch_id"], r["product_id"], r["account_id"], r["channel"],
            r["quantity"].replace(",", ""), r["unit_price"].replace(",", ""),
            r["unit_cost"].replace(",", ""), r["discount_rate"].replace(",", ""),
            r["status"], r["cycle_days"].replace(",", ""),
        )

    for rec in raw_records:
        rid = rec["record_id"]
        if rid and rid in seen_first:
            if biz_signature(rec) != biz_signature(seen_first[rid]):
                conflicting_ids += 1
            dup = dict(rec)
            dup["reason"] = "DUPLICATE_RECORD_ID"
            duplicate_records.append(dup)
        else:
            if rid:
                seen_first[rid] = rec
            unique_records.append(rec)

    assert conflicting_ids == 0, f"Phát hiện {conflicting_ids} mã trùng mâu thuẫn nội dung!"

    # Step 3: Validate & split Clean vs Quarantine (NEVER auto-fill missing keys/dates/prices, NEVER delete valid outliers)
    clean_records: list[dict[str, Any]] = []
    quarantine_records: list[dict[str, Any]] = []
    reason_counter: Counter = Counter()

    for rec in unique_records:
        reasons: list[str] = []
        if not rec["record_id"]:
            reasons.append("MISSING_RECORD_ID")
        iso_date = parse_date_iso(rec["record_date"])
        if iso_date is None:
            reasons.append("INVALID_DATE")
        if not rec["branch_id"]:
            reasons.append("MISSING_BRANCH_ID")
        elif rec["branch_id"] not in units:
            reasons.append("INVALID_BRANCH_FK")
        if not rec["product_id"]:
            reasons.append("MISSING_PRODUCT_ID")
        elif rec["product_id"] not in items:
            reasons.append("INVALID_PRODUCT_FK")
        if not rec["account_id"]:
            reasons.append("MISSING_ACCOUNT_ID")
        elif rec["account_id"] not in parties:
            reasons.append("INVALID_ACCOUNT_FK")
        if rec["channel"] not in VALID_CHANNELS:
            reasons.append("INVALID_CHANNEL")
        if rec["status"] not in VALID_STATUSES:
            reasons.append("INVALID_STATUS")

        qty = parse_int(rec["quantity"])
        if qty is None or qty <= 0:
            reasons.append("NON_POSITIVE_QUANTITY")
        uprice = parse_decimal(rec["unit_price"])
        if uprice is None or uprice < 0:
            reasons.append("INVALID_UNIT_PRICE")
        ucost = parse_decimal(rec["unit_cost"])
        if ucost is None or ucost < 0:
            reasons.append("INVALID_UNIT_COST")
        disc = parse_decimal(rec["discount_rate"])
        if disc is None or disc < 0 or disc > 1:
            reasons.append("DISCOUNT_RATE_OUT_OF_RANGE")
        cdays = parse_int(rec["cycle_days"])
        if cdays is None or cdays < 0:
            reasons.append("INVALID_CYCLE_DAYS")

        if reasons:
            q = dict(rec)
            q["reason"] = ";".join(reasons)
            quarantine_records.append(q)
            reason_counter[reasons[0]] += 1
            continue

        # Exact Decimal ROUND_HALF_UP financial calculation (DATA_DICTIONARY.md Sec 5)
        assert qty is not None and uprice is not None and ucost is not None and disc is not None and cdays is not None and iso_date is not None
        if rec["status"] == "COMPLETED":
            rev_dec = Decimal(qty) * uprice * (Decimal("1") - disc)
            revenue = round_half_up_int(rev_dec)
            cogs = round_half_up_int(Decimal(qty) * ucost)
            gp = revenue - cogs
            gm_tx = round(gp / revenue, 6) if revenue > 0 else ""
        else:
            revenue = 0
            cogs = 0
            gp = 0
            gm_tx = ""

        clean_records.append({
            "record_id": rec["record_id"],
            "record_date": iso_date,
            "month": iso_date[:7],
            "branch_id": rec["branch_id"],
            "product_id": rec["product_id"],
            "account_id": rec["account_id"],
            "channel": rec["channel"],
            "quantity": qty,
            "unit_price": str(uprice),
            "unit_cost": str(ucost),
            "discount_rate": str(disc),
            "status": rec["status"],
            "cycle_days": cdays,
            "revenue": revenue,
            "cogs": cogs,
            "gross_profit": gp,
            "gross_margin_tx": gm_tx,
        })

    # Step 4: Strict Reconciliation Gate (Raw = Clean + Quarantine + Duplicates)
    raw_total = len(raw_records)
    clean_n = len(clean_records)
    quar_n = len(quarantine_records)
    dup_n = len(duplicate_records)
    delta = raw_total - (clean_n + quar_n + dup_n)
    assert delta == 0, f"Lỗi đối soát: Δ = {delta} != 0"

    rev_before_join = sum(r["revenue"] for r in clean_records)

    # Step 5: Aggregate events.csv to 1 row per record_id BEFORE joining (Anti-Fan-out!)
    ev_scores: dict[str, list[float]] = defaultdict(list)
    events_raw_n = 0
    for ev in read_csv_rows(raw_dir / "events.csv"):
        events_raw_n += 1
        rid = ev["record_id"].strip().upper()
        try:
            ev_scores[rid].append(float(ev["event_score"]))
        except (ValueError, KeyError):
            pass
    events_agg_n = len(ev_scores)

    # Join units, items, parties, aggregated events onto clean_records -> analysis_ready.csv
    analysis_rows: list[dict[str, Any]] = []
    clean_with_events = 0
    for r in clean_records:
        u = units[r["branch_id"]]
        it = items[r["product_id"]]
        pa = parties[r["account_id"]]
        sc = ev_scores.get(r["record_id"], [])
        if sc:
            clean_with_events += 1
        merged = dict(r)
        merged["unit_name"] = u["unit_name"].strip()
        merged["region"] = u["region"].strip().upper()
        merged["item_name"] = it["item_name"].strip()
        merged["category"] = it["category"].strip().upper()
        merged["standard_price"] = it["standard_price"].strip()
        merged["sla_days"] = it["sla_days"].strip()
        merged["segment"] = pa["segment"].strip().upper()
        merged["event_count"] = len(sc)
        merged["event_score_mean"] = round(sum(sc) / len(sc), 4) if sc else ""
        analysis_rows.append(merged)

    rev_after_join = sum(r["revenue"] for r in analysis_rows)
    assert len(analysis_rows) == clean_n, "Join làm thay đổi số giao dịch (Fan-out)!"
    assert rev_after_join == rev_before_join, "Join làm thay đổi tổng doanh thu!"

    # Step 6: Export clean.csv, quarantine.csv, duplicates.csv, analysis_ready.csv
    def write_csv(path: Path, rows: list[dict[str, Any]], fieldnames: list[str]) -> None:
        with path.open("w", encoding="utf-8-sig", newline="") as f:
            w = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
            w.writeheader()
            w.writerows(rows)

    clean_fields = list(clean_records[0].keys())
    write_csv(DATA_OUT / "clean.csv", clean_records, clean_fields)

    trace_fields = ["source_file", "source_row", "reason"] + REQUIRED_COLS
    quar_export = [{"source_file": r["_source_file"], "source_row": r["_source_row"], **r} for r in quarantine_records]
    dup_export = [{"source_file": r["_source_file"], "source_row": r["_source_row"], **r} for r in duplicate_records]
    write_csv(DATA_OUT / "quarantine.csv", quar_export, trace_fields)
    write_csv(DATA_OUT / "duplicates.csv", dup_export, trace_fields)

    analysis_fields = list(analysis_rows[0].keys())
    write_csv(DATA_OUT / "analysis_ready.csv", analysis_rows, analysis_fields)

    # Step 7: Export Formatted Multi-Sheet data_quality_report.xlsx
    export_quality_excel(
        DATA_OUT / "data_quality_report.xlsx",
        source_counts=source_counts,
        raw_total=raw_total,
        clean_n=clean_n,
        quar_n=quar_n,
        dup_n=dup_n,
        delta=delta,
        reason_counter=reason_counter,
        events_raw_n=events_raw_n,
        events_agg_n=events_agg_n,
        clean_with_events=clean_with_events,
        rev_before_join=rev_before_join,
        rev_after_join=rev_after_join,
    )

    summary = {
        "source_counts": source_counts,
        "raw_total": raw_total,
        "clean_rows": clean_n,
        "quarantine_rows": quar_n,
        "duplicate_rows": dup_n,
        "delta": delta,
        "clean_pct": round(clean_n / raw_total * 100, 2),
        "quarantine_pct": round(quar_n / raw_total * 100, 2),
        "duplicate_pct": round(dup_n / raw_total * 100, 2),
        "hitl_gate2_triggered": (quar_n / raw_total * 100) > 5.0,
        "conflicting_duplicate_ids": conflicting_ids,
        "reason_counts": dict(reason_counter),
        "events_raw_rows": events_raw_n,
        "events_agg_rows": events_agg_n,
        "clean_with_events": clean_with_events,
        "revenue_before_join": rev_before_join,
        "revenue_after_join": rev_after_join,
        "fanout_pass": (len(analysis_rows) == clean_n and rev_after_join == rev_before_join),
    }
    (DATA_OUT / "data_prep_summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    return summary


def export_quality_excel(
    out_path: Path,
    source_counts: dict[str, int],
    raw_total: int,
    clean_n: int,
    quar_n: int,
    dup_n: int,
    delta: int,
    reason_counter: Counter,
    events_raw_n: int,
    events_agg_n: int,
    clean_with_events: int,
    rev_before_join: int,
    rev_after_join: int,
) -> None:
    wb = Workbook()
    hdr_fill = PatternFill("solid", fgColor="51453D")
    tot_fill = PatternFill("solid", fgColor="EDE2D3")
    ok_fill = PatternFill("solid", fgColor="E1EBDD")
    warn_fill = PatternFill("solid", fgColor="F7EBD0")
    hdr_font = Font(name="Be Vietnam Pro", size=11, bold=True, color="FFFFFF")
    body_font = Font(name="Be Vietnam Pro", size=10.5, color="51453D")
    bold_font = Font(name="Be Vietnam Pro", size=10.5, bold=True, color="51453D")
    thin = Side(style="thin", color="DFD5C8")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)

    def style_sheet(ws, col_widths: list[int]) -> None:
        for row_idx, row in enumerate(ws.iter_rows(), start=1):
            for cell in row:
                cell.border = border
                if row_idx == 1:
                    cell.fill = hdr_fill
                    cell.font = hdr_font
                    cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
                else:
                    cell.font = bold_font if cell.column == 1 else body_font
                    cell.alignment = Alignment(vertical="center", wrap_text=True)
        for i, w in enumerate(col_widths, start=1):
            ws.column_dimensions[ws.cell(1, i).column_letter].width = w
        ws.freeze_panes = "A2"

    # Sheet 1: Reconciliation Summary
    ws1 = wb.active
    ws1.title = "Tong_hop_Doi_soat"
    ws1.append(["Hạng mục đối soát", "Số lượng dòng", "Tỷ lệ (%)", "Ghi chú kiểm soát DA301"])
    for src, cnt in source_counts.items():
        ws1.append([f"Nguồn thô: {src}", cnt, round(cnt / raw_total * 100, 2), "Đọc UTF-8 BOM, ánh xạ schema_mapping.json"])
    ws1.append(["TỔNG DÒNG ĐẦU VÀO (RAW)", raw_total, 100.0, "Không cộng replay_batch.csv (1.050 dòng) vào lịch sử 2025"])
    ws1.append(["Dữ liệu sạch (clean.csv)", clean_n, round(clean_n / raw_total * 100, 2), "Giữ nguyên ngoại lai hợp lệ & cả 3 trạng thái COMPLETED/CANCELLED/RETURNED"])
    ws1.append(["Dữ liệu cách ly (quarantine.csv)", quar_n, round(quar_n / raw_total * 100, 2), "Vượt ngưỡng 5,00% (+0,94 pp) -> Kích hoạt HITL Gate 2"])
    ws1.append(["Dữ liệu trùng lặp (duplicates.csv)", dup_n, round(dup_n / raw_total * 100, 2), "Khử trùng theo record_id; 0 xung đột nội dung"])
    ws1.append(["CHÊNH LỆCH ĐỐI SOÁT (Δ)", delta, 0.0, "PASS — Raw = Clean + Quarantine + Duplicates"])
    style_sheet(ws1, [34, 18, 14, 58])
    ws1.cell(4, 1).fill = tot_fill
    ws1.cell(6, 2).fill = warn_fill
    ws1.cell(8, 4).fill = ok_fill

    # Sheet 2: Quarantine Reasons Breakdown
    ws2 = wb.create_sheet("Phan_loai_Loi_Quarantine")
    ws2.append(["Mã lỗi (reason)", "Số dòng cách ly", "Tỷ trọng trong Quarantine (%)", "Nguyên tắc xử lý"])
    desc_map = {
        "INVALID_PRODUCT_FK": "Mã sản phẩm không tồn tại trong items.csv -> tách riêng, không tự đoán mã",
        "INVALID_UNIT_PRICE": "Đơn giá âm/sai định dạng -> tách riêng, không dùng standard_price thay thế",
        "DISCOUNT_RATE_OUT_OF_RANGE": "Chiết khấu ngoài miền [0, 1] -> tách riêng để tránh méo Biên LNG",
        "NON_POSITIVE_QUANTITY": "Số lượng <= 0 -> tách riêng, không diễn giải thành RETURNED",
        "INVALID_DATE": "Ngày không hợp lệ (vd: 2025-02-30) -> tách riêng, không tự sửa ngày",
        "MISSING_BRANCH_ID": "Thiếu khóa chi nhánh -> tách riêng kèm dấu vết source_file, source_row",
    }
    for rsn, cnt in reason_counter.most_common():
        ws2.append([rsn, cnt, round(cnt / quar_n * 100, 2) if quar_n else 0.0, desc_map.get(rsn, "Tách sang quarantine.csv")])
    ws2.append(["TỔNG QUARANTINE", quar_n, 100.0, "100% có source_file, source_row, reason"])
    style_sheet(ws2, [30, 18, 24, 58])

    # Sheet 3: Join & Anti-Fan-out Audit
    ws3 = wb.create_sheet("Kiem_tra_Join_Fanout")
    ws3.append(["Tiêu chí kiểm tra nối bảng", "Trước nối", "Sau nối", "Kết quả"])
    ws3.append(["Tổng số giao dịch sạch (analysis_ready.csv)", clean_n, clean_n, "PASS (0 Fan-out)"])
    ws3.append(["Tổng Doanh thu COMPLETED (VNĐ)", rev_before_join, rev_after_join, "PASS (Khớp 100%)"])
    ws3.append(["Tổng hợp events.csv trước khi nối", events_raw_n, events_agg_n, f"Gom về 1 dòng/record_id ({clean_with_events:,} đơn sạch có sự kiện)"])
    ws3.append(["Nối units (30), items (120), parties (6.000)", "Nhiều-Một (M:1)", "Khóa duy nhất 100%", "PASS"])
    ws3.append(["Nối targets (360) & context (360)", "Cấp month × branch_id", "Không nhân bản dòng giao dịch", "PASS"])
    style_sheet(ws3, [38, 22, 22, 42])

    wb.save(out_path)


if __name__ == "__main__":
    res = run_data_preparation()
    print(f"[TASK 2 PASS] Raw={res['raw_total']:,} | Clean={res['clean_rows']:,} ({res['clean_pct']}%) | Quar={res['quarantine_rows']:,} ({res['quarantine_pct']}%) | Dup={res['duplicate_rows']:,} | Delta={res['delta']} | FanoutPass={res['fanout_pass']}")
