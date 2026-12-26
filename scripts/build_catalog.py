#!/usr/bin/env python3
"""
로컬 PC의 웹소설 원고(.txt) 폴더를 정적 JSON 파일과 catalog.json으로 변환하는 스크립트.
예시:
  python3 scripts/build_catalog.py --series ito --input ./local_ito_eps --out data
"""
import argparse
import json
import re
from pathlib import Path


def extract_ep_num(filename: str):
    m = re.search(r"(\d+)\s*화", filename)
    if m:
        return int(m.group(1))
    m = re.search(r"(\d+)", filename)
    return int(m.group(1)) if m else 999999


def main():
    parser = argparse.ArgumentParser(description="Build JSON episode files for Open Novel Archive")
    parser.add_argument("--series", required=True, help="Series ID (e.g., hanbando, jwachon, ito)")
    parser.add_argument("--input", required=True, help="Directory containing .txt episode files")
    parser.add_argument("--out", default="data", help="Output data directory (default: data)")
    args = parser.parse_args()

    if not re.fullmatch(r"[a-zA-Z0-9_-]+", args.series):
        parser.error(f"Invalid --series slug {args.series!r}: only [a-zA-Z0-9_-] allowed.")

    in_dir = Path(args.input)
    out_dir = Path(args.out)
    ep_dir = out_dir / "episodes" / args.series
    ep_dir.mkdir(parents=True, exist_ok=True)

    txt_files = sorted(in_dir.glob("*.txt"), key=lambda p: (extract_ep_num(p.name), p.name))
    added = []

    for f in txt_files:
        raw = None
        for enc in ("utf-8-sig", "utf-8", "cp949"):
            try:
                raw = f.read_text(encoding=enc).strip()
                break
            except Exception:
                continue
        if not raw:
            continue

        num_int = extract_ep_num(f.name)
        slug = str(num_int).zfill(3) if num_int < 999999 else re.sub(r"[^a-zA-Z0-9_-]", "", f.stem) or "ep"
        lines = raw.splitlines()
        title = f.stem
        body = raw
        if lines and (lines[0].startswith("[") or re.match(r"^(프롤로그|제?\d+화)", lines[0].strip())):
            title = lines[0].strip().strip("[]")
            body = "\n".join(lines[1:]).strip()

        ep = {
            "id": f"{args.series}-{slug}",
            "slug": slug,
            "num": f"{num_int}화" if num_int < 999999 else f.stem,
            "title": title,
            "chars": len(body),
            "body": body,
            "embedded": True,
        }
        (ep_dir / f"{slug}.json").write_text(json.dumps(ep, ensure_ascii=False, indent=2), encoding="utf-8")
        added.append({k: v for k, v in ep.items() if k != "body"})

    catalog_path = out_dir / "catalog.json"
    if catalog_path.exists():
        catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    else:
        catalog = {"author": "오현근 (Hyeon-Geun Oh)", "github": "ohhyeongeun", "series": []}

    existing = next((s for s in catalog.get("series", []) if s["id"] == args.series), None)
    if existing:
        by_id = {e["id"]: e for e in existing.get("episodes", [])}
        for e in added:
            by_id[e["id"]] = e
        existing["episodes"] = list(by_id.values())
    else:
        catalog["series"].append({"id": args.series, "title": args.series, "episodes": added})

    catalog_path.write_text(json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Processed {len(added)} episodes into {ep_dir} and updated {catalog_path}")


if __name__ == "__main__":
    main()
