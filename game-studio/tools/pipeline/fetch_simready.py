#!/usr/bin/env python3
"""Fetch assets of NVIDIA's SimReady dataset by name, into the folder the pipeline reads.

  python3 tools/pipeline/fetch_simready.py [--list] <asset name> ...        e.g. rack_large_empty_a01 pallet_a01
  ARCADIA_SIMREADY: where they go (default: data/simready beside the repository's root)

For each asset it asks Hugging Face for the list of its files (nvidia/simready-assets), leaves out what the pipeline never reads
(source art other than .mdl materials, and thumbnails other than the 256 px ones), and downloads the rest one at a time. A file
already there at its full size is not fetched again, so an interrupted run can simply be run again. --list only says what would
be fetched, and how much.

The dataset is (c) NVIDIA Corporation, licensed CC BY 4.0: each asset's own LICENSE.txt comes down with it. Anything built from
these models must carry the attribution (assets/manifest.json: "attribution"; the studio shows it on every game's title card).
"""
import json, os, sys, urllib.parse, urllib.request

REPO = "nvidia/simready-assets"
API = f"https://huggingface.co/api/datasets/{REPO}/tree/main/"
RAW = f"https://huggingface.co/datasets/{REPO}/resolve/main/"
HERE = os.path.dirname(os.path.abspath(__file__))
DEST = os.environ.get("ARCADIA_SIMREADY") or os.path.normpath(os.path.join(HERE, "..", "..", "..", "data", "simready"))


def wanted(p):
    if "/source_assets/" in p and not p.endswith(".mdl"): return False
    if "/.thumbs/" in p and not ("/256x256/" in p and p.endswith((".usd.png", ".usda.png"))): return False
    return True


def listing(asset):
    """Every file of one asset: [(path, size)]. The API pages its answer; follow the pages."""
    out, url = [], API + urllib.parse.quote(asset) + "?recursive=1&limit=1000"
    while url:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "arcadia-pipeline"}), timeout=60) as r:
            rows = json.load(r); link = r.headers.get("Link", "")
        out += [(x["path"], x["size"]) for x in rows if x["type"] == "file"]
        url = link[link.index("<") + 1:link.index(">")] if 'rel="next"' in link else None
    return out


def fetch(path, size):
    to = os.path.join(DEST, path)
    if os.path.isfile(to) and os.path.getsize(to) == size: return "there"
    os.makedirs(os.path.dirname(to), exist_ok=True)
    part = to + ".part"
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(RAW + urllib.parse.quote(path), headers={"User-Agent": "arcadia-pipeline"}), timeout=600) as r, open(part, "wb") as f:
                while True:
                    chunk = r.read(1 << 20)
                    if not chunk: break
                    f.write(chunk)
            if os.path.getsize(part) == size: os.replace(part, to); return "fetched"
        except Exception as err:      # the network: try again, then say so
            last = err
    if os.path.exists(part): os.remove(part)
    return "failed"


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]; only_list = "--list" in sys.argv
    if not args: print(__doc__); return 2
    total = {"fetched": 0, "there": 0, "failed": 0}; nbytes = 0
    for asset in args:
        if not asset.replace("_", "").isalnum(): print(f"{asset}: not the name of an asset"); return 2
        try: files = [(p, s) for p, s in listing(asset) if wanted(p)]
        except Exception as err: print(f"{asset}: could not be listed ({err})"); total["failed"] += 1; continue
        if not files: print(f"{asset}: nothing by that name in {REPO}"); total["failed"] += 1; continue
        size = sum(s for _, s in files); nbytes += size
        print(f"{asset}: {len(files)} files, {size / 1e6:.1f} MB" + ("" if only_list else f" -> {os.path.join(DEST, asset)}"))
        if only_list: continue
        for p, s in files: total[fetch(p, s)] += 1
    print(f"{nbytes / 1e6:.1f} MB in all" + ("" if only_list else f"; {total['fetched']} fetched, {total['there']} already there, {total['failed']} failed"))
    return 1 if total["failed"] else 0


if __name__ == "__main__":
    sys.exit(main())
