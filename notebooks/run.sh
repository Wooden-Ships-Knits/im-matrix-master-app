#!/bin/sh
# Run a notebooks/ script with openpyxl on the path.
#
# The host python has no openpyxl and `python -m venv` cannot bootstrap
# pip in this sandbox, so the library is installed with
# `pip3 install --target "$LIBS" openpyxl` and put on PYTHONPATH here.
# LIBS defaults to the session scratchpad; set it to anywhere durable.
LIBS="${LIBS:-/private/tmp/claude-501/-Users-woodenship-Library-CloudStorage-GoogleDrive-web-pt-infashion-com--25-05-26-14-53--Shared-drives-WEB-SERVER-LUTHFI-SAS-L-im-master-app/050dfa29-997f-44eb-a3dd-86388f50c936/scratchpad/libs}"
PY="${PY:-/Library/Frameworks/Python.framework/Versions/3.11/bin/python3}"
script="$1"; shift
PYTHONPATH="$LIBS" "$PY" "$(dirname "$0")/$script" "$@"
