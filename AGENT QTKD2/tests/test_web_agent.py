#!/usr/bin/env python3
"""Comprehensive Automated Integration Test Suite for DA301 Exam 09 — Nhóm 7 Enterprise Web AI Agent."""

from __future__ import annotations

import io
import json
import sys
import unittest
import zipfile
from email.message import Message
from http.server import BaseHTTPRequestHandler
from pathlib import Path

TESTS_DIR = Path(__file__).resolve().parent
WEB_AGENT_DIR = TESTS_DIR.parent
sys.path.insert(0, str(WEB_AGENT_DIR))
sys.path.insert(0, str(WEB_AGENT_DIR / "api"))

import index as web_api  # noqa: E402


def wsgi_call(method: str, path: str, body: dict | None = None) -> tuple[int, bytes, dict[str, str]]:
    """Invoke web_api.handler (BaseHTTPRequestHandler) in-process without opening sockets."""
    raw = json.dumps(body).encode("utf-8") if body is not None else b""
    hdrs = Message()
    hdrs["Content-Length"] = str(len(raw))
    hdrs["Content-Type"] = "application/json"

    class _Harness(web_api.handler):
        def __init__(self) -> None:
            self.command = method.upper()
            self.path = path
            self.request_version = "HTTP/1.1"
            self.headers = hdrs
            self.rfile = io.BytesIO(raw)
            self.wfile = io.BytesIO()
            self._status = 200
            self._resp_headers: dict[str, str] = {}

        def send_response(self, code: int, message: str | None = None) -> None:
            self._status = int(code)

        def send_header(self, keyword: str, value: str) -> None:
            self._resp_headers[str(keyword)] = str(value)

        def end_headers(self) -> None:
            return None

    h = _Harness()
    if h.command == "POST":
        h.do_POST()
    elif h.command == "OPTIONS":
        h.do_OPTIONS()
    else:
        h.do_GET()
    return h._status, h.wfile.getvalue(), h._resp_headers


