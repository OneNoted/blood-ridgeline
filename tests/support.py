from pathlib import Path
import json
import subprocess

ROOT = Path(__file__).resolve().parents[1]
BINARY = subprocess.check_output(["mise", "which", "transfusion"], cwd=ROOT, text=True).strip()


def invoke(*args, expected=0, timeout=15):
    result = subprocess.run([BINARY, "run", "--", *map(str, args)], cwd=ROOT, timeout=timeout, capture_output=True)
    assert result.returncode == expected, (args, result.returncode, result.stdout[:200], result.stderr[:300])
    if expected:
        assert not result.stdout and result.stderr
    return result


def query(*args):
    return json.loads(invoke(*args).stdout)


def grid_text(rows, west=0, south=0, step=1, missing=-9999, centered=False):
    mode = "center" if centered else "corner"
    offset = step / 2 if centered else 0
    fields = [f"ncols {len(rows[0])}", f"nrows {len(rows)}", f"xll{mode} {west + offset}",
              f"yll{mode} {south + offset}", f"cellsize {step}", f"NODATA_value {missing}"]
    for row in rows:
        assert len(row) == len(rows[0])
        fields.append(" ".join(str(missing if value is None else value) for value in row))
    return "\n".join(fields) + "\n"
