"""Bridge from the Node server to the local Horizon Python service.

Input is JSON on stdin. Output is exactly one JSON object on stdout.
This script intentionally reuses Horizon's src.mcp.service layer instead of
reimplementing fetch/score/filter/enrich/summarize logic in Node.
"""

from __future__ import annotations

import argparse
import asyncio
from contextlib import redirect_stdout
import json
import sys
import traceback
from pathlib import Path
from typing import Any


def _ok(command: str, data: dict[str, Any]) -> dict[str, Any]:
    return {"ok": True, "command": command, "data": data}


def _err(command: str, code: str, message: str, details: Any = None) -> dict[str, Any]:
    return {
        "ok": False,
        "command": command,
        "error": {"code": code, "message": message, "details": details},
    }


def _read_payload() -> dict[str, Any]:
    raw = sys.stdin.read().strip()
    if not raw:
        return {}
    payload = json.loads(raw)
    if not isinstance(payload, dict):
        raise ValueError("Bridge payload must be a JSON object.")
    return payload


def _load_service(horizon_path: str):
    path = Path(horizon_path).expanduser().resolve()
    if not (path / "src" / "main.py").exists() or not (path / "pyproject.toml").exists():
        raise ValueError(f"Invalid Horizon path: {path}")
    path_str = str(path)
    if path_str not in sys.path:
        sys.path.insert(0, path_str)
    from src.mcp.service import HorizonPipelineService  # type: ignore

    return HorizonPipelineService(), path


async def _run(command: str, payload: dict[str, Any]) -> dict[str, Any]:
    horizon_path = payload.get("horizonPath")
    if not isinstance(horizon_path, str) or not horizon_path.strip():
        return _err(command, "HZ_BRIDGE_INVALID_INPUT", "horizonPath is required.")

    service, _ = _load_service(horizon_path)
    config_path = payload.get("configPath")
    if config_path is not None and not isinstance(config_path, str):
        return _err(command, "HZ_BRIDGE_INVALID_INPUT", "configPath must be a string.")

    if command == "validate":
        data = await service.validate_config(
            horizon_path=horizon_path,
            config_path=config_path,
            sources=payload.get("sources"),
            check_env=bool(payload.get("checkEnv", True)),
        )
        _append_openbb_diagnostics(data, config_path)
        return _ok(command, data)

    if command == "fetch_items":
        data = await service.fetch_items(
            hours=int(payload.get("hours", 24)),
            horizon_path=horizon_path,
            config_path=config_path,
            sources=payload.get("sources"),
        )
        return _ok(command, data)

    if command == "limit_stage":
        run_id = payload.get("runId")
        stage = payload.get("stage")
        limit = int(payload.get("limit", 0))
        if not isinstance(run_id, str) or not run_id.strip():
            return _err(command, "HZ_BRIDGE_INVALID_INPUT", "runId is required.")
        if not isinstance(stage, str) or not stage.strip():
            return _err(command, "HZ_BRIDGE_INVALID_INPUT", "stage is required.")
        if limit <= 0:
            return _err(command, "HZ_BRIDGE_INVALID_INPUT", "limit must be greater than 0.")
        items = service.run_store.load_items(run_id, stage)
        before = len(items)
        limited = items[:limit]
        if len(limited) < before:
            service.run_store.save_items(run_id, stage, limited)
        return _ok(command, {"run_id": run_id, "stage": stage, "before": before, "after": len(limited), "limit": limit})

    if command == "score_items":
        data = await service.score_items(
            run_id=str(payload.get("runId", "")),
            source_stage=str(payload.get("sourceStage", "raw")),
            horizon_path=horizon_path,
            config_path=config_path,
        )
        return _ok(command, data)

    if command == "score_item":
        data = await _score_item(service, payload, horizon_path, config_path)
        return _ok(command, data)

    if command == "mark_score_item_failed":
        data = _mark_score_item_failed(service, payload, horizon_path, config_path)
        return _ok(command, data)

    if command == "filter_items":
        data = await service.filter_items(
            run_id=str(payload.get("runId", "")),
            threshold=payload.get("threshold"),
            topic_dedup=bool(payload.get("topicDedup", True)),
            horizon_path=horizon_path,
            config_path=config_path,
        )
        return _ok(command, data)

    if command == "enrich_items":
        data = await service.enrich_items(
            run_id=str(payload.get("runId", "")),
            source_stage=str(payload.get("sourceStage", "filtered")),
            horizon_path=horizon_path,
            config_path=config_path,
        )
        return _ok(command, data)

    if command == "generate_summary":
        data = await service.generate_summary(
            run_id=str(payload.get("runId", "")),
            language=str(payload.get("language", "zh")),
            source_stage=str(payload.get("sourceStage", "filtered")),
            horizon_path=horizon_path,
            config_path=config_path,
            save_to_horizon_data=bool(payload.get("saveToHorizonData", False)),
        )
        return _ok(command, data)

    if command == "run_pipeline":
        data = await service.run_pipeline(
            hours=int(payload.get("hours", 24)),
            languages=payload.get("languages"),
            threshold=payload.get("threshold"),
            horizon_path=horizon_path,
            config_path=config_path,
            sources=payload.get("sources"),
            enrich=bool(payload.get("enrich", True)),
            topic_dedup=bool(payload.get("topicDedup", True)),
            save_to_horizon_data=bool(payload.get("saveToHorizonData", False)),
        )
        return _ok(command, data)

    return _err(command, "HZ_BRIDGE_UNKNOWN_COMMAND", f"Unsupported command: {command}")


