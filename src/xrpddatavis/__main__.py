"""Interface for ``python -m xrpddatavis``."""

from pathlib import Path

import click

from xrpddatavis._version import __version__
from xrpddatavis.config import Config

__all__ = ["main"]


@click.group(invoke_without_command=True)
@click.version_option(version=__version__, message="%(version)s")
@click.option(
    "--config",
    type=click.Path(path_type=Path),
    default=None,
    help="Path to config file",
)
@click.option(
    "--host",
    type=str,
    default=None,
    help="Host override",
)
@click.option(
    "--port",
    type=int,
    default=None,
    help="port override",
)
@click.pass_context
def main(
    ctx: click.Context,
    host: str | None,
    port: int | None,
    config: Path | None,
) -> None:

    try:
        loaded_config = Config.load_config(config)
    except FileNotFoundError as fnfe:
        raise FileNotFoundError(f"Config file not found: {fnfe.filename}") from fnfe

    if host:
        loaded_config.server.host = host

    if port:
        loaded_config.server.port = port

    ctx.ensure_object(dict)
    ctx.obj["config"] = loaded_config

    if ctx.invoked_subcommand is None:
        print("Please invoke subcommand!")


@main.command(name="serve")
@click.pass_context
def serve(ctx: click.Context):

    import uvicorn

    from xrpddatavis.server import start_api

    config = ctx.obj["config"]

    uvicorn.run(
        start_api(config),
        factory=False,
        host=config.server.host,
        port=int(config.server.port),
        reload=False,
    )


# frontend/ only exists in a source checkout (it isn't shipped in the wheel)
DEFAULT_FRONTEND_DIR = Path(__file__).resolve().parents[2] / "frontend"


@main.command(name="build")
@click.option(
    "--frontend-dir",
    type=click.Path(path_type=Path, file_okay=False),
    default=DEFAULT_FRONTEND_DIR,
    show_default=True,
    help="Path to the frontend source directory",
)
@click.option(
    "--install/--no-install",
    default=True,
    show_default=True,
    help="Run 'npm ci' before building",
)
def build(frontend_dir: Path, install: bool):
    """Rebuild the web frontend into the package's static/ directory."""

    import shutil
    import subprocess

    if not (frontend_dir / "package.json").is_file():
        raise click.ClickException(
            f"No package.json in {frontend_dir} - build needs a source checkout, "
            "or pass --frontend-dir"
        )

    npm = shutil.which("npm")
    if npm is None:
        raise click.ClickException("npm not found on PATH")

    steps = [["ci"]] if install else []
    steps.append(["run", "build"])

    for args in steps:
        label = " ".join(["npm", *args])
        click.echo(f"Running '{label}' in {frontend_dir}")
        result = subprocess.run([npm, *args], cwd=frontend_dir)
        if result.returncode != 0:
            raise click.ClickException(
                f"'{label}' failed with exit code {result.returncode}"
            )

    click.echo("Frontend built")


# examples/ only exists in a source checkout (it isn't shipped in the wheel)
DEFAULT_DEMO_SCRIPT = Path(__file__).resolve().parents[2] / "examples" / "feed_demo.py"

# what each beamline's demo posts: how many scans, which data types per scan
# (None = every type the demo script knows), and points per curve
DEMO_PRESETS: dict[str, dict] = {
    # total scattering: one PDFgetX3 job per scan - pxrd, I(Q), S(Q), F(Q), G(r)
    "i15-1": {"count": 3, "data_types": None, "points": 1500},
    # high-resolution powder diffraction: many long pxrd patterns
    "i11": {"count": 20, "data_types": ["pxrd"], "points": 20000},
}


@main.command(name="plot_demo")
@click.option(
    "--beamline",
    type=click.Choice(list(DEMO_PRESETS)),
    default="i15-1",
    show_default=True,
    help="Which beamline's kind of data to post",
)
@click.option(
    "--demo-script",
    type=click.Path(path_type=Path, dir_okay=False),
    default=DEFAULT_DEMO_SCRIPT,
    show_default=True,
    help="Path to the demo feed script",
)
@click.pass_context
def plot_demo(ctx: click.Context, beamline: str, demo_script: Path):
    """Post made-up demo scans (examples/feed_demo.py) to a running server."""

    import runpy

    if not demo_script.is_file():
        raise click.ClickException(
            f"No demo script at {demo_script} - plot_demo needs a source checkout, "
            "or pass --demo-script"
        )

    config = ctx.obj["config"]
    # a server bound to every interface is still reached via localhost
    host = "localhost" if config.server.host == "0.0.0.0" else config.server.host
    url = f"http://{host}:{config.server.port}"

    preset = DEMO_PRESETS[beamline]
    demo = runpy.run_path(str(demo_script))
    demo["post_scans"](
        url=url,
        count=preset["count"],
        data_types=preset["data_types"] or demo["DATA_TYPES"],
        points=preset["points"],
        start_filenumber=1,
        instrument_session="cm12345-1",
        interval=0.0,
    )


if __name__ == "__main__":
    main()
