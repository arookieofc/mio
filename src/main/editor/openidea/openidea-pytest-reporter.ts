// Loaded by pytest in the run process so failure selectors keep their exact node IDs.
export const PYTEST_REPORTER = String.raw`
import json
import os
from pathlib import Path

_cases = {}
_complete = True
_collect_failed = False
_root = None
_worker = False
_detail_budget = 1024 * 1024


def pytest_configure(config):
    global _root, _worker
    _root = str(getattr(config, "rootpath", None) or config.rootdir)
    _worker = hasattr(config, "workerinput")


def pytest_collectreport(report):
    global _collect_failed
    if report.failed:
        _collect_failed = True


def pytest_runtest_logreport(report):
    global _complete, _detail_budget
    if _worker or report.outcome not in ("passed", "failed", "skipped"):
        return
    if report.when != "call" and report.passed:
        return
    node_id = report.nodeid
    if len(node_id) > 8192 or (node_id not in _cases and len(_cases) >= 4000):
        _complete = False
        return
    previous = _cases.get(node_id)
    if previous and previous["status"] == "failed":
        return
    location, line, _ = report.location
    detail = report.longreprtext[: min(8192, _detail_budget)] if report.failed else ""
    _detail_budget -= len(detail)
    _cases[node_id] = {
        "nodeId": node_id,
        "location": location,
        "line": line + 1 if isinstance(line, int) else None,
        "status": report.outcome,
        "durationMs": report.duration * 1000,
        "detail": detail,
    }


def pytest_sessionfinish(session, exitstatus):
    if _worker:
        return
    Path(os.environ["MIO_PYTEST_REPORT_FILE"]).write_text(
        json.dumps(
            {"root": _root, "complete": _complete and not _collect_failed,
             "exitCode": int(exitstatus), "cases": list(_cases.values())},
            ensure_ascii=False
        ),
        encoding="utf-8"
    )
`
