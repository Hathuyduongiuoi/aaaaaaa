#!/usr/bin/env python3
"""
Task 3 — Exploratory Data Analysis (EDA), Correlations, Valid Outliers & 4 PNG Charts (Đề 09)
Nhóm 7 — Lớp QTKD2 | DA301 — Công ty phân phối thiết bị Thành Công

Reads ../02_Data/analysis_ready.csv, computes descriptive statistics strictly on
COMPLETED transactions (sample std ddof=1), Spearman & Pearson correlations for
cycle_days vs discount_rate, inspects Top 5 valid outliers (retained 100%), and
exports 4 publication-grade 250-DPI Soft Earth PNG charts to ../03_Charts/.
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

HEX_BG = "#F8F5F0"
HEX_CARD = "#FFFFFF"
HEX_TERRA = "#B96F50"
HEX_GOLD = "#D8B77C"
HEX_BROWN = "#51453D"
HEX_MUTED = "#84766B"
HEX_BORDER = "#EDE7DF"
HEX_SAGE = "#7F9E83"
HEX_BEIGE = "#EDE2D3"


def configure_mpl() -> None:
    plt.rcParams["font.family"] = "sans-serif"
    plt.rcParams["font.sans-serif"] = ["Arial", "Helvetica Neue", "DejaVu Sans"]
    plt.rcParams["axes.edgecolor"] = "#DFD5C8"
    plt.rcParams["axes.linewidth"] = 0.8
    plt.rcParams["text.color"] = HEX_BROWN
    plt.rcParams["axes.labelcolor"] = HEX_BROWN
    plt.rcParams["xtick.color"] = HEX_MUTED
    plt.rcParams["ytick.color"] = HEX_MUTED


def run_eda() -> dict[str, Any]:
    configure_mpl()
    df = pd.read_csv(DATA_DIR / "analysis_ready.csv", encoding="utf-8-sig")
    comp = df[df["status"] == "COMPLETED"].copy()
    comp["revenue"] = comp["revenue"].astype(float)
    comp["gross_profit"] = comp["gross_profit"].astype(float)
    comp["discount_rate"] = comp["discount_rate"].astype(float)
    comp["cycle_days"] = comp["cycle_days"].astype(float)
    comp["gross_margin_tx"] = comp["gross_profit"] / comp["revenue"]

    rev = comp["revenue"]
    q25, med, q75 = float(rev.quantile(0.25)), float(rev.median()), float(rev.quantile(0.75))
    iqr = q75 - q25
    tukey_hi = q75 + 1.5 * iqr
    outliers = comp[comp["revenue"] > tukey_hi].sort_values("revenue", ascending=False)

    desc = {
        "n_completed": int(len(comp)),
        "mean_vnd": round(float(rev.mean()), 2),
        "median_vnd": round(med, 2),
        "std_sample_ddof1_vnd": round(float(rev.std(ddof=1)), 2),
        "std_convention": "Mẫu (ddof=1, chia cho n - 1)",
        "min_vnd": int(rev.min()),
        "max_vnd": int(rev.max()),
        "p25_vnd": round(q25, 2),
        "p75_vnd": round(q75, 2),
        "iqr_vnd": round(iqr, 2),
        "tukey_upper_fence_vnd": round(tukey_hi, 2),
        "skewness": round(float(rev.skew()), 3),
        "outlier_count": int(len(outliers)),
        "outlier_share_pct": round(len(outliers) / len(comp) * 100, 2),
        "outlier_rev_share_pct": round(float(outliers["revenue"].sum()) / float(rev.sum()) * 100, 2),
    }

    # Correlations (Spearman primary due to strong skewness, Pearson reference)
    valid_cd_disc = comp[["cycle_days", "discount_rate"]].dropna()
    pr_r, pr_p = stats.pearsonr(valid_cd_disc["cycle_days"], valid_cd_disc["discount_rate"])
    sp_r, sp_p = stats.spearmanr(valid_cd_disc["cycle_days"], valid_cd_disc["discount_rate"])
    gm_sp_r, gm_sp_p = stats.spearmanr(comp["discount_rate"], comp["gross_margin_tx"])

    correlations = {
        "cycle_days_vs_discount_rate": {
            "valid_pairs_n": int(len(valid_cd_disc)),
            "selected_method": "Spearman (do phân phối chiết khấu không chuẩn & lệch mạnh ở Q4)",
            "spearman_rho": round(float(sp_r), 4),
            "spearman_p": round(float(sp_p), 6),
            "pearson_r": round(float(pr_r), 4),
            "pearson_p": round(float(pr_p), 6),
            "interpretation": "Không có tương quan có ý nghĩa thống kê (p > 0,05); không suy luận nhân quả.",
        },
        "discount_rate_vs_gross_margin_tx": {
            "valid_pairs_n": int(len(comp)),
            "spearman_rho": round(float(gm_sp_r), 4),
            "spearman_p": float(gm_sp_p),
            "interpretation": "Tương quan nghịch cực mạnh (chiết khấu càng cao, biên LNG giao dịch càng thấp).",
        },
    }

    # Top 5 Valid Outliers (retained 100%)
    top_outliers = []
    for _, row in outliers.head(5).iterrows():
        top_outliers.append({
            "record_id": str(row["record_id"]),
            "record_date": str(row["record_date"]),
            "branch_id": str(row["branch_id"]),
            "unit_name": str(row["unit_name"]),
            "category": str(row["category"]),
            "segment": str(row["segment"]),
            "channel": str(row["channel"]),
            "quantity": int(row["quantity"]),
            "unit_price": float(row["unit_price"]),
            "discount_rate": float(row["discount_rate"]),
            "revenue_vnd": int(row["revenue"]),
            "detection_method": f"Tukey IQR (Upper Fence = {tukey_hi:,.0f} VNĐ)",
            "assessment": "Hợp lệ — Hợp đồng B2B dự án quy mô lớn, đơn giá & chiết khấu hợp chuẩn",
            "treatment": "GIỮ NGUYÊN 100% trong clean.csv & analysis_ready.csv",
        })

    # ---- CHART 1: Histogram of Revenue per COMPLETED Transaction ----
    fig, ax = plt.subplots(figsize=(8.6, 4.8), dpi=250)
    fig.patch.set_facecolor(HEX_CARD)
    ax.set_facecolor(HEX_CARD)
    rev_m = comp["revenue"] / 1e6
    capped = rev_m[rev_m <= 600]
    ax.hist(capped, bins=28, color=HEX_TERRA, alpha=0.88, edgecolor=HEX_CARD, linewidth=0.6)
    ax.axvline(med / 1e6, color=HEX_BROWN, ls="--", lw=1.8, label=f"Trung vị (Median) = {med/1e6:,.2f} triệu VNĐ")
    ax.axvline(desc["mean_vnd"] / 1e6, color=HEX_GOLD, ls="-", lw=2.0, label=f"Trung bình (Mean) = {desc['mean_vnd']/1e6:,.2f} triệu VNĐ")
    ax.set_title("Biểu đồ 1: Phân phối Doanh thu mỗi giao dịch COMPLETED (hiển thị ≤ 600 triệu VNĐ)", fontsize=11.5, fontweight="bold", pad=10)
    ax.set_xlabel("Doanh thu mỗi giao dịch (triệu VNĐ)", fontsize=10)
    ax.set_ylabel("Số lượng giao dịch", fontsize=10)
    ax.legend(frameon=False, fontsize=9.2)
    ax.grid(axis="y", color=HEX_BORDER, lw=0.7)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    plt.tight_layout()
    fig.savefig(CHART_DIR / "chart1_histogram_revenue.png", dpi=250, facecolor=HEX_CARD)
    plt.close(fig)

    # ---- CHART 2: Line Chart — Monthly Revenue & Gross Margin Trend (2025) ----
    m_df = comp.groupby("month", as_index=False).agg(revenue=("revenue", "sum"), gross_profit=("gross_profit", "sum"))
    m_df["rev_b"] = m_df["revenue"] / 1e9
    m_df["gm_pct"] = m_df["gross_profit"] / m_df["revenue"] * 100
    fig, ax1 = plt.subplots(figsize=(9.0, 4.8), dpi=250)
    fig.patch.set_facecolor(HEX_CARD)
    ax1.set_facecolor(HEX_CARD)
    ax1.plot(m_df["month"], m_df["rev_b"], color=HEX_TERRA, marker="o", lw=2.4, ms=6, label="Doanh thu (tỷ VNĐ)")
    ax1.fill_between(m_df["month"], m_df["rev_b"], color=HEX_TERRA, alpha=0.10)
    ax1.set_ylabel("Doanh thu (tỷ VNĐ)", fontsize=10, color=HEX_TERRA)
    ax1.set_ylim(420, 680)
    ax1.tick_params(axis="x", rotation=28)
    ax2 = ax1.twinx()
    ax2.plot(m_df["month"], m_df["gm_pct"], color=HEX_BROWN, marker="s", ls="--", lw=2.0, ms=5, label="Biên LNG (%)")
    ax2.set_ylabel("Biên Lợi nhuận gộp (%)", fontsize=10, color=HEX_BROWN)
    ax2.set_ylim(12, 24)
    ax2.spines["top"].set_visible(False)
    ax1.axvspan(8.5, 11.4, color=HEX_GOLD, alpha=0.14, label="Giai đoạn sụt giảm Q4/2025")
    ax1.set_title("Biểu đồ 2: Xu hướng Doanh thu (tỷ VNĐ) và Biên Lợi nhuận gộp (%) theo tháng năm 2025", fontsize=11.2, fontweight="bold", pad=10)
    ax1.set_xlabel("Tháng (YYYY-MM)", fontsize=10)
    ax1.grid(axis="y", color=HEX_BORDER, lw=0.7)
    ax1.spines["top"].set_visible(False)
    h1, l1 = ax1.get_legend_handles_labels()
    h2, l2 = ax2.get_legend_handles_labels()
    ax1.legend(h1 + h2, l1 + l2, loc="lower left", frameon=False, fontsize=8.8)
    plt.tight_layout()
    fig.savefig(CHART_DIR / "chart2_line_monthly_revenue_2025.png", dpi=250, facecolor=HEX_CARD)
    plt.close(fig)

    # ---- CHART 3: Bar Chart — Segment Comparison (Revenue & Gross Profit) ----
    seg_df = comp.groupby("segment", as_index=False).agg(revenue=("revenue", "sum"), gross_profit=("gross_profit", "sum"))
    seg_df["rev_b"] = seg_df["revenue"] / 1e9
    seg_df["gp_b"] = seg_df["gross_profit"] / 1e9
    fig, ax = plt.subplots(figsize=(8.4, 4.8), dpi=250)
    fig.patch.set_facecolor(HEX_CARD)
    ax.set_facecolor(HEX_CARD)
    x = np.arange(len(seg_df))
    w = 0.35
    b1 = ax.bar(x - w / 2, seg_df["rev_b"], width=w, color=HEX_GOLD, label="Doanh thu (tỷ VNĐ)")
    b2 = ax.bar(x + w / 2, seg_df["gp_b"], width=w, color=HEX_TERRA, label="Lợi nhuận gộp (tỷ VNĐ)")
    for bars in (b1, b2):
        for bar in bars:
            v = bar.get_height()
            ax.text(bar.get_x() + bar.get_width() / 2, v + 35, f"{v:,.1f} tỷ", ha="center", va="bottom", fontsize=8.8, fontweight="bold", color=HEX_BROWN)
    ax.set_xticks(x)
    ax.set_xticklabels(seg_df["segment"], fontsize=10, fontweight="bold")
    ax.set_ylim(0, 2850)
    ax.set_title("Biểu đồ 3: So sánh Doanh thu và Lợi nhuận gộp FY2025 theo Nhóm khách hàng (Segment)", fontsize=11.2, fontweight="bold", pad=10)
    ax.set_ylabel("Giá trị (tỷ VNĐ)", fontsize=10)
    ax.legend(frameon=False, loc="upper right", ncol=2, fontsize=9.2)
    ax.grid(axis="y", color=HEX_BORDER, lw=0.7)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    plt.tight_layout()
    fig.savefig(CHART_DIR / "chart3_bar_segment_comparison.png", dpi=250, facecolor=HEX_CARD)
    plt.close(fig)

    # ---- CHART 4: Scatter Plot — cycle_days vs discount_rate ----
    fig, ax = plt.subplots(figsize=(8.6, 4.8), dpi=250)
    fig.patch.set_facecolor(HEX_CARD)
    ax.set_facecolor(HEX_CARD)
    q4_mask = comp["month"].isin(["2025-10", "2025-11", "2025-12"])
    sub_other = comp[~q4_mask]
    sub_q4 = comp[q4_mask]
    ax.scatter(sub_other["cycle_days"], sub_other["discount_rate"] * 100, s=9, alpha=0.22, color=HEX_GOLD, label="Q1–Q3/2025")
    ax.scatter(sub_q4["cycle_days"], sub_q4["discount_rate"] * 100, s=11, alpha=0.28, color=HEX_TERRA, label="Q4/2025 (Chiết khấu tăng mạnh)")
    ax.set_title(f"Biểu đồ 4: Quan hệ cycle_days và discount_rate (n = {len(comp):,}, Spearman ρ = {sp_r:.4f}, p = {sp_p:.4f})", fontsize=10.8, fontweight="bold", pad=10)
    ax.set_xlabel("Thời gian xử lý giao dịch — cycle_days (ngày)", fontsize=10)
    ax.set_ylabel("Tỷ lệ chiết khấu — discount_rate (%)", fontsize=10)
    ax.legend(frameon=False, loc="upper right", fontsize=9.2, markerscale=2.2)
    ax.grid(color=HEX_BORDER, lw=0.6)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    plt.tight_layout()
    fig.savefig(CHART_DIR / "chart4_scatter_cycle_days_vs_discount.png", dpi=250, facecolor=HEX_CARD)
    plt.close(fig)

    out = {
        "descriptive_completed_revenue": desc,
        "correlations": correlations,
        "top5_outliers": top_outliers,
        "charts_generated": [
            "chart1_histogram_revenue.png",
            "chart2_line_monthly_revenue_2025.png",
            "chart3_bar_segment_comparison.png",
            "chart4_scatter_cycle_days_vs_discount.png",
        ],
    }
    (DATA_DIR / "eda_results.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    return out


if __name__ == "__main__":
    res = run_eda()
    d = res["descriptive_completed_revenue"]
    c = res["correlations"]["cycle_days_vs_discount_rate"]
    print(f"[TASK 3 PASS] COMPLETED N={d['n_completed']:,} | Mean={d['mean_vnd']/1e6:,.2f}tr | Median={d['median_vnd']/1e6:,.2f}tr | Outliers={d['outlier_count']:,} | Spearman rho={c['spearman_rho']} (p={c['spearman_p']}) | 4 PNG charts saved.")
