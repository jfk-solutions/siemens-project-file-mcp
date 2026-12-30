"""End-to-end MCP checks. Does not connect to a PLC."""
import json
import os
from pathlib import Path
import statistics
import subprocess
import time
import sys
import tempfile
import zipfile

root = Path(__file__).resolve().parents[1]
dll = Path(os.environ.get("MCP_TEST_DLL", root / "SiemensMcp/bin/Release/net10.0/SiemensMcp.dll")).resolve()


def run(directory):
    # One section with a DB7 and two data words, no pre-header.
    data = bytearray(384)
    data[8:16] = b"TESTDEMO"
    data[20] = 3
    data[22] = data[83] = data[136] = data[146] = data[150] = 1
    data[256:270] = bytes.fromhex("70700107000000000007002a0035")
    (directory / "demo.s5d").write_bytes(data)
    with zipfile.ZipFile(directory / "demo.zip", "w") as archive:
        archive.writestr("demo.s5d", data)
    config = directory / "settings.json"
    sources = {
        "s5": {"kind": "step5", "file": "demo.s5d"},
        "zip": {"kind": "step5", "file": "demo.zip"},
        "lab": {"kind": "s71500", "address": "192.0.2.1"},
        "old": {"kind": "s7400", "address": "192.0.2.2"},
    }
    for i, file in enumerate(sys.argv[1:]):
        sources[f"s7{i}"] = {"kind": "step7", "file": str(Path(file).resolve())}
    if tia := os.environ.get("MCP_TEST_TIA"):
        sources["tia"] = {"kind": "tia", "file": str(Path(tia).resolve())}
    config.write_text(json.dumps(sources))
    with subprocess.Popen(["dotnet", str(dll)], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          text=True, encoding="utf-8", env=dict(os.environ, SIEMENS_MCP_CONFIG=str(config))) as process:
        count = 0

        def request(method, params, notification=False):
            nonlocal count
            count += 1
            msg = dict(jsonrpc="2.0", method=method, params=params)
            if not notification:
                msg["id"] = count
            process.stdin.write(json.dumps(msg) + "\n")
            process.stdin.flush()
            if not notification:
                reply = json.loads(process.stdout.readline())
                assert reply["id"] == count and "result" in reply, reply
                return reply["result"]

        def call(tool, error=False, **args):
            result = request("tools/call", dict(name=tool, arguments=args))
            assert result.get("isError", False) == error, result
            text = result["content"][0]["text"]
            return text if error else json.loads(text)

        request("initialize", dict(protocolVersion="2025-06-18", capabilities={}, clientInfo=dict(name="smoke", version="1")))
        request("notifications/initialized", {}, True)
        tools = {t["name"]: t for t in request("tools/list", {})["tools"]}
        assert tools["write_signal"]["annotations"].get("destructiveHint", True)
        assert not tools["write_signal"]["annotations"].get("readOnlyHint", False)
        listed = {s["source"]: s for s in call("list_sources")}
        assert listed["old"]["supported"] == (os.name == "nt")
        assert "permitted" in call("write_signal", True, source="lab", name="x", expected="0", value="1", confirm=True)
        if os.name != "nt":
            assert "supported CPU" in call("read_signals", True, source="old", names=["MW10"])
        assert "not confirmed" in call("write_signal", True, source="lab", name="x", expected="0", value="1", confirm=False)
        assert "Unknown source" in call("describe_source", True, source="../unknown")
        call("search_objects", True, source="s5", limit=101)
        for source in ["s5", "zip"]:
            assert call("describe_source", source=source)["kinds"] == {"S5_DB": 1}
            result = call("search_objects", source=source, query="42", fullText=True)
            assert result["matches"][0]["name"] == "DB7", result
            page = call("read_object", source=source, id=0, limit=3)
            assert page["content"] == "DB7" and page["nextOffset"] == 3
            assert "53" in call("read_object", source=source, id=0, offset=3)["content"]
            call("read_object", True, source=source, id=-1)
            call("close_source", source=source)
            assert call("describe_source", source=source)["total"] == 1
        for i in range(len(sys.argv) - 1):
            source = f"s7{i}"
            first = call("search_objects", source=source, limit=1)
            assert first["nextOffset"] == 1
            matches = call("search_objects", source=source, kind="FB", query="COM_RST", fullText=True)
            hit = matches["matches"][0]
            assert "COM_RST" in call("read_object", source=source, id=hit["id"])["content"]
            if os.environ.get("MCP_BENCHMARK"):
                call("close_source", source=source)
                start = time.perf_counter_ns()
                total = call("describe_source", source=source)["total"]
                load = (time.perf_counter_ns() - start) / 1e6
                times = []
                for _ in range(101):
                    start = time.perf_counter_ns()
                    page = call("search_objects", source=source, query="COM_RST", fullText=True)
                    times.append((time.perf_counter_ns() - start) / 1e6)
                    assert page["matches"] and not page["unreadable"]
                print(f"{source} ({total} objects) index {load:.2f} ms, first search {times[0]:.2f} ms, "
                      f"warm median {statistics.median(times[1:]):.3f} ms, p95 {sorted(times[1:])[94]:.3f} ms")
        if tia:
            summary = call("describe_source", source="tia")
            assert summary["total"] > 0
            print(f"TIA: {summary['total']} objects")
            for kind in ("PlcBlock", "HmiScreen", "WinCCScript"):
                if not summary["kinds"].get(kind):
                    continue
                first = call("search_objects", source="tia", kind=kind, limit=1)["matches"][0]
                page = call("read_object", source="tia", id=first["id"])
                assert page["total"] and page["kind"] == kind
                if kind == "HmiScreen":
                    assert '"Layers"' in page["content"] or page["nextOffset"] is not None
                # A non-matching query forces conversion of every object of this kind.
                check = call("search_objects", source="tia", kind=kind, fullText=True,
                             query="__mcp_smoke_conversion_probe__")
                assert not check["unreadable"] and check["nextOffset"] is None, check
            call("close_source", source="tia")
        process.stdin.close()
        assert process.wait(timeout=10) == 0
        print(f"Passed {count} MCP messages using {len(tools)} available tools")


with tempfile.TemporaryDirectory() as folder:
    run(Path(folder))
