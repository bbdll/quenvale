# Quenvale

Quenvale is a CSV viewer and editor that runs in the browser. Files stay on your machine. The app never uploads them and never overwrites the file you opened.

## Run

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 18473
```

Then visit `http://127.0.0.1:18473/`. Add `?demo=1` for the preview state, or `?selftest=1` to run the built-in checks.

## Features

- Open CSV or TSV by file picker or drag and drop
- Detect comma, semicolon, tab, or pipe, with a manual override
- Parse quoted fields, escaped quotes, newlines inside quotes, and a UTF-8 BOM
- Keep every cell as the text that was read, including leading zeros
- Virtualized grid with sticky headers, row numbers, column resize, and optional freeze of the first column
- Sort, filter rules, and search highlighting
- Inline edits, row and column changes, header rename, undo and redo
- Column stats, histograms for numeric columns, top values for text
- Cleaning: trim, drop duplicate rows, fill empty cells, change case, find and replace
- Export CSV or JSON as a new download

On first open the sample catalogue loads so the grid is not empty. SKU values such as `00041` stay five characters wide.

## Controls

| Action | Control |
| --- | --- |
| Move cell | Arrow keys |
| Edit cell | Enter or double-click |
| Rename header | Double-click the header |
| Sort column | Click the header |
| Search | Field in the toolbar, or Ctrl/Cmd+F |
| Undo / redo | Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z |
| Open file | Open button, or drop a file on the window |

View only locks edits. Files with 50,000 or more rows start in that mode.

## Tech notes

The parser is original RFC 4180 code in `js/csv.js`. Type badges (`TXT`, `NUM`, `MIX`) affect sort and stats only. Export quoting defaults to preserve: a field stays quoted if it arrived quoted, and is quoted again if the new value needs it.

No network calls at runtime. System fonts only. Works from a local file or a static server.

## License

MIT. See [LICENSE](LICENSE).

Part of my [portfolio](https://github.com/bbdll/portfolio).
