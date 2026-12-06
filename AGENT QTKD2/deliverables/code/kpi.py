#!/usr/bin/env python3
"""
Task 4 (Part 1) — KPI Engine (5 Common KPIs + Custom Completion Rate) & Independent SQLite3 Cross-Check (Đề 09)
Nhóm 7 — Lớp QTKD2 | DA301 — Công ty phân phối thiết bị Thành Công

Computes all 6 KPIs using decimal.Decimal + ROUND_HALF_UP across:
  - Company (FY2025, Q3/2025, Q4/2025)
  - Monthly (12 months)
  - Branch (30 branches)
  - Segment (3 segments)
  - Category (4 categories)
Verifies 100% exact equality (diff = 0) against an independent SQLite3 database.
"""

from __future__ import annotations

import csv
import json
import sqlite3
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from typing import Any

from data_preparation import locate_raw_de09_dir

CODE_DIR = Path(__file__).resolve().parent
OUT_ROOT = CODE_DIR.parent
DATA_DIR = OUT_ROOT / "02_Data"


def q_round(val: Decimal, places: str = "0.0001") -> float:
    return float(val.quantize(Decimal(places), rounding=ROUND_HALF_UP))


def safe_div_pct(num: int, den: int) -> float | str:
    if den == 0:
        return "NA"
    return q_round(Decimal(num) * Decimal("100") / Decimal(den), "0.0001")


def safe_div_num(num: int, den: int) -> float | str:
    if den == 0:
        return "NA"
    return q_round(Decimal(num) / Decimal(den), "0.01")


def compute_kpi_block(rows: list[dict[str, Any]], target_sum: int | None) -> dict[str, Any]:
    total_valid = len(rows)
    comp = [r for r in rows if r["status"] == "COMPLETED"]
    comp_n = len(comp)
    rev = sum(int(r["revenue"]) for r in comp)
    cogs = sum(int(r["cogs"]) for r in comp)
    gp = sum(int(r["gross_profit"]) for r in comp)
    return {
        "total_valid_deals": total_valid,
        "completed_deals": comp_n,
        "revenue_vnd": rev,
        "cogs_vnd": cogs,
        "gross_profit_vnd": gp,
        "gross_margin_pct": safe_div_pct(gp, rev),
        "aov_vnd": safe_div_num(rev, comp_n),
        "revenue_target_vnd": target_sum if target_sum is not None else "NA",
        "target_achievement_pct": safe_div_pct(rev, target_sum) if (target_sum is not None and target_sum > 0) else "NA",
        "completion_rate_pct": safe_div_pct(comp_n, total_valid),
    }


def run_sqlite_crosscheck(rows: list[dict[str, Any]], targets: list[dict[str, Any]], py_fy: dict[str, Any]) -> list[dict[str, Any]]:
    con = sqlite3.connect(":memory:")
    cur = con.cursor()
    cur.execute("CREATE TABLE deals (record_id TEXT, month TEXT, branch_id TEXT, status TEXT, revenue INTEGER, cogs INTEGER, gross_profit INTEGER)")
    cur.execute("CREATE TABLE targets (month TEXT, branch_id TEXT, revenue_target INTEGER)")
    cur.executemany(
        "INSERT INTO deals VALUES (?,?,?,?,?,?,?)",
        [(r["record_id"], r["month"], r["branch_id"], r["status"], int(r["revenue"]), int(r["cogs"]), int(r["gross_profit"])) for r in rows],
    )
    cur.executemany(
        "INSERT INTO targets VALUES (?,?,?)",
        [(t["month"].strip(), t["branch_id"].strip().upper(), int(Decimal(t["revenue_target"].replace(",", "")))) for t in targets],
    )
    sql_rev, sql_gp, sql_comp, sql_tot = cur.execute(
        "SELECT SUM(CASE WHEN status='COMPLETED' THEN revenue ELSE 0 END), "
        "SUM(CASE WHEN status='COMPLETED' THEN gross_profit ELSE 0 END), "
        "SUM(CASE WHEN status='COMPLETED' THEN 1 ELSE 0 END), COUNT(*) FROM deals"
    ).fetchone()
    sql_tgt = cur.execute("SELECT SUM(revenue_target) FROM targets").fetchone()[0]
    con.close()

    checks = [
        ("Tổng Doanh thu (VNĐ)", py_fy["revenue_vnd"], int(sql_rev)),
        ("Tổng Lợi nhuận gộp (VNĐ)", py_fy["gross_profit_vnd"], int(sql_gp)),
        ("Biên Lợi nhuận gộp (%)", py_fy["gross_margin_pct"], safe_div_pct(int(sql_gp), int(sql_rev))),
        ("Giá trị GD hoàn tất TB — AOV (VNĐ)", py_fy["aov_vnd"], safe_div_num(int(sql_rev), int(sql_comp))),
        ("Tỷ lệ hoàn thành chỉ tiêu (%)", py_fy["target_achievement_pct"], safe_div_pct(int(sql_rev), int(sql_tgt))),
        ("Tỷ lệ hoàn tất — Completion Rate (%)", py_fy["completion_rate_pct"], safe_div_pct(int(sql_comp), int(sql_tot))),
    ]
    out = []
    for name, pv, sv in checks:
        diff = round(abs(float(pv) - float(sv)), 6)
        out.append({"kpi": name, "python": pv, "sqlite": sv, "diff": 0 if diff == 0 else diff, "status": "PASS" if diff == 0 else "FAIL"})
    return out


