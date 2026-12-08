#!/usr/bin/env python3
"""Publish the output of serve-long-feed.mjs --export under the existing Vercel route."""

import argparse
import hashlib
import re
import shutil
from pathlib import Path


ASSET_ROOT = "/internet-design-long-feed"
HOME = "/internet-design"
CASE_STUDIES = ("lore", "adit", "icebreaker")
ASSET_DIRECTORIES = (
    "2025/fuc", "Experience", "Logos", "coordinate-thumbnail", "fonts",
    "internet-design", "media", "surfaces", "work",
)


def export(source: Path, destination: Path) -> None:
    home = (source / "index.html").read_text()
    destination.mkdir(parents=True, exist_ok=True)

    for name in ASSET_DIRECTORIES:
        shutil.copytree(source / name, destination / name, dirs_exist_ok=True,
                        ignore=shutil.ignore_patterns(".DS_Store"))
    for name in ("favicon.png", "Myself.png"):
        shutil.copy2(source / name, destination / name)

    (destination / "assets").mkdir(exist_ok=True)
    for attribute, suffix in (("src", "js"), ("href", "css")):
        original = re.search(fr'{attribute}="(\./assets/index-[\w-]+\.{suffix})"', home)
        if not original:
            raise ValueError(f"Long Feed export is missing its {suffix} entry")
        entry = (source / original[1]).read_text()
        if suffix == "js":
            entry = re.sub(
                r'''(?<=["'`])\./(?=(?:media|surfaces|internet-design)/)''',
                f"{ASSET_ROOT}/",
                entry,
            )
            entry = re.sub(
                r'''(?<=["'`])/(?=(?:work|Logos|Experience|coordinate-thumbnail|2025/fuc)/|Myself\.png)''',
                f"{ASSET_ROOT}/",
                entry,
            )
            entry = entry.replace('`/2025/${', f'`{ASSET_ROOT}/2025/${{')

        digest = hashlib.sha256(entry.encode()).hexdigest()[:12]
        name = f"index-{digest}.{suffix}"
        (destination / "assets" / name).write_text(entry)
        home = home.replace(original[1], f"{ASSET_ROOT}/assets/{name}")

    home = home.replace('href="./favicon.png"', f'href="{ASSET_ROOT}/favicon.png"')
    (destination / "index.html").write_text(home)
    for slug in CASE_STUDIES:
        case = destination / "2025" / slug
        shutil.copytree(source / "2025" / slug, case, dirs_exist_ok=True,
                        ignore=shutil.ignore_patterns(".DS_Store"))
        html = (case / "index.html").read_text()
        html = re.sub(r'href="/(#[^"]*)?"', lambda match: f'href="{HOME}{match[1] or ""}"', html)
        (case / "index.html").write_text(html)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    options = parser.parse_args()
    export(options.source, options.destination)
