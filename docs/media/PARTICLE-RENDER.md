# Particle rendering

In **Particle Fluids**, use **Shaded spheres** to see shape and overlap. Choose **Flat field colors** to compare particle interiors directly with the legend. Both modes use the same values, color stops, camera, sphere radius, depth, and exports. Each snapshot sets the upper end of the scale. The lower end is zero for speed and pressure, and the observed minimum for density. A constant field at the lower bound uses the first color. Boundary particles stay out of the displayed count.

## WebGL 2 path

Each particle supplies one centered position and a normalized scalar in a four-float instance. The vertex shader interpolates the existing palette. A view-facing quad spans one spacing. The fragment shader reconstructs the visible hemisphere and writes its projected depth. Shading uses a screen-space key light, sky fill and a rim reflection. The unlit switch bypasses lighting while retaining depth.

The derivative of squared distance sets a roughly one-pixel edge width. The first instanced draw writes opaque interiors to the depth buffer. The second blends only partial coverage over those interiors with depth testing on and depth writes off. This avoids background-colored seams when a foreground edge is submitted before its neighbor. Overlapping partial edges are an approximation and can still depend on submission order. The extra pass trades GPU work for smoother silhouettes.

The worker transfers independent snapshot buffers. The renderer reuses its Float64 scalar scratch array, Float32 instance array and GPU storage up to the largest particle count seen. The tank grid is cached for the case. Changing a field or advancing a step uploads the active prefix once. Changing shading or moving the camera draws from existing buffers. These changes reduce allocation and copying. Frame rate depends on GPU, viewport size and overdraw.

## Checks

Build with `node scripts/build-web.js` and run `node tests/browser/ui-fluid-gpu.cjs` with Playwright and Edge. An optional first argument selects another built HTML file. The test reads the WebGL framebuffer for the resting dam, compares shaded and unlit coverage, checks the low-end legend color, and counts buffer allocations and uploads. Run `tests/browser/ui-fluids.cjs` for solver controls and exports, `tests/browser/ui-camera.cjs` for orbit, pan, zoom and fit, and `tests/browser/ui-remesh.cjs` for the shared mesh renderer.
