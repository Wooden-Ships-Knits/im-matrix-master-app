"""python -m im2sf build --season F27 [--input "Input/F27 IM MASTER.xlsx"]
python -m im2sf pricebooks --season F27 [--target sandbox|production] [--apply]
python -m im2sf run --season F27 [--input ...] [--target sandbox|production] [--apply]
python -m im2sf run --season F27 --lewati-berat [--apply]   # uji coba sandbox tanpa produk berkesalahan berat
python -m im2sf batch --season F27 [--input ...] [--target ...] [--force] [--output ...] [--input-dir ...]
python -m im2sf upload-batch --season F27 --batch <folder> --user <email> --yes [--output ...] [--input-dir ...]

Exit code build: 0 = lolos, 1 = ada kesalahan berat (upload tidak boleh jalan),
2 = build tidak bisa jalan (file, sheet, kolom atau header grup bermasalah).
Exit code pricebooks: 0 = semua pricebook siap, 1 = ada yang belum ada / dobel /
tidak aktif, 2 = tidak bisa jalan (pengaturan atau koneksi).
Exit code run: 0 = selesai tanpa baris gagal, 1 = validasi atau pricebook belum
siap, atau ada baris gagal (lihat upload_log.xlsx), 2 = tidak bisa jalan.
run tanpa --apply adalah dry-run: menghitung dan menyimpan log + payload, tidak menulis.
Exit code batch: 0 = batch siap direview, tidak ada IM baru, atau dilewati karena ada proses lain yang sedang
berjalan; 1 = batch tertahan atau error tak terduga; 2 = season atau target salah.
Exit code upload-batch: 0 = diupload; 1 = ditolak, sebagian gagal, atau error; 2 = tanpa --yes (atau season salah).
batch dan upload-batch membaca/menulis --output (default Output/) dan membaca --input-dir (default Input/).
"""
import argparse
import sys
import traceback
from pathlib import Path

from .build import PROJECT_DIR, build
from .season import SeasonError, load_season


def print_pricebooks(check):
    for r in check.rows:
        note = f"  {r['note']}" if r["note"] else ""
        print(f"  {r['pricebook']:<22} {r['status']:<18} {r['id'] or '-':<20}{note}")


def run_pricebooks(args):
    # Imported here so build keeps working without Salesforce packages or .env.
    from .pricebooks import ensure_pricebooks
    from .salesforce import TargetError, connect

    try:
        season = load_season(args.season)
        sf, org = connect(args.target)
    except (SeasonError, TargetError, KeyError) as exc:
        print(f"GAGAL: {exc}")
        return 2
    print(f"Org  : {org['Name']} ({org['Id']}) {args.target}")
    print(f"Mode : {'APPLY - pricebook yang belum ada dibuat' if args.apply else 'cek saja, tidak menulis'}")
    check = ensure_pricebooks(sf, season, apply=args.apply)
    print_pricebooks(check)
    if check.ok:
        print("STATUS: semua pricebook siap")
        return 0
    hint = "" if args.apply else "; jalankan dengan --apply untuk membuat yang belum ada"
    print(f"STATUS: pricebook belum siap, upload tidak boleh jalan{hint}")
    return 1


def run_build(args):
    """Build and print its summary. Returns (result, exit code) — result is None if it could not run."""
    try:
        result = build(args.season, args.input, samples_path=getattr(args, "samples", None))
    except SeasonError as exc:
        print(f"GAGAL: {exc}")
        return None, 2

    counts = result.issues.counts()
    print(f"Output: {result.run_dir}")
    for collection, steps in result.templates.items():
        sizes = ", ".join(f"{step}={len(df)}" for step, df in steps.items())
        print(f"  {collection}: {sizes}")
    if not counts.empty:
        print("Temuan validasi:")
        for _, row in counts.iterrows():
            print(f"  {row['JENIS']:<10} {row['KODE']:<28} {row['JUMLAH']}")
    if result.fatal:
        print("GAGAL: build berhenti; lihat laporan_validasi.xlsx")
        return result, 2
    print("STATUS build: " + ("LOLOS" if result.ok else "GAGAL - ada kesalahan berat, upload tidak boleh jalan"))
    return result, 0 if result.ok else 1