async def _score_item(
    service: Any,
    payload: dict[str, Any],
    horizon_path: str,
    config_path: str | None,
) -> dict[str, Any]:
    run_id = _required_string(payload, "runId")
    source_stage = str(payload.get("sourceStage", "raw"))
    index = int(payload.get("index", -1))

    source_items, ctx = service._load_stage_items(
        run_id=run_id,
        stage=source_stage,
        horizon_path=horizon_path,
        config_path=config_path,
    )
    total = len(source_items)
    if index < 0 or index >= total:
        raise ValueError(f"index must be between 0 and {max(total - 1, 0)}.")

    scored_items = _load_scored_or_source_items(service, ctx, run_id, source_items)
    ai_client = ctx.runtime.create_ai_client(ctx.config.ai)
    analyzer = ctx.runtime.ContentAnalyzer(ai_client)
    item = scored_items[index]

    timed_out = False
    failed = False
    reason = None
    try:
        await analyzer._analyze_item(item)
    except Exception as exc:
        failed = True
        reason = str(exc)
        _apply_score_fallback(item, reason)

    return _save_scored_progress(
        service=service,
        run_id=run_id,
        scored_items=scored_items,
        threshold=float(ctx.config.filtering.ai_score_threshold),
        completed=index + 1,
        extra={
            "index": index,
            "score": float(item.ai_score or 0.0),
            "timed_out": timed_out,
            "failed": failed,
            "reason": reason,
        },
    )


def _mark_score_item_failed(
    service: Any,
    payload: dict[str, Any],
    horizon_path: str,
    config_path: str | None,
) -> dict[str, Any]:
    run_id = _required_string(payload, "runId")
    source_stage = str(payload.get("sourceStage", "raw"))
    index = int(payload.get("index", -1))
    reason = str(payload.get("reason") or "AI scoring failed")

    source_items, ctx = service._load_stage_items(
        run_id=run_id,
        stage=source_stage,
        horizon_path=horizon_path,
        config_path=config_path,
    )
    total = len(source_items)
    if index < 0 or index >= total:
        raise ValueError(f"index must be between 0 and {max(total - 1, 0)}.")

    scored_items = _load_scored_or_source_items(service, ctx, run_id, source_items)
    item = scored_items[index]
    _apply_score_fallback(item, reason)
    return _save_scored_progress(
        service=service,
        run_id=run_id,
        scored_items=scored_items,
        threshold=float(ctx.config.filtering.ai_score_threshold),
        completed=index + 1,
        extra={
            "index": index,
            "score": float(item.ai_score or 0.0),
            "timed_out": False,
            "failed": True,
            "reason": reason,
        },
    )