class TestWebAgentEndToEnd(unittest.TestCase):
    def test_01_static_frontend_and_health(self) -> None:
        for path, marker in [
            ("/", b"DA301 AI Agent"),
            ("/", b".app-shell"),
            ("/", b"startAgentPipeline"),
            ("/", b"nhom7_de09_live"),
            ("/style.css", b"Be Vietnam Pro"),
            ("/app.js", b"startAgentPipeline"),
        ]:
            code, body, _ = wsgi_call("GET", path)
            self.assertEqual(code, 200, f"GET {path} failed")
            self.assertIn(marker, body)
            self.assertNotIn("Trưởng nhóm".encode("utf-8"), body)

        code, body, _ = wsgi_call("GET", "/api/health")
        self.assertEqual(code, 200)
        h = json.loads(body)
        self.assertEqual(h["status"], "ONLINE")
        self.assertEqual(len(h["architecture_layers"]), 6)

    def test_02_pre_run_file_inspection(self) -> None:
        code, body, _ = wsgi_call("POST", "/api/inspect-files", {"mode": "de09_full"})
        self.assertEqual(code, 200)
        d = json.loads(body)
        self.assertGreaterEqual(len(d["files"]), 7)
        names = {f["filename"]: f for f in d["files"]}
        self.assertEqual(names["source_A.csv"]["rows"], 24000)
        self.assertEqual(names["source_B.csv"]["rows"], 24480)
        self.assertEqual(names["source_A.csv"]["status"], "READY")

        # Missing column detection
        code, body, _ = wsgi_call(
            "POST",
            "/api/inspect-files",
            {"mode": "upload", "files": [{"name": "bad.csv", "content": "record_id,record_date\nR1,2025-01-01\n"}]},
        )
        self.assertEqual(code, 200)
        d2 = json.loads(body)
        self.assertEqual(d2["files"][0]["status"], "SCHEMA_ERROR")

    def test_03_full_de09_hitl_approval_and_all_outputs(self) -> None:
        # Step 1: Run from De_09 Drive URL -> MUST pause at HITL Gate 2 (5.94% > 5.0%)
        code, body, _ = wsgi_call(
            "POST",
            "/api/run-drive",
            {
                "drive_url": "https://drive.google.com/drive/folders/1NB47A-RG6seqjkZSy_fa3A8851miMmNF?usp=drive_link",
                "exam_brief_text": "Đề 09 — Công ty Thiết bị Thành Công — Không dự báo tương lai",
                "instructor_name": "TS. Giảng viên DA301",
                "hitl_approved": False,
            },
        )
        self.assertEqual(code, 200)
        d1 = json.loads(body)
        self.assertEqual(d1["status"], "AWAITING_HITL_GATE_2")
        rec = d1["reconciliation"]
        self.assertEqual(rec["raw_total"], 48480)
        self.assertEqual(rec["clean_rows"], 45120)
        self.assertEqual(rec["quarantine_rows"], 2880)
        self.assertEqual(rec["duplicate_rows"], 480)
        self.assertEqual(rec["quarantine_pct"], 5.94)
        self.assertEqual(rec["delta"], 0)
        self.assertEqual(len(rec["quarantine_breakdown"]), 6)
        self.assertGreaterEqual(len(rec["quarantine_sample"]), 10)
        for sample in rec["quarantine_sample"][:10]:
            self.assertIn("source_file", sample)
            self.assertIn("source_row", sample)
            self.assertIn("reason", sample)

        rid = d1["run_id"]

        # Step 2: Approve HITL Gate 2 with explicit approver -> completes Stages 4 & 5
        code, body, _ = wsgi_call(
            "POST",
            "/api/hitl/approve",
            {"run_id": rid, "approver_name": "TS. Giảng viên DA301", "instructor_name": "TS. Giảng viên DA301"},
        )
        self.assertEqual(code, 200)
        d2 = json.loads(body)
        self.assertEqual(d2["status"], "COMPLETED")
        self.assertEqual(d2["hitl_record"]["approver"], "TS. Giảng viên DA301")
        self.assertEqual(d2["hitl_record"]["reviewed_records"], 2880)
        self.assertTrue(d2["kpis"]["sqlite_all_pass"])
        self.assertEqual(d2["kpis"]["fy"]["revenue"], 6941690344032)
        self.assertEqual(d2["kpis"]["fy"]["gross_profit"], 1352095339872)
        self.assertEqual(d2["kpis"]["delta_q4_q3"]["gross_profit"], -126024304992)
        self.assertEqual(len(d2["skills_list"]), 6)
        self.assertEqual(len(d2["academic_charts"]), 7)
        self.assertEqual(len(d2["eda"]["correlation_matrix"]["labels"]), 6)
        self.assertTrue(d2["diagnostics"]["additive_pass"])
        self.assertIsNotNone(d2["diagnostics"]["u014_record"])

        # Verify Report HTML has 2026 Cover + BỘ KHOA HỌC VÀ CÔNG NGHỆ + Instructor
        rhtml = d2["report_html"]
        self.assertIn("BỘ KHOA HỌC VÀ CÔNG NGHỆ", rhtml)
        self.assertIn("HÀ NỘI – 2026", rhtml)
        self.assertIn("TS. Giảng viên DA301", rhtml)
        self.assertNotIn("Trưởng nhóm", rhtml)

        # Verify ALL downloads & 7 session charts
        for fn in [
            "clean.csv",
            "quarantine.csv",
            "duplicates.csv",
            "kpi_summary.json",
            "test_verification_matrix.csv",
            "execution_run.log",
            "hitl_approval.json",
            "baocao_phan_tich_nhom7.md",
            "DA301_De09_BaoCao_ThanhCong_Nhom7.docx",
            "DA301_De09_BaoCao_ThanhCong_Nhom7.pdf",
            "DA301_De09_Slide_ThuyetTrinh_Nhom7.pptx",
        ]:
            c, dl_b, _ = wsgi_call("GET", f"/api/download/{rid}/{fn}")
            self.assertEqual(c, 200, f"Download failed: {fn}")
            self.assertGreater(len(dl_b), 100)
            if fn.endswith(".docx") or fn.endswith(".pptx"):
                self.assertTrue(zipfile.is_zipfile(io.BytesIO(dl_b)), f"Invalid OOXML archive: {fn}")
            if fn.endswith(".pdf"):
                self.assertTrue(dl_b.startswith(b"%PDF-"), "Invalid PDF header")

        for ch in d2["academic_charts"]:
            c, img_b, _ = wsgi_call("GET", f"/api/session-chart/{rid}/{ch['filename']}")
            self.assertEqual(c, 200, f"Session chart missing: {ch['filename']}")
            self.assertTrue(img_b.startswith(b"\x89PNG"), f"Invalid PNG: {ch['filename']}")

        # Step 3: Live Test T07 & T08
        c7, b7, _ = wsgi_call("POST", "/api/test/replay", {"run_id": rid})
        self.assertEqual(c7, 200)
        t7 = json.loads(b7)
        self.assertEqual(t7["status"], "PASS")
        self.assertEqual(t7["replay_run_1"]["new_rows_added"], 1000)
        self.assertEqual(t7["replay_run_2"]["new_rows_added"], 0)

        c8, b8, _ = wsgi_call("POST", "/api/test/missing-col", {"run_id": rid})
        self.assertEqual(c8, 200)
        t8 = json.loads(b8)
        self.assertEqual(t8["status"], "PASS")
        self.assertTrue(t8["clean_preserved"])

    def test_04_custom_uploaded_csv_dynamic_computation_and_reports(self) -> None:
        """Prove ZERO hardcoding: upload custom 4-row CSV (without U014), verify fresh KPIs, SQLite, DOCX, PDF, PPTX."""
        custom_csv = (
            "record_id,record_date,branch_id,product_id,account_id,channel,quantity,unit_price,unit_cost,discount_rate,status,cycle_days\n"
            "CUST-01,2025-08-10,U001,P001,C00001,DIRECT,10,10000000,7000000,0.05,COMPLETED,12\n"
            "CUST-02,2025-09-12,U002,P002,C00002,PARTNER,5,20000000,14000000,0.10,COMPLETED,18\n"
            "CUST-03,2025-10-15,U001,P001,C00003,PARTNER,8,10000000,7500000,0.20,COMPLETED,16\n"
            "CUST-04,2025-11-20,U002,P002,C00004,DIRECT,4,15000000,11000000,0.00,CANCELLED,10\n"
        )
        code, body, _ = wsgi_call(
            "POST",
            "/api/upload-run",
            {
                "files": [{"name": "custom_mini.csv", "content": custom_csv}],
                "instructor_name": "PGS.TS Kiểm thử",
                "hitl_approved": False,
            },
        )
        self.assertEqual(code, 200)
        d = json.loads(body)
        # Quarantine = 0% <= 5% -> runs straight to COMPLETED!
        self.assertEqual(d["status"], "COMPLETED")
        self.assertEqual(d["reconciliation"]["raw_total"], 4)
        self.assertEqual(d["reconciliation"]["clean_rows"], 4)
        self.assertTrue(d["kpis"]["sqlite_all_pass"])
        # Exact expected revenue: (10*10M*0.95) + (5*20M*0.90) + (8*10M*0.80) + 0 = 95M + 90M + 64M = 249,000,000
        self.assertEqual(d["kpis"]["fy"]["revenue"], 249000000)
        self.assertIsNone(d["diagnostics"]["u014_record"])  # Must NOT fabricate U014!

        rid = d["run_id"]
        c_docx, docx_b, _ = wsgi_call("GET", f"/api/download/{rid}/DA301_De09_BaoCao_ThanhCong_Nhom7.docx")
        self.assertEqual(c_docx, 200)
        self.assertTrue(zipfile.is_zipfile(io.BytesIO(docx_b)))
        # Confirm custom revenue text is inside the dynamically generated DOCX!
        with zipfile.ZipFile(io.BytesIO(docx_b)) as zf:
            xml_txt = zf.read("word/document.xml").decode("utf-8", errors="ignore")
            self.assertIn("0.25", xml_txt)  # 249M = 0.25 tỷ in table!
            self.assertIn("HÀ NỘI – 2026", xml_txt)

    def test_05_security_path_traversal_and_broken_upload(self) -> None:
        c1, _, _ = wsgi_call("GET", "/api/download/../../etc/passwd")
        self.assertIn(c1, (400, 404))
        c2, _, _ = wsgi_call("GET", "/api/download/abc123/_meta.json")
        self.assertIn(c2, (400, 404))
        c3, b3, _ = wsgi_call(
            "POST",
            "/api/upload-run",
            {"files": [{"name": "missing_col.csv", "content": "record_id,branch_id\nR1,U001\n"}]},
        )
        self.assertEqual(c3, 422)
        self.assertTrue(json.loads(b3)["circuit_breaker"])

    def test_06_vercel_native_handler_and_rewrites(self) -> None:
        # Verify Vercel native BaseHTTPRequestHandler contract & zero WSGI ambiguity
        self.assertTrue(issubclass(web_api.handler, BaseHTTPRequestHandler))
        self.assertFalse(hasattr(web_api, "app"))

        # Verify vercel.json schema avoids 404, invalid regex lookaheads & brace expansion bugs
        vj = json.loads((WEB_AGENT_DIR / "vercel.json").read_text(encoding="utf-8"))
        self.assertTrue((WEB_AGENT_DIR / "index.html").exists())
        self.assertEqual(vj["functions"]["api/index.py"]["includeFiles"], "**")
        for rw in vj["rewrites"]:
            self.assertNotIn(".py", rw["destination"])
            self.assertNotIn("(?!", rw["source"])

        # Verify Vercel rewrite query fallback (?__vpath=/api/...)
        c1, b1, _ = wsgi_call("GET", "/api/index?__vpath=/api/health")
        self.assertEqual(c1, 200)
        self.assertEqual(json.loads(b1)["status"], "ONLINE")

        c2, b2, _ = wsgi_call("GET", "/api/index")
        self.assertEqual(c2, 200)
        self.assertEqual(json.loads(b2)["status"], "ONLINE")

        c3, b3, _ = wsgi_call("POST", "/api/index?__vpath=/api/inspect-files", {"mode": "de09_full"})
        self.assertEqual(c3, 200)
        self.assertTrue(json.loads(b3)["ok"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
