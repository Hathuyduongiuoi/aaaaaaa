"""Backward-compatible Facade over Modular Web AI Agent Architecture (orchestrator, validation, database, reporting, skills/)."""

from __future__ import annotations

from orchestrator import (
    SESSIONS_DIR,
    approve_hitl_gate2,
    execute_agent_session,
    get_session_download_path as get_download_path,
    run_live_test_t07 as run_live_replay_test,
    run_live_test_t08 as run_live_missing_col_test,
)
from validation import (
    QUARANTINE_THRESHOLD_PCT,
    WEB_AGENT_DIR,
    ensure_bundled_de09,
    extract_docx_text,
    inspect_bundled_de09_files,
    inspect_csv_payload,
    parse_exam_brief,
    resolve_drive_link,
)

__all__ = [
    "QUARANTINE_THRESHOLD_PCT",
    "SESSIONS_DIR",
    "WEB_AGENT_DIR",
    "approve_hitl_gate2",
    "ensure_bundled_de09",
    "execute_agent_session",
    "extract_docx_text",
    "get_download_path",
    "inspect_bundled_de09_files",
    "inspect_csv_payload",
    "parse_exam_brief",
    "resolve_drive_link",
    "run_live_missing_col_test",
    "run_live_replay_test",
]
