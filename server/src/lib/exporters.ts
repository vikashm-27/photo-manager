export interface ExportSelectionRow {
  folderName: string;
  originalFilename: string;
  comments: string[];
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function generateCsv(rows: ExportSelectionRow[]): string {
  const header = "folder_name,original_filename,comment";
  const lines = rows.map((row) =>
    [
      escapeCsvCell(row.folderName || "General"),
      escapeCsvCell(row.originalFilename),
      escapeCsvCell(row.comments.join(" | ")),
    ].join(",")
  );
  return [header, ...lines].join("\r\n");
}

export function generateTxt(rows: ExportSelectionRow[]): string {
  return rows.map((r) => r.originalFilename).join("\n");
}

export function generateLightroomFilter(rows: ExportSelectionRow[]): string {
  const baseNames = rows.map((r) => {
    const dotIdx = r.originalFilename.lastIndexOf(".");
    return dotIdx > 0 ? r.originalFilename.slice(0, dotIdx) : r.originalFilename;
  });
  return Array.from(new Set(baseNames)).join(", ");
}

export function generateWindowsBat(): string {
  // Reads filenames from selected.txt in the same folder and copies matching name.* (RAW or JPEG)
  return `@echo off
setlocal enabledelayedexpansion

if not exist "selected.txt" (
  echo ERROR: Please place selected.txt in the same folder as this script.
  pause
  exit /b 1
)

if not exist "Selected_For_Album" mkdir "Selected_For_Album"

set /a COPIED=0
for /f "usebackq delims=" %%F in ("selected.txt") do (
  set "BASE=%%~nF"
  for /r %%M in ("!BASE!.*") do (
    if /i not "%%~dpM"=="%~dp0Selected_For_Album\\" (
      copy /y "%%M" "Selected_For_Album\\" >nul
      set /a COPIED+=1
    )
  )
)

echo Done. Copied !COPIED! matching files into Selected_For_Album.
pause
`;
}

export function generateMacCommand(): string {
  // Double-clickable macOS .command script reading selected.txt and matching name.*
  return `#!/bin/bash
set -e
cd "$(dirname "$0")"

if [ ! -f "selected.txt" ]; then
  echo "ERROR: Please place selected.txt in the same folder as this script."
  read -p "Press Enter to exit..."
  exit 1
fi

mkdir -p "Selected_For_Album"
COPIED=0

while IFS= read -r line || [ -n "$line" ]; do
  line="$(echo "$line" | tr -d '\r')"
  [ -z "$line" ] && continue
  base="\${line%.*}"
  while IFS= read -r -d '' match; do
    cp -f "$match" "Selected_For_Album/"
    COPIED=$((COPIED + 1))
  done < <(find . -path "./Selected_For_Album" -prune -o -type f -name "\${base}.*" -print0)
done < "selected.txt"

echo "Done. Copied $COPIED matching files into Selected_For_Album."
read -p "Press Enter to close..."
`;
}
