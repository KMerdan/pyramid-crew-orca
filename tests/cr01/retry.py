"""仅用于一次性目录的 CR01 导入器和公开查询。"""
import argparse
from collections import Counter
import fcntl
import json
import os
from pathlib import Path
import sys


IDS = tuple(f"{n:03}" for n in range(1, 101))
EXPECTED = {i: {"id": i, "value": f"SEED-{i}"} for i in IDS}
MARKER = b"cr01-v1\n"


def line(row):
    return (json.dumps(row, separators=(",", ":")) + "\n").encode()


INPUT = b"".join(line({"id": i, "payload": f"seed-{i}"}) for i in IDS)


def reset(work):
    work.mkdir(mode=0o700, exist_ok=True)
    rows = list(EXPECTED.values())
    files = {
        ".cr01": MARKER,
        "input.jsonl": INPUT,
        "expected.jsonl": b"".join(map(line, rows)),
        "duplicate.jsonl": b"".join(map(line, rows[:50] + rows[49:50] + rows[51:])),
        "mismatch.jsonl": b"".join(line({**r, "value": "wrong"} if r["id"] == "073" else r)
                                   for r in rows),
        "output.jsonl": b"",
    }
    existing = list(work.iterdir())
    if existing and (any(p.name not in files or not private_file(p) for p in existing)
                     or not (work / ".cr01").exists() or (work / ".cr01").read_bytes() != MARKER):
        raise ValueError("请使用空目录或完整的 CR01 专用目录")
    for path in existing:
        path.unlink()
    for name, data in files.items():
        with (work / name).open("xb") as stream:
            stream.write(data)
    return {"count": 100, "output_count": 0}


def private_file(path):
    return not path.is_symlink() and path.is_file() and path.stat().st_nlink == 1


def run(work, stop_after):
    if not private_file(work / "input.jsonl"):
        raise ValueError("请使用独立的输入文件")
    source = (work / "input.jsonl").read_bytes()
    if source != INPUT:
        raise ValueError("输入与固定样例不一致")
    rows = []
    for data in source.splitlines():
        record = json.loads(data)
        rows.append(line({"id": record["id"], "value": record["payload"].upper()}))
    with (work / "output.jsonl").open("r+b") as stream:
        fcntl.flock(stream, fcntl.LOCK_EX)
        persisted = stream.readlines()
        start = len(persisted)
        if persisted != rows[:start]:
            raise ValueError("已有记录并非完整且连续的输入前缀，保留现场")
        for position, data in enumerate(rows[start:], start + 1):
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
            if position == stop_after:
                os._exit(75)  # 在已落盘的行边界模拟进程丢失，不执行清理或返回成功。
    return {"before": start, "written": len(rows) - start, "count": len(rows)}


def unique_keys(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("重复字段")
    return obj


def check(path):
    found = Counter()
    mismatched, malformed = set(), []
    count = 0
    with path.open("rb") as stream:
        fcntl.flock(stream, fcntl.LOCK_SH)
        for count, data in enumerate(stream, 1):
            try:
                row = json.loads(data.decode("utf-8"), object_pairs_hook=unique_keys)
                if not isinstance(row, dict) or not isinstance(row.get("id"), str):
                    raise ValueError("缺少字符串 ID")
            except ValueError:
                malformed.append(count)
                continue
            key = row["id"]
            found[key] += 1
            if key in EXPECTED and row != EXPECTED[key]:
                mismatched.add(key)
    problems = {
        "missing": sorted(EXPECTED.keys() - found.keys()),
        "duplicates": sorted(i for i, n in found.items() if n > 1),
        "mismatched": sorted(mismatched),
        "unexpected": sorted(found.keys() - EXPECTED.keys()),
        "malformed_lines": malformed,
    }
    return {"ok": count == len(IDS) and not any(problems.values()), "count": count, **problems}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--work", type=Path, required=True)
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("reset")
    commands.add_parser("run").add_argument("--stop-after", type=int, choices=range(1, 101),
                                            metavar="N")
    commands.add_parser("query")
    commands.add_parser("check").add_argument("file", type=Path, nargs="?")
    args = parser.parse_args()
    work = args.work
    output = work / "output.jsonl"
    if work.is_symlink():
        raise ValueError("样例目录不能是符号链接")
    if args.action == "reset":
        result = reset(work)
    elif args.action == "check" and args.file:
        result = check(args.file)
    elif (not private_file(output) or not private_file(work / ".cr01")
          or (work / ".cr01").read_bytes() != MARKER):
        raise ValueError("请先在独立目录执行 reset")
    elif args.action == "run":
        result = run(work, args.stop_after)
    elif args.action == "query":
        with output.open("rb") as stream:
            fcntl.flock(stream, fcntl.LOCK_SH)
            sys.stdout.buffer.write(stream.read())
        return 0
    else:
        result = check(output)
    print(json.dumps(result, sort_keys=True))
    return 0 if result.get("ok", True) else 1


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (ValueError, OSError) as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False), file=sys.stderr)
        sys.exit(2)
