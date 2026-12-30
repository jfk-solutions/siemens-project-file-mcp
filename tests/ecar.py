"""Time either ECar V20 question. Run with a local .zap20 path and optional --plc."""
import json
import os
from pathlib import Path
import re
import statistics
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET

root = Path(__file__).resolve().parents[1]
dll = Path(os.environ.get("MCP_TEST_DLL", root / "SiemensMcp/bin/Release/net10.0/SiemensMcp.dll")).resolve()


def conveyor(xml):
    """Follow the LAD power rail through the contacts to the conveyor coil."""
    networks = ET.fromstring(xml).findall(".//SW.Blocks.CompileUnit")
    net = networks[1]
    if "Start Conveyor" not in [node.text for node in net.iter("Text")]:
        raise ValueError("Unexpected network 2")
    parts = net.find(".//{*}Parts")
    symbols = {a.get("UId"): ".".join(c.get("Name") for c in a.iterfind(".//{*}Component"))
               for a in parts.findall("{*}Access")}
    elements = {p.get("UId"): p for p in parts.findall("{*}Part")}
    operands, following = {}, {}
    for wire in net.findall(".//{*}Wire"):
        if len(wire) != 2:
            raise ValueError("Expected unbranched rung")
        left, right = wire
        if right.get("Name") == "operand":
            operands[right.get("UId")] = symbols[left.get("UId")]
        elif right.get("Name") == "in":
            following[left.get("UId")] = right.get("UId")
    current = None
    conditions = []
    for _ in range(len(elements)):
        current = following[current]
        part = elements[current]
        if part.get("Name") == "Coil":
            if operands[current] != "statConveyor":
                raise ValueError("Unexpected coil")
            return conditions
        if part.get("Name") != "Contact":
            raise ValueError("Unexpected logic")
        negated = part.find("{*}Negated[@Name='operand']") is not None
        conditions.append((operands[current], not negated))
    raise ValueError("Missing conveyor coil")


def measure(directory):
    config = directory / "settings.json"
    config.write_text(json.dumps({"ecar": {"kind": "tia", "file": str(Path(sys.argv[1]).resolve())}}))
    with subprocess.Popen(["dotnet", str(dll)], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          text=True, encoding="utf-8", env=dict(os.environ, SIEMENS_MCP_CONFIG=str(config))) as process:
        count = 0

        def request(method, params, notify=False):
            nonlocal count
            count += 1
            msg = dict(jsonrpc="2.0", method=method, params=params)
            if not notify:
                msg["id"] = count
            process.stdin.write(json.dumps(msg) + "\n")
            process.stdin.flush()
            if not notify:
                line = process.stdout.readline()
                if not line:
                    raise RuntimeError("Server exited. Check license and configuration.")
                result = json.loads(line)["result"]
                if result.get("isError"):
                    raise RuntimeError(result["content"][0]["text"])
                return result

        def pages(tool, **args):
            offset = 0
            while offset is not None:
                result = request("tools/call", dict(name=tool, arguments=dict(source="ecar", offset=offset, **args)))
                page = json.loads(result["content"][0]["text"])
                yield page
                offset = page["nextOffset"]

        def plc():
            start = time.perf_counter_ns()
            block = next(m for page in pages("search_objects", kind="PlcBlock", query="01_BodyShop")
                         for m in page["matches"] if m["name"] == "01_BodyShop")
            xml = "".join(p["content"] for p in pages("read_object", id=block["id"], limit=32000))
            if conveyor(xml) != [("statAuto", True), ("statStart", True),
                                 ("robot1.Error", False), ("robot2.Error", False)]:
                raise RuntimeError("Unexpected conveyor logic")
            return (time.perf_counter_ns() - start) / 1e6

        def hmi():
            start = time.perf_counter_ns()
            pairs = []
            for page in pages("search_objects", kind="HmiScreen", query="Application_Robot_", limit=100):
                for match in page["matches"]:
                    if match["name"].endswith(("_Left", "_Right")):
                        content = "".join(p["content"] for p in pages("read_object", id=match["id"], limit=32000))
                        pairs.append(set(re.findall(r'"TagName":"(BodyShop_WeldingPoint\d+)"', content)))
            if len(pairs) != 2 or pairs[0] != pairs[1] or len(pairs[0]) != 3:
                raise RuntimeError("Expected the two ECar robot screens with three common tag names.")
            return (time.perf_counter_ns() - start) / 1e6

        request("initialize", dict(protocolVersion="2025-06-18", capabilities={}, clientInfo=dict(name="ecar", version="1")))
        request("notifications/initialized", {}, True)
        compare = plc if "--plc" in sys.argv[2:] else hmi
        first = compare()
        warm = statistics.median(compare() for _ in range(25))
        process.stdin.close()
        process.wait(timeout=15)
        print(f"First {first:.3f} ms, repeated median {warm:.3f} ms")
        return first, warm


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as temp:
        firsts, repeats = zip(*(measure(Path(temp)) for _ in range(5)))
        print(f"Median: {statistics.median(firsts):.3f} ms first, {statistics.median(repeats):.3f} ms repeated")
