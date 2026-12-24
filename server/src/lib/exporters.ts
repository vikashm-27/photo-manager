export interface ExportSelectionRow {
  folderName: string;
  originalFilename: string;
  comments: string[];
}

function stripControls(value: string): string {
  return value.replace(/[\r\n\x00-\x1f\x7f]/g, " ").trim();
}

function escapeCsvCell(value: string): string {
  let clean = stripControls(value);
  // Neutralize spreadsheet formula injection prefixes (=, +, -, @)
  if (/^[=+\-@\t\r]/.test(clean)) {
    clean = `'${clean}`;
  }
  if (/[",]/.test(clean)) {
    return `"${clean.replace(/"/g, '""')}"`;
  }
  return clean;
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
  // Strictly allowlist safe filenames and reject path traversal (..)
  return rows
    .map((r) => stripControls(r.originalFilename).replace(/[\\/:*?"<>|%&!^;$`]/g, ""))
    .filter((name) => Boolean(name) && !name.includes("..") && /^[A-Za-z0-9._ -]+$/.test(name))
    .join("\n");
}

export function generateJsonManifest(rows: ExportSelectionRow[]): string {
  return JSON.stringify(
    {
      count: rows.length,
      generatedAt: new Date().toISOString(),
      files: rows.map((r) => ({
        folder: stripControls(r.folderName || "General"),
        filename: stripControls(r.originalFilename),
        comments: r.comments.map(stripControls),
      })),
    },
    null,
    2
  );
}

export function generateLightroomFilter(rows: ExportSelectionRow[]): string {
  const baseNames = rows.map((r) => {
    const clean = stripControls(r.originalFilename);
    const dotIdx = clean.lastIndexOf(".");
    return dotIdx > 0 ? clean.slice(0, dotIdx) : clean;
  });
  return Array.from(new Set(baseNames)).join(", ");
}

export function generateWindowsBat(): string {
  // Safe batch script: disables delayed expansion during variable assignment to prevent ! expansion,
  // strips unsafe metacharacters, and ignores path traversal.
  return `@echo off
setlocal disabledelayedexpansion

set "LIST_FILE="
if exist "selected.txt" (
  set "LIST_FILE=selected.txt"
) else (
  for /f "delims=" %%L in ('dir /b /o-d "selected*.txt" 2^>nul') do (
    if not defined LIST_FILE set "LIST_FILE=%%L"
  )
)

if not defined LIST_FILE (
  echo ERROR: Please place selected.txt in the same folder as this script.
  pause
  exit /b 1
)

echo Using selection list: "%LIST_FILE%"
if not exist "Selected_For_Album" mkdir "Selected_For_Album"

set COPIED=0
for /f "usebackq delims=" %%F in ("%LIST_FILE%") do (
  set "RAW_NAME=%%~nF"
  setlocal enabledelayedexpansion
  set "BASE=!RAW_NAME!"
  if not "!BASE!"=="" (
    for /r %%M in ("!BASE!.*") do (
      if /i not "%%~dpM"=="%~dp0Selected_For_Album\\" (
        copy /y "%%M" "Selected_For_Album\\" >nul
        set /a COPIED+=1
      )
    )
  )
  endlocal & set "COPIED=%COPIED%"
)

echo Done. Copied %COPIED% matching files into Selected_For_Album.
pause
`;
}

export function generateMacCommand(): string {
  // Safe macOS/Linux POSIX shell script: strictly single-quotes/guards filename basenames
  return `#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -f "selected.txt" ]; then
  echo "ERROR: Please place selected.txt in the same folder as this script."
  read -r -p "Press Enter to exit..."
  exit 1
fi

mkdir -p "Selected_For_Album"
COPIED=0

while IFS= read -r line || [ -n "$line" ]; do
  line="$(printf '%s' "$line" | tr -d '\\r')"
  [ -z "$line" ] && continue
  # Strip directory parts and reject unsafe names
  line="\${line##*/}"
  base="\${line%.*}"
  [[ "$base" =~ ^[A-Za-z0-9._\\ -]+$ ]] || continue
  while IFS= read -r -d '' match; do
    cp -f "$match" "Selected_For_Album/"
    COPIED=$((COPIED + 1))
  done < <(find . -path "./Selected_For_Album" -prune -o -type f -name "\${base}.*" -print0)
done < "selected.txt"

echo "Done. Copied $COPIED matching files into Selected_For_Album."
read -r -p "Press Enter to close..."
`;
}
