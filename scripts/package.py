"""Publish a portable .NET 10 ZIP in a clean directory, with no local settings or license."""
import hashlib
from pathlib import Path
import subprocess
import tempfile
import zipfile

root = Path(__file__).resolve().parents[1]
output = root / "artifacts"
output.mkdir(exist_ok=True)
asset = output / "SiemensProjectFileMCP.zip"
runtime = {"SiemensMcp.runtimeconfig.json", "SiemensMcp.deps.json"}
required = runtime | {"SiemensMcp.dll", "TiaFileFormat.dll", "libnodave_jfkmod64.dll",
                      "DotNetSiemensPLCToolBoxLibrary.dll", "S7CommPlusDriver.dll"}

with tempfile.TemporaryDirectory() as tmp:
    app = Path(tmp) / "publish"
    subprocess.run(["dotnet", "publish", "SiemensMcp", "-c", "Release", "--self-contained", "false",
                    "-p:UseAppHost=false", "-p:DebugType=None", "-o", str(app)], cwd=root, check=True)
    with zipfile.ZipFile(asset, "w", zipfile.ZIP_DEFLATED) as archive:
        for path in sorted(app.rglob("*")):
            if path.is_symlink():
                raise RuntimeError(f"Refusing link: {path.name}")
            if not path.is_file() or path.suffix == ".pdb":
                continue
            name = path.relative_to(app).as_posix()
            if name not in runtime and path.suffix not in {".dll", ".dylib", ".so", ".a"}:
                raise RuntimeError(f"Unexpected publish file: {name}")
            archive.write(path, name)
        for name in ("README.md", "settings.example.json"):
            archive.write(root / name, name)
    with zipfile.ZipFile(asset) as archive:
        if not required.issubset(archive.namelist()) or archive.testzip() is not None:
            raise RuntimeError("Missing or corrupt binaries")
        extracted = Path(tmp) / "test"
        archive.extractall(extracted)
    result = subprocess.run(["dotnet", "SiemensMcp.dll"], cwd=extracted, capture_output=True,
                            timeout=25, input=b"")
    if result.returncode != 3 or result.stdout or b"valid TiaFileFormat license" not in result.stderr:
        raise RuntimeError("Packaged server did not reject missing license")

digest = hashlib.sha256(asset.read_bytes()).hexdigest()
asset.with_suffix(".zip.sha256").write_text(f"{digest}  {asset.name}\n", encoding="ascii")
print(asset, asset.stat().st_size, digest)
