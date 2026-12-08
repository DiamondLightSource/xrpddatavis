import shutil
import subprocess
import sys
from pathlib import Path

import pytest
from click.testing import CliRunner

from xrpddatavis import __version__
from xrpddatavis.__main__ import DEFAULT_DEMO_SCRIPT, DEFAULT_FRONTEND_DIR, main


def test_cli_version():
    cmd = [sys.executable, "-m", "xrpddatavis", "--version"]
    assert subprocess.check_output(cmd).decode().strip() == __version__


@pytest.fixture
def frontend_dir(tmp_path: Path) -> Path:
    (tmp_path / "package.json").write_text("{}")
    return tmp_path


@pytest.fixture
def npm_calls(monkeypatch: pytest.MonkeyPatch) -> list[tuple[list[str], Path]]:
    """Stand in for npm: record each call instead of running it."""
    calls: list[tuple[list[str], Path]] = []

    def fake_run(cmd, cwd):
        calls.append((cmd, cwd))
        return subprocess.CompletedProcess(cmd, 0)

    monkeypatch.setattr(shutil, "which", lambda name: f"/usr/bin/{name}")
    monkeypatch.setattr(subprocess, "run", fake_run)
    return calls


def test_build_default_frontend_dir_is_source_checkout():
    assert (DEFAULT_FRONTEND_DIR / "package.json").is_file()


def test_build_installs_then_builds(frontend_dir, npm_calls):
    result = CliRunner().invoke(main, ["build", "--frontend-dir", str(frontend_dir)])

    assert result.exit_code == 0, result.output
    assert npm_calls == [
        (["/usr/bin/npm", "ci"], frontend_dir),
        (["/usr/bin/npm", "run", "build"], frontend_dir),
    ]
    assert "Frontend built" in result.output


def test_build_no_install_skips_npm_ci(frontend_dir, npm_calls):
    result = CliRunner().invoke(
        main, ["build", "--frontend-dir", str(frontend_dir), "--no-install"]
    )

    assert result.exit_code == 0, result.output
    assert npm_calls == [(["/usr/bin/npm", "run", "build"], frontend_dir)]


def test_build_missing_package_json(tmp_path, npm_calls):
    result = CliRunner().invoke(main, ["build", "--frontend-dir", str(tmp_path)])

    assert result.exit_code == 1
    assert "No package.json" in result.output
    assert npm_calls == []


def test_build_npm_not_on_path(frontend_dir, monkeypatch):
    monkeypatch.setattr(shutil, "which", lambda name: None)

    result = CliRunner().invoke(main, ["build", "--frontend-dir", str(frontend_dir)])

    assert result.exit_code == 1
    assert "npm not found" in result.output


def test_build_stops_on_failed_step(frontend_dir, monkeypatch):
    calls = []

    def failing_run(cmd, cwd):
        calls.append(cmd)
        return subprocess.CompletedProcess(cmd, 2)

    monkeypatch.setattr(shutil, "which", lambda name: f"/usr/bin/{name}")
    monkeypatch.setattr(subprocess, "run", failing_run)

    result = CliRunner().invoke(main, ["build", "--frontend-dir", str(frontend_dir)])

    assert result.exit_code == 1
    assert "'npm ci' failed with exit code 2" in result.output
    assert calls == [["/usr/bin/npm", "ci"]]


@pytest.fixture
def uvicorn_calls(monkeypatch: pytest.MonkeyPatch) -> dict:
    """Stand in for uvicorn: record what serve would run instead of serving."""
    import uvicorn

    calls: dict = {}

    def fake_run(app, **kwargs):
        calls.update(kwargs)
        app.state.store.close()  # nothing serves it, so nothing else will

    monkeypatch.setattr(uvicorn, "run", fake_run)
    monkeypatch.delenv("CONFIG_PATH", raising=False)
    return calls


def test_serve_runs_uvicorn(uvicorn_calls):
    result = CliRunner().invoke(main, ["serve"])
    assert result.exit_code == 0, result.output
    assert uvicorn_calls["port"] == 8000


def test_serve_host_and_port_overrides(uvicorn_calls):
    result = CliRunner().invoke(
        main, ["--host", "127.0.0.1", "--port", "9000", "serve"]
    )
    assert result.exit_code == 0, result.output
    assert (uvicorn_calls["host"], uvicorn_calls["port"]) == ("127.0.0.1", 9000)


def test_no_subcommand_says_so():
    assert "Please invoke subcommand!" in CliRunner().invoke(main, []).output


def test_plot_demo_default_script_is_source_checkout():
    assert DEFAULT_DEMO_SCRIPT.is_file()


@pytest.fixture
def demo_calls(tmp_path, monkeypatch) -> tuple[Path, list[dict]]:
    """Stand in for the demo script: record what post_scans is asked to send."""
    import runpy

    script = tmp_path / "demo.py"
    script.touch()
    calls: list[dict] = []
    monkeypatch.setattr(
        runpy,
        "run_path",
        lambda path: {
            "DATA_TYPES": ["pxrd", "gr"],
            "post_scans": lambda **kw: calls.append(kw),
        },
    )
    monkeypatch.delenv("CONFIG_PATH", raising=False)
    return script, calls


def test_plot_demo_posts_i15_1_scans_to_configured_server(demo_calls):
    script, calls = demo_calls
    result = CliRunner().invoke(
        main, ["--port", "9001", "plot_demo", "--demo-script", str(script)]
    )

    assert result.exit_code == 0, result.output
    assert len(calls) == 1
    assert calls[0]["url"] == "http://localhost:9001"
    assert calls[0]["data_types"] == ["pxrd", "gr"]
    assert (calls[0]["count"], calls[0]["points"]) == (3, 1500)


def test_plot_demo_i11_posts_long_pxrd_patterns(demo_calls):
    script, calls = demo_calls
    result = CliRunner().invoke(
        main, ["plot_demo", "--beamline", "i11", "--demo-script", str(script)]
    )

    assert result.exit_code == 0, result.output
    assert calls[0]["data_types"] == ["pxrd"]
    assert (calls[0]["count"], calls[0]["points"]) == (20, 20000)


def test_plot_demo_missing_script(tmp_path):
    result = CliRunner().invoke(
        main, ["plot_demo", "--demo-script", str(tmp_path / "nope.py")]
    )
    assert result.exit_code != 0
    assert "No demo script" in result.output
