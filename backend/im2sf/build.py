"""build: IM Master → 4 upload templates per collection + laporan_validasi.xlsx.

Each run writes to Output/<season>/<date-time>/ so earlier runs are kept.
"""
import shutil
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

import pandas as pd

from .reader import read_im
from .samples import SAMPLE_LIST, SampleListError, load_sample_list, mark_samples
from .season import load_season
from .templates import SAMPLE_SUFFIX, build_templates, sample_collection
from .validation import BERAT, BuildError, Issues, autofit, write_report

PROJECT_DIR = Path(__file__).resolve().parent.parent
STEP_FILES = {
    "step1": ("Step_1", "Upload Product {}.xlsx"),
    "step2": ("Step_2", "Upload Standard Pricebook {}.xlsx"),
    "step3": ("Step_3", "Upload Pricebook {}.xlsx"),
    "step4": ("Step_4", "Upload Additional Product Info {}.xlsx"),
}


@dataclass
class BuildResult:
    run_dir: Path
    issues: Issues
    templates: dict = field(default_factory=dict)
    fatal: bool = False

    @property
    def ok(self):
        return not self.fatal and not self.issues.has_errors


def default_input(issues, input_dir=PROJECT_DIR / "Input"):
    files = [p for p in Path(input_dir).glob("*.xlsx") if not p.name.startswith("~$")]
    if len(files) != 1:
        found = ", ".join(p.name for p in files) or "tidak ada"
        issues.fatal("INPUT_TIDAK_JELAS", f"Input/ harus berisi tepat 1 file .xlsx (ditemukan: {found}); atau pakai --input")
    return files[0]


def fill_collections(issues, records):
    # Row-level findings from the reader are logged before collections are known.
    by_row = {r["excel_row"]: r["collection"] for r in records}
    for item in issues.items:
        if item["COLLECTION"] is None and item["BARIS EXCEL"] in by_row:
            item["COLLECTION"] = by_row[item["BARIS EXCEL"]]


def save_template(df, path):
    with pd.ExcelWriter(path, engine="openpyxl") as writer:
        df.to_excel(writer, sheet_name="Sheet1", index=False)
        autofit(writer.sheets["Sheet1"])


def summary_frame(templates, season):
    wholesale = season.pricebooks["wholesale"]
    rows = []
    for collection, steps in templates.items():
        in_wholesale = int(steps["step3"]["PRICEBOOK2ID"].eq(wholesale).sum())
        rows.append({
            "COLLECTION": collection,
            "STEP 1 PRODUK": len(steps["step1"]),
            "STEP 2 STANDARD": len(steps["step2"]),
            "STEP 3 PRICEBOOK COLLECTION": len(steps["step3"]) - in_wholesale,
            "STEP 3 WHOLESALE": in_wholesale,
            "STEP 4 ADDITIONAL INFO": len(steps["step4"]),
        })
    return pd.DataFrame(rows)


def sample_list_path(season, output_root, samples_path=None):
    """The sample list a build uses: the given file, else the season's current list (None when there is none)."""
    if samples_path:
        return Path(samples_path)
    default = Path(output_root) / season.season / SAMPLE_LIST
    return default if default.is_file() else None


