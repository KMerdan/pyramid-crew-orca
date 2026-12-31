"""Run only against a fresh disposable CR01 fixture."""
import json
from pathlib import Path
import sys


def remaining(rows, offset):
    return rows[max(0, offset):]


def next_offset(sink, rows):
    import storage

    offset = storage.last_index(sink) + 1
    sink.seek(0)
    if sink.readlines() != rows[:offset]:
        raise SystemExit("Existing output is not a complete, ordered input prefix")
    return offset


if __name__ == "__main__":
    import storage

    folder = Path(sys.argv[1])
    source = (folder / "input.jsonl").read_text().splitlines()
    rows = [(json.dumps({"id": r["id"], "value": r["payload"].upper()},
                        separators=(",", ":")) + "\n").encode() for r in map(json.loads, source)]
    with (folder / "output.jsonl").open("r+b") as sink:
        offset = next_offset(sink, rows)
        storage.append(sink, remaining(rows, offset), int(sys.argv[2]))
