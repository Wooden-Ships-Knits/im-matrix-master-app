"""Collect validation findings and write laporan_validasi.xlsx.

BERAT stops the upload; PERINGATAN lets it run and is only recorded.
"""
import pandas as pd

BERAT = "BERAT"
PERINGATAN = "PERINGATAN"


class BuildError(Exception):
    """A finding that makes it impossible to build the templates at all."""


class Issues:
    def __init__(self):
        self.items = []

    def add(self, level, code, message, row=None, collection=None, name=None):
        self.items.append({
            "JENIS": level,
            "KODE": code,
            "PESAN": message,
            "BARIS EXCEL": row,
            "COLLECTION": collection,
            "NAME": name,
        })

    def fatal(self, code, message):
        self.add(BERAT, code, message)
        raise BuildError(message)

    @property
    def has_errors(self):
        return any(item["JENIS"] == BERAT for item in self.items)

    def frame(self):
        columns = ["JENIS", "KODE", "PESAN", "BARIS EXCEL", "COLLECTION", "NAME"]
        return pd.DataFrame(self.items, columns=columns)

    def counts(self):
        df = self.frame()
        if df.empty:
            return pd.DataFrame(columns=["JENIS", "KODE", "JUMLAH"])
        return (
            df.groupby(["JENIS", "KODE"], sort=False).size()
            .reset_index(name="JUMLAH")
            .sort_values(["JENIS", "JUMLAH"], ascending=[True, False])
        )


def write_report(path, issues, summary, info):
    status = "GAGAL - upload tidak boleh jalan" if issues.has_errors else "LOLOS"
    header = pd.DataFrame(
        [("STATUS", status)] + list(info.items()),
        columns=["HAL", "NILAI"],
    )
    with pd.ExcelWriter(path, engine="openpyxl") as writer:
        header.to_excel(writer, sheet_name="Ringkasan", index=False)
        summary.to_excel(writer, sheet_name="Ringkasan", index=False, startrow=len(header) + 2)
        issues.counts().to_excel(writer, sheet_name="Jumlah Masalah", index=False)
        issues.frame().to_excel(writer, sheet_name="Masalah", index=False)
        for sheet in writer.sheets.values():
            autofit(sheet)


def autofit(sheet, limit=80):
    for column_cells in sheet.columns:
        width = max((len(str(c.value)) for c in column_cells if c.value is not None), default=0)
        sheet.column_dimensions[column_cells[0].column_letter].width = min(width + 2, limit)
