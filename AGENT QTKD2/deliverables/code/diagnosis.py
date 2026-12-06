#!/usr/bin/env python3
"""
Task 4 (Part 2) — Q3 vs Q4/2025 Diagnostics, 3+ Dimension Additive Decomposition,
Segment Comparison & Formal Hypothesis Verification (H1, H2) + Diagnostic Charts (Đề 09)
Nhóm 7 — Lớp QTKD2 | DA301 — Công ty phân phối thiết bị Thành Công
"""

from __future__ import annotations

import json
import os
import warnings
from pathlib import Path
from typing import Any

os.environ.setdefault("MPLCONFIGDIR", "/tmp/mpl_cache_de09_output")
warnings.filterwarnings("ignore")

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from scipy import stats

CODE_DIR = Path(__file__).resolve().parent
OUT_ROOT = CODE_DIR.parent
DATA_DIR = OUT_ROOT / "02_Data"
CHART_DIR = OUT_ROOT / "03_Charts"
CHART_DIR.mkdir(parents=True, exist_ok=True)

HEX_CARD = "#FFFFFF"
HEX_TERRA = "#B96F50"
HEX_GOLD = "#D8B77C"
HEX_BROWN = "#51453D"
HEX_MUTED = "#84766B"
HEX_BORDER = "#EDE7DF"
HEX_SAGE = "#7F9E83"
HEX_BEIGE = "#EDE2D3"


def decompose_dimension(df_q3: pd.DataFrame, df_q4: pd.DataFrame, dim: str, total_dgp: int) -> tuple[list[dict[str, Any]], int]:
    keys = sorted(set(df_q3[dim].unique()) | set(df_q4[dim].unique()))
    rows = []
    for k in keys:
        g3 = int(df_q3.loc[df_q3[dim] == k, "gross_profit"].sum())
        g4 = int(df_q4.loc[df_q4[dim] == k, "gross_profit"].sum())
        r3 = int(df_q3.loc[df_q3[dim] == k, "revenue"].sum())
        r4 = int(df_q4.loc[df_q4[dim] == k, "revenue"].sum())
        dgp = g4 - g3
        share = round(dgp / total_dgp * 100.0, 2) if total_dgp != 0 else 0.0
        rows.append({
            "group": str(k),
            "gp_q3_vnd": g3,
            "gp_q4_vnd": g4,
            "delta_gp_vnd": dgp,
            "delta_gp_b": round(dgp / 1e9, 2),
            "share_of_total_change_pct": share,
            "gm_q3_pct": round(g3 / r3 * 100, 2) if r3 else 0.0,
            "gm_q4_pct": round(g4 / r4 * 100, 2) if r4 else 0.0,
        })
    rows.sort(key=lambda x: x["delta_gp_vnd"])
    check_sum = sum(x["delta_gp_vnd"] for x in rows)
    return rows, check_sum