def _load_scored_or_source_items(service: Any, ctx: Any, run_id: str, source_items: list[Any]) -> list[Any]:
    from src.mcp.horizon_adapter import dicts_to_items, items_to_dicts  # type: ignore

    try:
        scored_payload = service.run_store.load_items(run_id, "scored")
        if len(scored_payload) == len(source_items):
            return dicts_to_items(ctx.runtime, scored_payload)
    except Exception:
        pass
    return dicts_to_items(ctx.runtime, items_to_dicts(source_items))


def _apply_score_fallback(item: Any, reason: str) -> None:
    item.ai_score = 0.0
    item.ai_reason = reason
    item.ai_summary = item.ai_summary or item.title
    item.ai_tags = item.ai_tags or []


def _save_scored_progress(
    service: Any,
    run_id: str,
    scored_items: list[Any],
    threshold: float,
    completed: int,
    extra: dict[str, Any],
) -> dict[str, Any]:
    from src.mcp.horizon_adapter import items_to_dicts  # type: ignore

    service.run_store.save_items(run_id, "scored", items_to_dicts(scored_items))
    above_threshold = [x for x in scored_items if x.ai_score and x.ai_score >= threshold]
    meta = service.run_store.update_meta(
        run_id,
        {
            "scored_count": completed,
            "scored_threshold": threshold,
            "scored_above_threshold": len(above_threshold),
        },
    )
    return {
        "run_id": run_id,
        "index": int(extra.get("index", -1)),
        "total": len(scored_items),
        "scored": min(max(completed, 0), len(scored_items)),
        "above_threshold": len(above_threshold),
        "meta": meta,
        **extra,
    }


def _required_string(payload: dict[str, Any], key: str) -> str:
    value = payload.get(key)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{key} is required.")
    return value.strip()


def _append_openbb_diagnostics(data: dict[str, Any], config_path: str | None) -> None:
    selected = set(data.get("selected_sources") or [])
    enabled = set(data.get("enabled_sources") or [])
    if "openbb" not in selected and "openbb" not in enabled:
        return

    warnings = data.setdefault("warnings", [])
    try:
        import openbb  # type: ignore  # noqa: F401
    except ImportError:
        warnings.append(
            "OpenBB source is enabled but the optional 'openbb' package is not installed. "
            "Install it in the Horizon environment with: uv sync --extra openbb "
            "or uv pip install --only-binary=:all: openbb openbb-benzinga."
        )
        return

    providers = _openbb_providers(config_path)
    credential_providers = sorted(p for p in providers if p not in {"", "yfinance"})
    if credential_providers:
        warnings.append(
            "OpenBB provider credentials are resolved by the OpenBB SDK; configure provider "
            f"environment variables or OpenBB settings if required: {', '.join(credential_providers)}."
        )


def _openbb_providers(config_path: str | None) -> set[str]:
    if not config_path:
        return set()
    try:
        raw = json.loads(Path(config_path).read_text(encoding="utf-8"))
    except Exception:
        return set()
    openbb_cfg = ((raw.get("sources") or {}).get("openbb") or {})
    watchlists = openbb_cfg.get("watchlists") or []
    providers: set[str] = set()
    for watchlist in watchlists:
        if not isinstance(watchlist, dict):
            continue
        if watchlist.get("enabled") is False:
            continue
        provider = watchlist.get("provider")
        if isinstance(provider, str):
            providers.add(provider.strip())
    return providers


def main() -> None:
    parser = argparse.ArgumentParser(description="AIDA Horizon bridge")
    parser.add_argument(
        "command",
        choices=[
            "validate",
            "fetch_items",
            "limit_stage",
            "score_items",
            "score_item",
            "mark_score_item_failed",
            "filter_items",
            "enrich_items",
            "generate_summary",
            "run_pipeline",
        ],
    )
    args = parser.parse_args()

    try:
        payload = _read_payload()
        with redirect_stdout(sys.stderr):
            result = asyncio.run(_run(args.command, payload))
    except Exception as exc:
        result = _err(
            args.command,
            "HZ_BRIDGE_ERROR",
            str(exc),
            {"traceback": traceback.format_exc(limit=8)},
        )

    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
