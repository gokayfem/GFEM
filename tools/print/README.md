# Slice a GFEM export locally

Use a trusted installation of [PrusaSlicer](https://manpages.debian.org/testing/prusa-slicer/prusa-slicer.1.en.html) and Node 22 or newer. Export one FFF configuration from PrusaSlicer for your printer, nozzle, filament and print settings. Select text G-code and leave post-processing empty. The bridge rejects profiles that enable binary_gcode. Save the single configuration as an INI file. Configuration bundles and SLA profiles are unsupported.

From the repository root, preview the command with your own paths. On Windows use the console executable (typically prusa-slicer-console.exe).

~~~powershell
node tools/print/slice.js part.stl --profile trusted.ini --slicer "C:\Program Files\Prusa3D\PrusaSlicer\prusa-slicer-console.exe" --dry-run
~~~

The preview checks local files, including 3MF contents, and prints the argument array without launching PrusaSlicer or creating output. You may substitute a GFEM geometry-only .3mf file and add --out-dir followed by an existing local directory. The default is the current directory.

Omitting `--dry-run` starts slicing. Each invocation creates a new `gfem-<uuid>` directory and prints the path to `part.gcode` on success. Success requires text G-code containing at least one move. The slicer is stopped after 600 seconds. Use `--timeout` with a whole number of seconds up to 86400 to change that limit. Failed jobs can leave partial files. Discard those files. The bridge does not send jobs to a printer.

Only use your own trusted exports and profiles. Profiles can execute post-processing scripts and project files can embed settings. The bridge rejects explicit nonempty post_process entries in the INI. It accepts only geometry-only 3MF packages, which may hold model parts, package relationships and PNG or JPEG thumbnails, and rejects packages with embedded config or other parts. It does not sandbox the slicer. Inspect custom G-code, confirm dimensions in millimeters, orientation and bed fit, and preview the complete toolpath before printing. A successful exit and a readable G-code file do not establish that the part is safe to print.
