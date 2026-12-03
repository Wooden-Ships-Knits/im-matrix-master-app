# Where this engine came from

Copied on 2026-12-03 from UPLOADS FALL (`IM_to_Salesforce`, branch `f27-reps-sample-swatch-prod`, HEAD `0dc7e27`
plus its uncommitted working tree: the chosen-product uploads and `status_produk.json` that production already
used). Spec: docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md.

Changed here, on purpose: salesforce.py (credentials from IM2SF_SF_*), season.py (IM2SF_SEASONS_DIR),
hold.py (new: the upload hold), upload.py and pricebooks.py (the hold; picklist case; numbers that do not fit a
field). Everything else is byte-identical to the source, so a build here equals a build there.