def save_skipped(result, skipped):
    """produk_dilewati.xlsx: the products a --lewati-berat run leaves out, with their BERAT codes."""
    import pandas as pd

    from .validation import BERAT, autofit

    codes = {}
    for item in result.issues.items:
        if item["JENIS"] == BERAT and (item["COLLECTION"], item["NAME"]) in skipped:
            codes.setdefault((item["COLLECTION"], item["NAME"]), set()).add(item["KODE"])
    rows = [{"COLLECTION": c, "NAME": n, "KESALAHAN": ", ".join(sorted(codes.get((c, n), {"SKU_GANDA"})))}
            for c, n in sorted(skipped)]
    path = result.run_dir / "produk_dilewati.xlsx"
    with pd.ExcelWriter(path, engine="openpyxl") as writer:
        pd.DataFrame(rows, columns=["COLLECTION", "NAME", "KESALAHAN"]).to_excel(writer, index=False)
        autofit(writer.sheets["Sheet1"])
    return path


def run_upload(args):
    from .build import skip_error_products
    from .pricebooks import ensure_pricebooks
    from .salesforce import TargetError, connect
    from .upload import upload

    if args.lewati_berat and args.target != "sandbox":
        print("GAGAL: --lewati-berat hanya untuk uji coba di sandbox.")
        return 2
    result, code = run_build(args)
    if result is None or result.fatal:
        return 2
    templates, ok = result.templates, result.ok
    if args.lewati_berat and not result.ok:
        try:
            templates, skipped = skip_error_products(result.templates, result.issues)
        except ValueError as exc:
            print(f"GAGAL: --lewati-berat tidak bisa dipakai, {exc}")
            return 1
        sent = sum(len(steps["step1"]) for steps in templates.values())
        print(f"UJI COBA SANDBOX: {len(skipped)} produk dengan kesalahan berat dilewati, {sent} produk dikirim; "
              f"daftar: {save_skipped(result, skipped)}")
        ok = True
    if not ok and args.apply:
        print("Upload tidak dijalankan: perbaiki kesalahan berat di laporan_validasi.xlsx dulu.")
        return 1
    if not ok:
        print("PERHATIAN: validasi belum lolos; dry-run tetap jalan sebagai pratinjau, --apply akan ditolak.")

    season = load_season(args.season)
    try:
        sf, org = connect(args.target)
    except (TargetError, KeyError) as exc:
        print(f"GAGAL: {exc}")
        return 2
    print(f"\nOrg  : {org['Name']} ({org['Id']}) {args.target}")
    print(f"Mode : {'APPLY - menulis ke Salesforce' if args.apply else 'DRY-RUN - tidak menulis'}")

    check = ensure_pricebooks(sf, season, apply=args.apply)
    print("Pricebook:")
    print_pricebooks(check)
    if args.apply and not check.ok:
        print("Upload tidak dijalankan: pricebook belum siap.")
        return 1
    # Dry-run: pricebooks that would be created get a placeholder id.
    pricebook_ids = {r["pricebook"]: r["id"] or f"<pricebook baru: {r['pricebook']}>" for r in check.rows}

    log = upload(sf, season, templates, pricebook_ids, apply=args.apply)
    path = log.save(result.run_dir)
    print("\nHasil per step:")
    for _, row in log.counts().iterrows():
        print(f"  {row['STEP']:<34} {row['AKSI']:<14} {row['JUMLAH']}")
    for note in log.notes:
        print(f"  Catatan: {note}")
    print(f"Log: {path}")
    print(f"Payload JSON: {result.run_dir}/payload_step*.json")
    if log.failed:
        print(f"STATUS: {log.failed} baris gagal; lihat upload_log.xlsx. Jalankan ulang setelah diperbaiki.")
        return 1
    if not ok:
        return 1
    print("STATUS: " + ("selesai" if args.apply else "dry-run selesai, belum ada yang ditulis"))
    return 0


