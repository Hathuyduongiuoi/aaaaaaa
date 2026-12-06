"""Independent SQLite3 Verification Database Engine (Checkpoint 3 — Zero-Tolerance Cross-Check)."""

from __future__ import annotations

import sqlite3
from typing import Any


def run_independent_sqlite_crosscheck(
    clean_rows: list[dict[str, Any]],
    targets: dict[tuple[str, str], int],
    python_kpis_fy: dict[str, Any],
) -> dict[str, Any]:
    """Load clean transactions & targets into a fresh in-memory SQLite3 DB and recompute all 6 KPIs independently.
    Returns PASS ONLY when every single KPI matches Python calculation with diff == 0.
    """
    conn = sqlite3.connect(":memory:")
    cur = conn.cursor()
    cur.execute(
        "CREATE TABLE transactions ("
        "record_id TEXT PRIMARY KEY, month TEXT, branch_id TEXT, status TEXT, "
        "revenue INTEGER, gross_profit INTEGER)"
    )
    cur.executemany(
        "INSERT INTO transactions VALUES (?, ?, ?, ?, ?, ?)",
        [
            (r["record_id"], r["month"], r["branch_id"], r["status"], int(r["revenue"]), int(r["gross_profit"]))
            for r in clean_rows
        ],
    )
    cur.execute("CREATE TABLE targets (month TEXT, branch_id TEXT, revenue_target INTEGER)")
    cur.executemany(
        "INSERT INTO targets VALUES (?, ?, ?)",
        [(m, b, int(v)) for (m, b), v in targets.items()],
    )

    sql_rev, sql_gp, sql_comp, sql_all = cur.execute(
        "SELECT "
        "COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN revenue ELSE 0 END), 0), "
        "COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN gross_profit ELSE 0 END), 0), "
        "COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END), 0), "
        "COUNT(*) "
        "FROM transactions"
    ).fetchone()

    sql_tgt = cur.execute(
        "SELECT COALESCE(SUM(revenue_target), 0) FROM targets "
        "WHERE month IN (SELECT DISTINCT month FROM transactions)"
    ).fetchone()[0]
    conn.close()

    sql_gm = round(sql_gp / sql_rev * 100.0, 4) if sql_rev > 0 else "NA"
    sql_aov = round(sql_rev / sql_comp, 2) if sql_comp > 0 else "NA"
    sql_cr = round(sql_comp / sql_all * 100.0, 4) if sql_all > 0 else "NA"
    sql_tach = round(sql_rev / sql_tgt * 100.0, 4) if sql_tgt > 0 else "NA"

    def _diff(a: Any, b: Any) -> float:
        if a == "NA" or b == "NA":
            return 0.0 if a == b else 999.0
        return round(abs(float(a) - float(b)), 6)

    specs = [
        ("Tổng Doanh thu (VNĐ)", python_kpis_fy["revenue"], sql_rev),
        ("Tổng Lợi nhuận gộp (VNĐ)", python_kpis_fy["gross_profit"], sql_gp),
        ("Biên Lợi nhuận gộp (%)", python_kpis_fy["gross_margin_pct"], sql_gm),
        ("Giá trị GD hoàn tất TB — AOV (VNĐ)", python_kpis_fy["aov"], sql_aov),
        ("Tỷ lệ hoàn thành chỉ tiêu (%)", python_kpis_fy["target_achievement_pct"], sql_tach),
        ("Tỷ lệ hoàn tất — Completion Rate (%)", python_kpis_fy["completion_rate_pct"], sql_cr),
    ]

    rows = []
    for name, py_v, sq_v in specs:
        d = _diff(py_v, sq_v)
        rows.append(
            {
                "kpi": name,
                "python": py_v,
                "sqlite": sq_v,
                "diff": d,
                "status": "PASS" if d == 0 else "FAIL",
            }
        )

    all_pass = all(r["status"] == "PASS" for r in rows)
    return {
        "rows": rows,
        "all_pass": all_pass,
        "passed_count": sum(1 for r in rows if r["status"] == "PASS"),
        "total_count": len(rows),
    }
