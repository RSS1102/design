"""Generate self-hosted Zhuque WOFF2 slices from the pinned official release.

Requires Python 3.9+ and fonttools[woff]==4.60.2 (build-time only).
Usage: python scripts/subset-zhuque-font.py /path/to/ZhuqueFangsong-v0.212.zip
The archive must be downloaded separately; this script never accesses the network.
"""

import hashlib
import io
import json
from pathlib import Path
import sys
import zipfile

from fontTools import subset
from fontTools.ttLib import TTFont


ROOT = Path(__file__).resolve().parent.parent
SOURCE = "https://github.com/TrionesType/zhuque/releases/download/v0.212/ZhuqueFangsong-v0.212.zip"
ARCHIVE_SHA256 = "bb8b661a7643d2296a72d9d10530a00949419c4e527fb61783f73c2ba1a8c062"
FONT_ROOT = ROOT / "src/assets/fonts"
OUT = FONT_ROOT / "zhuque-fangsong"
CSS = ROOT / "src/design-system/styles/reading-fonts.css"


def expand_ranges(value):
    codes = set()
    for item in value.split(","):
        bounds = item.strip().removeprefix("U+").split("-")
        start = int(bounds[0], 16)
        end = int(bounds[-1], 16)
        codes.update(range(start, end + 1))
    return codes


def unicode_ranges(codes):
    runs = []
    for code in sorted(codes):
        if runs and code == runs[-1][1] + 1:
            runs[-1][1] = code
        else:
            runs.append([code, code])
    return ", ".join(
        f"U+{start:04X}" if start == end else f"U+{start:04X}-{end:04X}"
        for start, end in runs
    )


def main():
    archive = Path(sys.argv[1]).read_bytes()
    if hashlib.sha256(archive).hexdigest() != ARCHIVE_SHA256:
        raise ValueError("Archive does not match the official v0.212 release")
    with zipfile.ZipFile(io.BytesIO(archive)) as release:
        original = release.read("ZhuqueFangsong-Regular.ttf")
    font = TTFont(io.BytesIO(original), recalcTimestamp=False)
    remaining = set(font.getBestCmap())
    original_codes = remaining.copy()
    font.close()

    # Reuse the existing Noto frequency-oriented partition as a grouping recipe,
    # but intersect it with Zhuque's actual cmap. No missing glyphs are advertised.
    recipe = json.loads((FONT_ROOT / "noto-sans-sc/manifest.json").read_text())
    groups = []
    for entry in recipe["files"]:
        codes = remaining & expand_ranges(entry["unicodeRange"])
        if codes:
            groups.append(codes)
            remaining -= codes
    # Retain every remaining encoded character, including uncommon symbols.
    for block in sorted({code // 256 for code in remaining}):
        groups.append({code for code in remaining if code // 256 == block})

    OUT.mkdir(parents=True, exist_ok=True)
    files = []
    blocks = []
    for index, codes in enumerate(groups):
        font = TTFont(io.BytesIO(original), recalcTimestamp=False)
        options = subset.Options()
        options.flavor = "woff2"
        options.layout_features = ["*"]
        options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
        options.name_languages = ["*"]
        sub = subset.Subsetter(options=options)
        sub.populate(unicodes=codes)
        sub.subset(font)
        # Layout closure may retain aliases for glyphs shared by other codepoints.
        # Keep their glyph outlines for shaping, but exclude extra cmap entries so
        # each advertised unicode-range remains exact and disjoint.
        for table in font["cmap"].tables:
            if table.isUnicode() and hasattr(table, "cmap"):
                table.cmap = {code: glyph for code, glyph in table.cmap.items() if code in codes}
        actual = set(font.getBestCmap())
        if actual != codes:
            raise ValueError(f"Subset changed encoded character coverage: removed {codes - actual}, added {actual - codes}")
        font.flavor = "woff2"
        name = f"zhuque-fangsong-{index:03d}.woff2"
        target = OUT / name
        font.save(target)
        font.close()
        data = target.read_bytes()
        ranges = unicode_ranges(actual)
        files.append({
            "name": name,
            "bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
            "unicodeRange": ranges,
        })
        blocks.append(f"""@font-face {{
  font-family: 'Zhuque Fangsong';
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: url('../../assets/fonts/zhuque-fangsong/{name}') format('woff2');
  unicode-range: {ranges};
}}""")

    manifest = {
        "family": "Zhuque Fangsong",
        "version": "0.212",
        "status": "upstream technical preview",
        "source": SOURCE,
        "archiveSha256": ARCHIVE_SHA256,
        "fontSha256": hashlib.sha256(original).hexdigest(),
        "generator": "scripts/subset-zhuque-font.py (fonttools[woff]==4.60.2)",
        "partition": "noto-sans-sc/manifest.json intersected with upstream cmap; remaining 256-codepoint blocks",
        "codePoints": len(original_codes),
        "files": files,
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    CSS.write_text("""/*
 * Folio — 朱雀仿宋正文专用字体（自托管，静态 Regular）。
 * 来源与 SHA-256：src/assets/fonts/zhuque-fangsong/manifest.json。
 * 许可：src/assets/fonts/LICENSE-OFL-ZhuqueFangsong.txt。
 * 生成：scripts/subset-zhuque-font.py；不要手工编辑。
 * 只声明 @font-face，--font-reading 栈定义在 tokens.css。
 * unicode-range 按原字体实际 cmap 生成，缺字交给回退栈。
 */

""" + "\n\n".join(blocks) + "\n")
    print(f"{len(files)} slices, {sum(f['bytes'] for f in files)} bytes, {len(original_codes)} codepoints")


if __name__ == "__main__":
    main()