def describe_batch(batch_dir, meta):
    """One line about a batch: folder, status, target, what holds it, what the dry run found."""
    parts = [f"Batch {Path(batch_dir).name}: {meta['status']}", f"target {meta['target']}"]
    if meta.get("blocking"):
        parts.append("tertahan: " + ", ".join(meta["blocking"]))
    counts = meta.get("dry_run")
    if counts:
        parts.append(f"dry-run: {counts['insert']} insert, {counts['update']} update, {counts['skipped']} dilewati, "
                     f"{counts['pricebooks_to_create']} pricebook baru")
    if meta.get("error"):
        parts.append(meta["error"])
    return " · ".join(parts)


def run_batch(args):
    """For the VM timer: make a batch when Input/ holds an IM that differs from the newest batch. With no new IM,
    a newest batch whose dry run failed (a temporary Salesforce or network problem) gets the dry run again, in its
    own folder.

    Exit code: 0 = batch ready, nothing new, or skipped because another create or an upload is running (try again
    at the next tick, so the timer's unit does not count as failed); 1 = batch held, or an unexpected error (the
    traceback goes to stderr); 2 = bad season or target."""
    from . import batch as B
    from .salesforce import TargetError, connect, default_target

    try:
        root = args.output / load_season(args.season).season
    except SeasonError as exc:
        print(f"GAGAL: {exc}")
        return 2
    try:
        if not args.force and not args.input and not B.is_new_input(root, input_dir=args.input_dir):
            latest = B.latest_batch(root)
            meta = B.read_meta(latest) if latest else {}
            if meta.get("dry_run_failed") and meta["status"] == B.DITAHAN:
                meta = B.retry_dry_run(latest, connect)
                print("Dry-run diulang. " + describe_batch(latest, meta))
                return 0 if meta["status"] == B.SIAP else 1
            print("Tidak ada IM baru; batch tidak dibuat.")
            return 0
        try:
            target = args.target or default_target()
        except TargetError as exc:
            print(f"GAGAL: {exc}")
            return 2
        batch_dir = B.create_batch(args.season, target, connect, input_path=args.input, output_root=args.output,
                                   input_dir=args.input_dir)
        meta = B.read_meta(batch_dir)
        print(describe_batch(batch_dir, meta))
        return 0 if meta["status"] == B.SIAP else 1
    except B.BatchError as exc:
        print(f"Dilewati: {exc}")
        return 0
    except Exception as exc:
        print(f"GAGAL: {exc!r}")
        traceback.print_exc()
        return 1


def run_upload_batch(args):
    """Upload one reviewed batch (testing / fallback; the dashboard is the normal way).

    Exit code: 0 = diupload; 1 = refused (BatchError, EditError), partly failed or error; 2 = no --yes (nothing is
    read or sent), or a bad season."""
    from . import batch as B
    from .edits import EditError
    from .salesforce import connect

    if not args.yes:
        print("GAGAL: upload ke Salesforce butuh konfirmasi; tambahkan --yes kalau sudah yakin.")
        return 2
    try:
        batch_dir = args.output / load_season(args.season).season / args.batch
    except SeasonError as exc:
        print(f"GAGAL: {exc}")
        return 2
    try:
        meta = B.upload_batch(batch_dir, args.user, connect, input_dir=args.input_dir, part=args.bagian,
                              collections=args.collection)
    except (B.BatchError, EditError) as exc:
        print(f"GAGAL: {exc}")
        return 1
    status, upload = ((meta["sample"]["status"], meta["sample"]["upload"]) if args.bagian == B.SAMPLE
                      else (meta["status"], meta["upload"]))
    what = "reps sample" if args.bagian == B.SAMPLE else "produk utama"
    ok = status == B.DIUPLOAD
    if args.bagian == B.SAMPLE:   # per collection (19 Nov 2026): the sent groups count, not the whole
        groups = upload.get("collections") or []
        what += f" {', '.join(groups)}"
        ok = all(meta["sample"]["collections"][g]["status"] == B.DIUPLOAD for g in groups)
        status = B.DIUPLOAD if ok else B.SEBAGIAN
    print(f"Batch {args.batch} ({what}): {status} · target {meta['target']} · gagal {upload.get('failed', 0)} · "
          f"log {batch_dir / upload['files'] / 'upload_log.xlsx'}")
    return 0 if ok else 1