def build(season_name, input_path=None, output_root=PROJECT_DIR / "Output", now=None, input_dir=PROJECT_DIR / "Input",
          samples_path=None):
    """``samples_path``: the reps sample list (JSON); default the season's current list (samples.SAMPLE_LIST in
    Output/<season>/). A copy is kept in the run folder as daftar_sample.json."""
    issues = Issues()
    season = load_season(season_name)
    run_dir = Path(output_root) / season.season / (now or datetime.now()).strftime("%Y-%m-%d_%H%M%S")
    run_dir.mkdir(parents=True, exist_ok=True)
    result = BuildResult(run_dir, issues)
    info = {"Season": season.season, "Pengaturan": season.path.name, "Dijalankan": datetime.now().strftime("%Y-%m-%d %H:%M:%S")}

    try:
        input_path = Path(input_path) if input_path else default_input(issues, input_dir)
        info["Input"] = str(input_path)
        # Keep the IM first and read that copy, so the kept file is the one the templates came from
        # even if the original is replaced while the build runs.
        readable = input_path
        if input_path.is_file():
            readable = run_dir / f"input - {input_path.name}"
            shutil.copy2(input_path, readable)
        records, read_info = read_im(readable, season, issues, season.bom_slots)
        info.update(read_info)
        fill_collections(issues, records)
        entries = None
        samples = sample_list_path(season, output_root, samples_path) if season.kind == "product" else None
        if samples is not None:
            info["Daftar sample"] = str(samples)
            try:
                entries = load_sample_list(samples)
                shutil.copy2(samples, run_dir / SAMPLE_LIST)
            except SampleListError as exc:
                issues.add(BERAT, "DAFTAR_SAMPLE_RUSAK", str(exc))
                entries = []
        if season.kind == "product":   # swatches have no reps samples
            mark_samples(records, entries, list(season.collections), issues)
        result.templates = build_templates(records, season, issues)
    except BuildError:
        result.fatal = True

    for collection, steps in result.templates.items():
        for step, (folder, pattern) in STEP_FILES.items():
            (run_dir / folder).mkdir(exist_ok=True)
            save_template(steps[step], run_dir / folder / pattern.format(collection))

    shutil.copy2(season.path, run_dir / season.path.name)

    write_report(run_dir / "laporan_validasi.xlsx", issues, summary_frame(result.templates, season), info)
    return result


def skip_error_products(templates, issues):
    """Templates without the products that have a BERAT finding, for a sandbox trial upload.

    A product is skipped when a BERAT finding names it, or when its SKU is shared with
    another product (SKU_GANDA names only the first one). A row finding without a product
    (e.g. a row with no colour) produced no product, so there is nothing to skip. A BERAT
    finding with neither row nor product (a missing or doubled column) makes every product
    suspect, so it raises ValueError.
    Returns (templates, {(collection, NAME)}).
    """
    berat = [i for i in issues.items if i["JENIS"] == BERAT]
    general = sorted({i["KODE"] for i in berat if i["NAME"] is None and i["BARIS EXCEL"] is None})
    if general:
        raise ValueError("kesalahan berat yang tidak terikat ke produk: " + ", ".join(general))
    skipped = {(i["COLLECTION"], i["NAME"]) for i in berat if i["NAME"] is not None}

    by_sku = defaultdict(set)
    for collection, steps in templates.items():
        for sku, name in zip(steps["step1"]["SKU__C"], steps["step1"]["NAME"]):
            by_sku[sku].add((collection, name))
    shared = set()
    for products in by_sku.values():
        if len({name for _, name in products}) > 1:
            shared |= products
    skipped |= shared

    # A sample goes when its product goes, unless the only BERAT is a doubled NAME whose sample row the
    # sample list settled (SAMPLE_DARI_BARIS_DAFTAR): the other row is not the sample.
    codes = defaultdict(set)
    for i in berat:
        codes[(i["COLLECTION"], i["NAME"])].add(i["KODE"])
    settled = {(i["COLLECTION"], i["NAME"]) for i in issues.items if i["KODE"] == "SAMPLE_DARI_BARIS_DAFTAR"}
    collections = {c for c in templates if not c.endswith(SAMPLE_SUFFIX)} | {i["COLLECTION"] for i in berat if i["COLLECTION"]}
    clean = {}
    for collection, steps in templates.items():
        base = sample_collection(collection, collections) if collection.endswith(SAMPLE_SUFFIX) else collection
        drop = {name for c, name in skipped if c == base}
        if collection != base:
            drop = {name for name in drop
                    if (base, name) not in settled or (base, name) in shared
                    or codes[(base, name)] - {"PRODUK_GANDA_BEDA_NILAI"}}
            drop |= {name for c, name in skipped if c == collection}
        clean[collection] = {step: df[~df["NAME"].isin(drop)].reset_index(drop=True) for step, df in steps.items()}
    return clean, skipped
