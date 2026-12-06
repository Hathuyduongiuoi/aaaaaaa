#!/usr/bin/env python3
"""
Enterprise AI Agent HTTP Server & Vercel Native Python Handler (DA301 Exam 09 — Nhóm 7, Lớp QTKD2).
Default local address: http://127.0.0.1:8090
Compatible with Localhost, Railway/Render (`Procfile`), and Vercel (`@vercel/python` `class handler(BaseHTTPRequestHandler)`).
"""

from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, unquote, urlparse

API_DIR = Path(__file__).resolve().parent
WEB_AGENT_DIR = API_DIR.parent
PUBLIC_DIR = WEB_AGENT_DIR if (WEB_AGENT_DIR / "index.html").exists() else (WEB_AGENT_DIR / "public")
if str(WEB_AGENT_DIR) not in sys.path:
    sys.path.insert(0, str(WEB_AGENT_DIR))

import orchestrator  # noqa: E402
import validation  # noqa: E402


class AgentHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:
        return

    def _send_bytes(
        self,
        code: int,
        payload: bytes,
        content_type: str = "application/octet-stream",
        extra_headers: list[tuple[str, str]] | None = None,
    ) -> None:
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        if extra_headers:
            for k, v in extra_headers:
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(payload)

    def _send_json(self, code: int, obj: Any) -> None:
        self._send_bytes(code, json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

    def _resolved_path(self) -> str:
        parsed = urlparse(self.path or "/")
        path = unquote(parsed.path or "/")
        if path in ("/api/index", "/api/index.py", "/api", "/api/"):
            qs = parse_qs(parsed.query)
            vpath = (qs.get("__vpath") or [""])[0]
            if vpath:
                path = unquote(urlparse(vpath).path or "/")
            else:
                for hdr in ("X-Forwarded-Uri", "X-Original-Url", "X-Vercel-Original-Url", "X-Matched-Path"):
                    hv = self.headers.get(hdr)
                    if hv:
                        cand = unquote(urlparse(hv).path or "/")
                        if cand and cand not in ("/api/index", "/api/index.py"):
                            path = cand
                            break
        if path in ("/api/index", "/api/index.py"):
            return "/api/health"
        return path

    def _read_json(self) -> dict[str, Any]:
        clen_raw = str(self.headers.get("Content-Length") or "").strip()
        if not clen_raw.isdigit():
            return {}
        clen = int(clen_raw)
        if clen <= 0:
            return {}
        if clen > 35 * 1024 * 1024:
            raise ValueError("Dung lượng yêu cầu vượt quá giới hạn an toàn (35 MB).")
        raw = self.rfile.read(clen)
        if not raw:
            return {}
        return json.loads(raw.decode("utf-8"))

    def do_OPTIONS(self) -> None:
        self._send_bytes(204, b"", "text/plain")

    def do_GET(self) -> None:
        path = self._resolved_path()

        # Static Frontend Assets (Strict Allowlist & Containment)
        if path in ("/", "/index.html"):
            p = PUBLIC_DIR / "index.html"
            self._send_bytes(200, p.read_bytes(), "text/html; charset=utf-8") if p.exists() else self._send_json(404, {"error": "index.html missing"})
            return
        if path == "/style.css":
            p = PUBLIC_DIR / "style.css"
            self._send_bytes(200, p.read_bytes(), "text/css; charset=utf-8") if p.exists() else self._send_json(404, {"error": "style.css missing"})
            return
        if path == "/app.js":
            p = PUBLIC_DIR / "app.js"
            self._send_bytes(200, p.read_bytes(), "application/javascript; charset=utf-8") if p.exists() else self._send_json(404, {"error": "app.js missing"})
            return
        if path == "/de09_fallback.js":
            p = PUBLIC_DIR / "de09_fallback.js"
            self._send_bytes(200, p.read_bytes(), "application/javascript; charset=utf-8") if p.exists() else self._send_json(404, {"error": "de09_fallback.js missing"})
            return
        if path.startswith("/assets/"):
            rel = path.replace("/assets/", "", 1)
            try:
                fname = validation.safe_filename(rel)
            except ValueError:
                self._send_json(400, {"error": "Tên tài nguyên không hợp lệ."})
                return
            p = (PUBLIC_DIR / "assets" / fname).resolve()
            if str(p).startswith(str((PUBLIC_DIR / "assets").resolve())) and p.exists():
                ctype, _ = mimetypes.guess_type(fname)
                self._send_bytes(200, p.read_bytes(), ctype or "application/octet-stream")
            else:
                self._send_json(404, {"error": "Không tìm thấy tài nguyên."})
            return

        if path == "/api/health":
            ai_info = validation.get_ai_env_status()
            self._send_json(
                200,
                {
                    "status": "ONLINE",
                    "system": "Web AI Agent — Nhóm 7 — DA301 — Đề 09",
                    "company": "Công ty Phân phối Thiết bị Thành Công",
                    "group": "Nhóm 7 — Lớp QTKD2 (05 thành viên)",
                    "quarantine_threshold_pct": validation.QUARANTINE_THRESHOLD_PCT,
                    "ai_api": ai_info,
                    "architecture_layers": [
                        "AI Agent Orchestrator (5-Stage Pipeline)",
                        "06 Specialized DA301 Skills (skills/*.py)",
                        "Python Deterministic Engine (Decimal ROUND_HALF_UP)",
                        "SQLite3 Independent Cross-Check Engine",
                        "Human-in-the-loop Gate 2 (5,0% Threshold + Audit Trail)",
                        "Academic Reporting Engine (A4 DOCX, PDF, PPTX, MD)",
                    ],
                },
            )
            return

        if path.startswith("/api/chart/"):
            try:
                fname = validation.safe_filename(path.replace("/api/chart/", "", 1))
                p = orchestrator.get_session_download_path("_charts", fname)
            except ValueError:
                self._send_json(400, {"error": "Tên biểu đồ không hợp lệ."})
                return
            if p and p.exists():
                self._send_bytes(200, p.read_bytes(), "image/png")
            else:
                self._send_json(404, {"error": f"Không tìm thấy biểu đồ '{fname}'."})
            return

        if path.startswith("/api/session-chart/"):
            parts = path.replace("/api/session-chart/", "", 1).split("/", 1)
            if len(parts) != 2:
                self._send_json(400, {"error": "Đường dẫn biểu đồ phiên không hợp lệ."})
                return
            try:
                p = orchestrator.get_session_download_path(parts[0], parts[1])
            except ValueError as ve:
                self._send_json(400, {"error": str(ve)})
                return
            if p and p.exists():
                self._send_bytes(200, p.read_bytes(), "image/png")
            else:
                self._send_json(404, {"error": "Không tìm thấy biểu đồ của phiên này."})
            return

        if path.startswith("/api/download/"):
            parts = path.replace("/api/download/", "", 1).split("/", 1)
            if len(parts) != 2:
                self._send_json(400, {"error": "Đường dẫn tải tệp không hợp lệ."})
                return
            try:
                rid, fname = validation.safe_run_id(parts[0]), validation.safe_filename(parts[1])
                p = orchestrator.get_session_download_path(rid, fname)
            except ValueError as ve:
                self._send_json(400, {"error": str(ve)})
                return
            if not p or not p.exists():
                self._send_json(404, {"error": f"Tệp '{fname}' không tồn tại trong phiên '{rid}'."})
                return
            ctype, _ = mimetypes.guess_type(fname)
            if not ctype:
                ctype = "text/plain; charset=utf-8" if fname.endswith((".log", ".md", ".csv")) else "application/octet-stream"
            self._send_bytes(
                200,
                p.read_bytes(),
                ctype,
                extra_headers=[("Content-Disposition", f'attachment; filename="{fname}"')],
            )
            return

        self._send_json(404, {"error": f"Không tồn tại đường dẫn: {path}"})

    def do_POST(self) -> None:
        path = self._resolved_path()
        try:
            body = self._read_json()
        except Exception as exc:
            self._send_json(400, {"error": f"Dữ liệu gửi lên không hợp lệ: {exc}"})
            return

        try:
            # Pre-execution File / Drive Inspector (Bước 1 bảng kiểm tra tệp)
            if path == "/api/inspect-files":
                mode = str(body.get("mode") or "upload")
                if mode == "de09_full":
                    files_info = validation.inspect_bundled_de09_files()
                    self._send_json(200, {"ok": True, "source_label": "Bộ dữ liệu chuẩn Đề 09 (48.480 dòng + 5 danh mục)", "files": files_info})
                    return
                if mode == "drive":
                    res = validation.resolve_drive_link(str(body.get("drive_url") or ""))
                    self._send_json(200, {"ok": True, "source_label": res["resolved_label"], "files": res["inspected_files"]})
                    return
                files = body.get("files") or []
                inspected = [validation.inspect_csv_payload(f.get("name", "upload.csv"), f.get("content", "")) for f in files]
                self._send_json(200, {"ok": True, "source_label": f"Đã kiểm tra {len(inspected)} tệp CSV tải lên", "files": inspected})
                return

            brief_text = str(body.get("exam_brief_text") or "")
            brief_name = str(body.get("exam_brief_name") or "")
            instructor_name = str(body.get("instructor_name") or "Giảng viên Học phần DA301").strip()
            approver_name = str(body.get("approver_name") or "").strip()

            if body.get("exam_brief_docx_b64"):
                extracted = validation.extract_docx_text(base64.b64decode(body["exam_brief_docx_b64"]))
                if extracted:
                    brief_text = extracted

            if path == "/api/run-sample":
                res = orchestrator.execute_agent_session(
                    mode="de09_full",
                    hitl_gate2_approved=bool(body.get("hitl_approved", False)),
                    approver_name=approver_name,
                    instructor_name=instructor_name,
                    exam_brief_text=brief_text,
                    exam_brief_name=brief_name,
                )
                self._send_json(200, res)
                return

            if path == "/api/run-drive":
                res = orchestrator.execute_agent_session(
                    mode="drive",
                    drive_url=str(body.get("drive_url") or "").strip(),
                    hitl_gate2_approved=bool(body.get("hitl_approved", False)),
                    approver_name=approver_name,
                    instructor_name=instructor_name,
                    exam_brief_text=brief_text,
                    exam_brief_name=brief_name,
                )
                self._send_json(200, res)
                return

            if path == "/api/upload-run":
                res = orchestrator.execute_agent_session(
                    mode="upload",
                    uploaded_files=body.get("files") or [],
                    hitl_gate2_approved=bool(body.get("hitl_approved", False)),
                    approver_name=approver_name,
                    instructor_name=instructor_name,
                    exam_brief_text=brief_text,
                    exam_brief_name=brief_name,
                )
                self._send_json(200, res)
                return

            if path == "/api/hitl/approve":
                res = orchestrator.approve_hitl_gate2(
                    run_id=str(body.get("run_id") or ""),
                    approver_name=approver_name or "Giảng viên / Analyst Nhóm 7",
                    instructor_name=instructor_name,
                    uploaded_files=body.get("files"),
                    exam_brief_text=brief_text,
                    exam_brief_name=brief_name,
                )
                self._send_json(200, res)
                return

            if path == "/api/test/replay":
                res = orchestrator.run_live_test_t07(
                    run_id=str(body.get("run_id") or "live_t07"),
                    custom_replay_csv=body.get("custom_csv"),
                    custom_filename=str(body.get("custom_filename") or "replay_batch.csv"),
                )
                self._send_json(200, res)
                return

            if path == "/api/test/missing-col":
                res = orchestrator.run_live_test_t08(
                    run_id=str(body.get("run_id") or "live_t08"),
                    custom_broken_csv=body.get("custom_csv"),
                    custom_filename=str(body.get("custom_filename") or "broken_missing_unit_price.csv"),
                )
                self._send_json(200, res)
                return

            self._send_json(404, {"error": f"API endpoint không tồn tại: {path}"})
        except ValueError as ve:
            self._send_json(422, {"error": str(ve), "circuit_breaker": "MISSING_REQUIRED_COLUMNS" in str(ve)})
        except Exception as exc:
            self._send_json(500, {"error": f"Lỗi xử lý hệ thống: {exc}"})


# ==============================================================================
# VERCEL PYTHON NATIVE HANDLER (`@vercel/python` BaseHTTPRequestHandler)
# ==============================================================================
class handler(AgentHandler):
    """Vercel Serverless Function entrypoint (zero external dependencies)."""

    pass


class _ReuseServer(ThreadingHTTPServer):
    allow_reuse_address = True


def main() -> None:
    env_port = os.environ.get("PORT", "").strip()
    default_port = int(env_port) if env_port.isdigit() else 8090
    default_host = "0.0.0.0" if env_port else "127.0.0.1"

    parser = argparse.ArgumentParser(description="DA301 Đề 09 — Nhóm 7 Enterprise Web AI Agent")
    parser.add_argument("--host", default=default_host)
    parser.add_argument("--port", type=int, default=default_port)
    args = parser.parse_args()

    srv = _ReuseServer((args.host, args.port), AgentHandler)
    print(f"DA301 Đề 09 — Nhóm 7 Enterprise Web AI Agent đang chạy tại: http://{args.host}:{args.port}", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        srv.shutdown()


if __name__ == "__main__":
    main()
