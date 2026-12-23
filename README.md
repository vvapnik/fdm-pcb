# FDM-PCB

**Live:** https://vvapnik.github.io/fdm-pcb/

Browser-only tool for [open-garden](https://github.com/vvapnik/open-garden-rack): converts Gerber/Excellon
files from any CAD (Fusion, KiCad, EasyEDA…) into a 3D-printable **relief PCB** and a silkscreen, printed in plastic or on paper.

- **Single-sided:** one STL — substrate (default 1.6 mm) with copper areas raised (default 0.8 mm) so copper foil can be glued on top.
- **Double-sided:** two STL halves split through the middle of the substrate (default 0.6 mm each + 0.8 mm relief), aligned by drill holes.
- **STEP:** each part can also be exported as a STEP B-rep (substrate + copper bodies, drill holes as true cylinders) for editing in CAD.
- **Plastic silkscreen (single-sided, multi-filament printers):** a colour 3MF for Bambu Studio with board, copper relief and
  legend as separate parts, each with its own filament. The legend is a flush inlay (default 0.4 mm deep) on the flat
  underside or on the copper side, where copper cuts it. Thin strokes are widened so the slicer keeps them: use 0.52 mm
  for a 0.4 mm nozzle and 0.27 mm for a 0.2 mm one (small text is only legible with the 0.2 mm nozzle).
- **PDF for a normal printer:** silkscreen and/or copper layers as vectors at exact 1:1 scale. Copper is a cheat sheet for
  cutting the foil, as seen from the foil side. Layers share a page where they fit, or go on separate pages.

All thicknesses and clearance settings are adjustable in the UI. No backend: files never leave the browser.

Stack: Vite + TypeScript, tracespace (Gerber parsing), manifold-3d (Clipper2-based 2D booleans/offsets and 3D), three.js (preview), jsPDF + svg2pdf.js (PDF).

```bash
npm install
npm run dev
```

Pushing to `main` deploys to GitHub Pages (`.github/workflows/pages.yml`).

Plans and tasks live on the Lab board: `backlog task list --project fdm-pcb` · plan diagram: `fdm-pcb-plan.html` next to this repo in the Lab workspace

Developed with the help of Claude Code (Anthropic).

## License

MIT, see [LICENSE](LICENSE).