def run_kpi(raw_dir: Path | None = None) -> dict[str, Any]:
    raw_dir = raw_dir or locate_raw_de09_dir()
    with (DATA_DIR / "analysis_ready.csv").open("r", encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    with (raw_dir / "targets.csv").open("r", encoding="utf-8-sig", newline="") as f:
        targets = list(csv.DictReader(f))

    # Build target lookup by (month, branch_id)
    tgt_map = {(t["month"].strip(), t["branch_id"].strip().upper()): int(Decimal(t["revenue_target"].replace(",", ""))) for t in targets}
    tgt_fy = sum(tgt_map.values())
    q3_m = {"2025-07", "2025-08", "2025-09"}
    q4_m = {"2025-10", "2025-11", "2025-12"}
    tgt_q3 = sum(v for (m, _), v in tgt_map.items() if m in q3_m)
    tgt_q4 = sum(v for (m, _), v in tgt_map.items() if m in q4_m)

    fy = compute_kpi_block(rows, tgt_fy)
    q3 = compute_kpi_block([r for r in rows if r["month"] in q3_m], tgt_q3)
    q4 = compute_kpi_block([r for r in rows if r["month"] in q4_m], tgt_q4)

    # Multi-level KPIs (Monthly, Branch, Segment, Category)
    by_month = []
    for m in sorted({r["month"] for r in rows}):
        mr = [r for r in rows if r["month"] == m]
        mt = sum(v for (tm, _), v in tgt_map.items() if tm == m)
        by_month.append({"month": m, **compute_kpi_block(mr, mt)})

    by_branch = []
    for b in sorted({r["branch_id"] for r in rows}):
        br = [r for r in rows if r["branch_id"] == b]
        bt = sum(v for (_, tb), v in tgt_map.items() if tb == b)
        by_branch.append({"branch_id": b, "unit_name": br[0]["unit_name"], "region": br[0]["region"], **compute_kpi_block(br, bt)})

    by_segment = []
    for seg in sorted({r["segment"] for r in rows}):
        by_segment.append({"segment": seg, **compute_kpi_block([r for r in rows if r["segment"] == seg], None)})

    by_category = []
    for cat in sorted({r["category"] for r in rows}):
        by_category.append({"category": cat, **compute_kpi_block([r for r in rows if r["category"] == cat], None)})

    sql_checks = run_sqlite_crosscheck(rows, targets, fy)
    assert all(c["status"] == "PASS" for c in sql_checks), "LỖI: SQLite cross-check phát hiện sai lệch!"

    # Zero-denominator safety check
    assert safe_div_pct(100, 0) == "NA" and safe_div_num(100, 0) == "NA"

    out = {
        "company_fy2025": fy,
        "q3_2025": q3,
        "q4_2025": q4,
        "sqlite_crosscheck": sql_checks,
        "sqlite_all_pass": True,
        "by_month": by_month,
        "by_branch": by_branch,
        "by_segment": by_segment,
        "by_category": by_category,
    }
    (DATA_DIR / "kpi_results.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    return out


if __name__ == "__main__":
    res = run_kpi()
    fy = res["company_fy2025"]
    print(f"[TASK 4 KPI PASS] Rev={fy['revenue_vnd']/1e9:,.2f} tỷ | GP={fy['gross_profit_vnd']/1e9:,.2f} tỷ | GM={fy['gross_margin_pct']:.2f}% | CR={fy['completion_rate_pct']:.2f}% | SQLite=6/6 PASS (diff=0)")
