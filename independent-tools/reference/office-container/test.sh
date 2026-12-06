#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")" && pwd)"
fixtures="$1"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
for name in fixture.docx fixture.xlsx fixture.pptx; do
  mkdir "$work/$name"
  bash "$root/run.sh" "$fixtures/$name" "$work/$name"
  test -s "$work/$name/result.pdf"
  pdftotext "$work/$name/result.pdf" "$work/$name/text.txt"
  case "$name" in
    *.docx) grep -q 'YORPHIVES OFFICE REFERENCE' "$work/$name/text.txt";;
    *.xlsx) grep -q 'YORPHIVES SPREADSHEET REFERENCE' "$work/$name/text.txt";;
    *.pptx) grep -q 'YORPHIVES SLIDE REFERENCE' "$work/$name/text.txt";;
  esac
done
mkdir "$work/rejected"
python3 - "$work/invalid.docx" <<'PY'
import zipfile,sys
with zipfile.ZipFile(sys.argv[1],'w') as z:
    z.writestr('../escape.xml','bad')
    z.writestr('[Content_Types].xml','<Types/>')
    z.writestr('word/document.xml','<document/>')
PY
if bash "$root/run.sh" "$work/invalid.docx" "$work/rejected"; then
  echo "Unsafe input unexpectedly accepted" >&2
  exit 1
fi
test ! -e "$work/rejected/result.pdf"
echo "Office isolated runtime: DOCX XLSX PPTX conversions and unsafe archive rejection passed"