def main(argv=None):
    parser = argparse.ArgumentParser(prog="python -m im2sf", description="IM Master ke Salesforce")
    commands = parser.add_subparsers(dest="command", required=True)
    build_cmd = commands.add_parser("build", help="isi template Step 1–4 + laporan validasi")
    build_cmd.add_argument("--season", required=True, help="nama file di seasons/, mis. F27")
    build_cmd.add_argument("--input", help="file IM Master .xlsx (default: satu-satunya .xlsx di Input/)")
    build_cmd.add_argument("--samples", type=Path,
                           help="daftar reps sample (.json); default: Output/<season>/daftar_sample.json")
    pb_cmd = commands.add_parser("pricebooks", help="cek pricebook season di Salesforce; --apply membuat yang belum ada")
    pb_cmd.add_argument("--season", required=True, help="nama file di seasons/, mis. F27")
    pb_cmd.add_argument("--target", choices=["sandbox", "production"], default="sandbox", help="default: sandbox")
    pb_cmd.add_argument("--apply", action="store_true", help="buat pricebook yang belum ada (default: cek saja)")
    run_cmd = commands.add_parser("run", help="build lalu kirim Step 1–4 ke Salesforce (default: dry-run)")
    run_cmd.add_argument("--season", required=True, help="nama file di seasons/, mis. F27")
    run_cmd.add_argument("--input", help="file IM Master .xlsx (default: satu-satunya .xlsx di Input/)")
    run_cmd.add_argument("--target", choices=["sandbox", "production"], default="sandbox", help="default: sandbox")
    run_cmd.add_argument("--apply", action="store_true", help="tulis ke Salesforce (default: dry-run)")
    run_cmd.add_argument("--lewati-berat", action="store_true",
                         help="sandbox saja: lewati produk yang punya kesalahan berat (uji coba)")
    batch_cmd = commands.add_parser("batch", help="buat batch review (build + dry-run) kalau ada IM baru di Input/")
    batch_cmd.add_argument("--season", required=True, help="nama file di seasons/, mis. F27")
    batch_cmd.add_argument("--input", help="file IM tertentu (default: IM terbaru di Input/)")
    batch_cmd.add_argument("--target", choices=["sandbox", "production"], help="default: IM2SF_TARGET di .env")
    batch_cmd.add_argument("--force", action="store_true", help="buat batch walau IM sama dengan batch terakhir")
    ub_cmd = commands.add_parser("upload-batch", help="upload satu batch yang sudah direview")
    ub_cmd.add_argument("--season", required=True)
    ub_cmd.add_argument("--batch", required=True, help="nama folder batch, mis. 2026-11-12_102355")
    ub_cmd.add_argument("--user", required=True, help="email yang dicatat sebagai uploader")
    ub_cmd.add_argument("--yes", action="store_true", help="konfirmasi upload")
    ub_cmd.add_argument("--bagian", choices=["utama", "sample"], default="utama",
                        help="utama = produk utama tanpa sample (default); sample = hanya reps sample")
    ub_cmd.add_argument("--collection", action="append",
                        help="hanya dengan --bagian sample: collection yang dikirim (boleh diulang, mis. LUXE); default semua")
    for cmd in (batch_cmd, ub_cmd):
        cmd.add_argument("--output", type=Path, default=PROJECT_DIR / "Output", help="folder batch (default: Output/)")
        cmd.add_argument("--input-dir", type=Path, default=PROJECT_DIR / "Input", help="folder IM (default: Input/)")
    args = parser.parse_args(argv)

    if args.command == "pricebooks":
        return run_pricebooks(args)
    if args.command == "run":
        return run_upload(args)
    if args.command == "batch":
        return run_batch(args)
    if args.command == "upload-batch":
        return run_upload_batch(args)
    return run_build(args)[1]


if __name__ == "__main__":
    sys.exit(main())
