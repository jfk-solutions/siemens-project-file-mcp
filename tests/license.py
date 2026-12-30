"""A missing or invalid license must block startup before any project or PLC access."""
from pathlib import Path
import shutil
import subprocess
import tempfile

build = Path(__file__).resolve().parents[1] / "SiemensMcp/bin/Release/net10.0"
with tempfile.TemporaryDirectory() as temp:
    app = Path(temp) / "app"
    shutil.copytree(build, app, ignore=shutil.ignore_patterns("*.[lL][iI][cC]*"))
    for data in (None, b"", b"invalid license"):
        if data is not None:
            (app / "tiafileformat.license").write_bytes(data)
        result = subprocess.run(["dotnet", "SiemensMcp.dll"], cwd=app, capture_output=True,
                                input=b"", timeout=20)
        assert result.returncode == 3, (result.returncode, result.stderr)
        assert not result.stdout and b"valid TiaFileFormat license" in result.stderr
print("Missing, empty and invalid licenses denied before MCP startup")