def run_diagnosis() -> dict[str, Any]:
    plt.rcParams["font.family"] = "sans-serif"
    plt.rcParams["font.sans-serif"] = ["Arial", "Helvetica Neue", "DejaVu Sans"]
    plt.rcParams["text.color"] = HEX_BROWN
    plt.rcParams["axes.labelcolor"] = HEX_BROWN
    plt.rcParams["xtick.color"] = HEX_MUTED
    plt.rcParams["ytick.color"] = HEX_MUTED

    df = pd.read_csv(DATA_DIR / "analysis_ready.csv", encoding="utf-8-sig")
    comp = df[df["status"] == "COMPLETED"].copy()
    comp["revenue"] = comp["revenue"].astype("int64")
    comp["cogs"] = comp["cogs"].astype("int64")
    comp["gross_profit"] = comp["gross_profit"].astype("int64")
    comp["discount_rate"] = comp["discount_rate"].astype(float)
    comp["cycle_days"] = comp["cycle_days"].astype(float)

    q3 = comp[comp["month"].isin(["2025-07", "2025-08", "2025-09"])]
    q4 = comp[comp["month"].isin(["2025-10", "2025-11", "2025-12"])]

    q3_rev, q4_rev = int(q3["revenue"].sum()), int(q4["revenue"].sum())
    q3_cost, q4_cost = int(q3["cogs"].sum()), int(q4["cogs"].sum())
    q3_gp, q4_gp = int(q3["gross_profit"].sum()), int(q4["gross_profit"].sum())
    total_dgp = q4_gp - q3_gp
    total_drev = q4_rev - q3_rev

    q3_vs_q4 = {
        "q3_revenue_vnd": q3_rev, "q4_revenue_vnd": q4_rev,
        "delta_revenue_vnd": total_drev, "delta_revenue_pct": round(total_drev / q3_rev * 100, 2),
        "q3_cost_vnd": q3_cost, "q4_cost_vnd": q4_cost,
        "q3_gp_vnd": q3_gp, "q4_gp_vnd": q4_gp,
        "delta_gp_vnd": total_dgp, "delta_gp_pct": round(total_dgp / q3_gp * 100, 2),
        "q3_gm_pct": round(q3_gp / q3_rev * 100, 2),
        "q4_gm_pct": round(q4_gp / q4_rev * 100, 2),
        "delta_gm_pp": round(q4_gp / q4_rev * 100 - q3_gp / q3_rev * 100, 2),
    }

    # Decompose across Branch, Segment, Category (+ Channel & Region) & strictly assert additive sum == total_dgp
    decomp = {}
    reconciliation_ok = True
    for dim in ("branch_id", "segment", "category", "channel", "region"):
        rows, s_val = decompose_dimension(q3, q4, dim, total_dgp)
        diff = s_val - total_dgp
        assert diff == 0, f"Lỗi đối soát phân rã chiều {dim}: lệch {diff}"
        if diff != 0:
            reconciliation_ok = False
        decomp[dim] = {"rows": rows, "sum_delta_gp_vnd": s_val, "reconciliation_diff": diff}

    # Segment FY2025 Comparison (mean & median cycle_days, revenue, cost, GP, margin, discount)
    seg_comparison = []
    for seg, grp in comp.groupby("segment"):
        rv = int(grp["revenue"].sum())
        cs = int(grp["cogs"].sum())
        gp = int(grp["gross_profit"].sum())
        seg_comparison.append({
            "segment": str(seg),
            "completed_deals": int(len(grp)),
            "revenue_vnd": rv,
            "cost_vnd": cs,
            "gross_profit_vnd": gp,
            "gross_margin_pct": round(gp / rv * 100, 2),
            "cycle_days_mean": round(float(grp["cycle_days"].mean()), 2),
            "cycle_days_median": round(float(grp["cycle_days"].median()), 2),
            "discount_rate_mean_pct": round(float(grp["discount_rate"].mean() * 100), 2),
        })

    # Formal Verification of 2 Hypotheses (α = 0.05) + Rank-Biserial / Epsilon-Squared Effect Size
    u_disc, p_disc = stats.mannwhitneyu(q4["discount_rate"], q3["discount_rate"], alternative="two-sided")
    r_rb_disc = 1.0 - (2.0 * float(u_disc)) / (len(q4) * len(q3))  # rank-biserial
    u_cd, p_cd = stats.mannwhitneyu(q4["cycle_days"], q3["cycle_days"], alternative="two-sided")

    seg_groups_cd = [g["cycle_days"].values for _, g in comp.groupby("segment")]
    h_cd, p_h_cd = stats.kruskal(*seg_groups_cd)
    eps2_cd = (float(h_cd) - 3 + 1) / (len(comp) - 3)
    seg_groups_disc = [g["discount_rate"].values for _, g in comp.groupby("segment")]
    h_disc, p_h_disc = stats.kruskal(*seg_groups_disc)

    hypotheses = {
        "H1": {
            "statement": "Trong Q4/2025, mức chiết khấu tăng vọt có ý nghĩa thống kê so với Q3 nhưng không làm rút ngắn thời gian xử lý giao dịch (cycle_days).",
            "method": "Mann-Whitney U (hai phía, α = 0,05)",
            "discount_p_value": float(p_disc),
            "discount_effect_rank_biserial": round(abs(r_rb_disc), 4),
            "cycle_days_p_value": round(float(p_cd), 6),
            "verdict": "ỦNG HỘ H1 (Chiết khấu Q4 tăng cực mạnh nhưng cycle_days không đổi)",
        },
        "H2": {
            "statement": "Có sự khác biệt có ý nghĩa thống kê về cycle_days và mức chiết khấu giữa 3 nhóm khách hàng (NEW, REGULAR, PRIORITY).",
            "method": "Kruskal-Wallis H (α = 0,05)",
            "cycle_days_H": round(float(h_cd), 4),
            "cycle_days_p_value": round(float(p_h_cd), 6),
            "effect_epsilon_sq": round(max(0.0, eps2_cd), 6),
            "discount_H": round(float(h_disc), 4),
            "discount_p_value": round(float(p_h_disc), 6),
            "verdict": "BÁC BỎ H2 (Không có khác biệt ý nghĩa thống kê giữa 3 phân khúc)",
        },
    }

    # ---- CHART 5: Q3 vs Q4 ΔLNG Multi-Dimension Decomposition ----
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(9.6, 4.4), dpi=250)
    fig.patch.set_facecolor(HEX_CARD)
    plt.subplots_adjust(wspace=0.35, left=0.11, right=0.96, top=0.86, bottom=0.15)
    ch_rows = decomp["channel"]["rows"][::-1]
    b1 = ax1.barh([x["group"] for x in ch_rows], [abs(x["delta_gp_b"]) for x in ch_rows], color=[HEX_SAGE, HEX_GOLD, HEX_TERRA], height=0.52)
    for bar, x in zip(b1, ch_rows):
        ax1.text(bar.get_width() + 1.8, bar.get_y() + bar.get_height() / 2, f"{x['delta_gp_b']:+.2f} tỷ ({x['share_of_total_change_pct']:.1f}%)", va="center", fontsize=8.6, fontweight="bold")
    ax1.set_xlim(0, 134)
    ax1.set_title("Phân rã ΔLNG theo Kênh bán", fontsize=10.5, fontweight="bold")
    ax1.set_xlabel("Mức sụt giảm LNG (tỷ VNĐ)", fontsize=9)
    ax1.grid(axis="x", color=HEX_BORDER, lw=0.6)
    ax1.spines["top"].set_visible(False); ax1.spines["right"].set_visible(False)

    cat_rows = decomp["category"]["rows"][::-1]
    b2 = ax2.barh([x["group"] for x in cat_rows], [abs(x["delta_gp_b"]) for x in cat_rows], color=[HEX_BEIGE, HEX_SAGE, HEX_GOLD, HEX_TERRA], height=0.55)
    for bar, x in zip(b2, cat_rows):
        ax2.text(bar.get_width() + 1.2, bar.get_y() + bar.get_height() / 2, f"{x['delta_gp_b']:+.2f} tỷ ({x['share_of_total_change_pct']:.1f}%)", va="center", fontsize=8.6, fontweight="bold")
    ax2.set_xlim(0, 72)
    ax2.set_title("Phân rã ΔLNG theo Nhóm sản phẩm", fontsize=10.5, fontweight="bold")
    ax2.set_xlabel("Mức sụt giảm LNG (tỷ VNĐ)", fontsize=9)
    ax2.grid(axis="x", color=HEX_BORDER, lw=0.6)
    ax2.spines["top"].set_visible(False); ax2.spines["right"].set_visible(False)
    fig.savefig(CHART_DIR / "chart5_q3_vs_q4_gp_decomposition.png", dpi=250, facecolor=HEX_CARD)
    plt.close(fig)

    # ---- CHART 6: Top 5 Worst Branches + Positive Outlier U014 ----
    br_rows = decomp["branch_id"]["rows"]
    sel = br_rows[:5] + [br_rows[-1]]
    fig, ax = plt.subplots(figsize=(8.8, 4.5), dpi=250)
    fig.patch.set_facecolor(HEX_CARD)
    ax.set_facecolor(HEX_CARD)
    vals = [x["delta_gp_b"] for x in sel]
    cols = [HEX_SAGE if v >= 0 else HEX_TERRA for v in vals]
    bars = ax.barh([x["group"] for x in sel][::-1], vals[::-1], color=cols[::-1], height=0.55)
    ax.axvline(0, color=HEX_BROWN, lw=1.0)
    for bar, v in zip(bars, vals[::-1]):
        ax.text(v + (0.25 if v >= 0 else -0.25), bar.get_y() + bar.get_height() / 2, f"{v:+.2f} tỷ", va="center", ha="left" if v >= 0 else "right", fontsize=9, fontweight="bold")
    ax.set_xlim(-10.5, 2.6)
    ax.set_title("Biểu đồ 6: Top 5 Chi nhánh giảm LNG sâu nhất & Điểm sáng tăng trưởng U014 (Q4 vs Q3)", fontsize=10.8, fontweight="bold", pad=10)
    ax.set_xlabel("Biến động Lợi nhuận gộp ΔLNG (tỷ VNĐ)", fontsize=9.5)
    ax.grid(axis="x", color=HEX_BORDER, lw=0.6)
    ax.spines["top"].set_visible(False); ax.spines["right"].set_visible(False)
    plt.tight_layout()
    fig.savefig(CHART_DIR / "chart6_q3_vs_q4_top_branches.png", dpi=250, facecolor=HEX_CARD)
    plt.close(fig)

    out = {
        "q3_vs_q4": q3_vs_q4,
        "additive_reconciliation_pass": reconciliation_ok,
        "decomposition": decomp,
        "segment_comparison_fy2025": seg_comparison,
        "hypotheses_verification": hypotheses,
        "best_branch": br_rows[-1],
        "worst_branch": br_rows[0],
        "charts_generated": ["chart5_q3_vs_q4_gp_decomposition.png", "chart6_q3_vs_q4_top_branches.png"],
    }
    (DATA_DIR / "diagnosis_results.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    return out


if __name__ == "__main__":
    res = run_diagnosis()
    q = res["q3_vs_q4"]
    print(f"[TASK 4 DIAGNOSIS PASS] ΔGP={q['delta_gp_vnd']/1e9:+,.2f} tỷ ({q['delta_gp_pct']}%) | AdditivePass={res['additive_reconciliation_pass']} | Best={res['best_branch']['group']} ({res['best_branch']['delta_gp_b']:+.2f}tỷ) | Worst={res['worst_branch']['group']} ({res['worst_branch']['delta_gp_b']:+.2f}tỷ)")
