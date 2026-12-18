# Arpeegee - GLB Editor

[**Open the editor**](https://arpeegeestudio.github.io/arpeegee-glb-editor/) · [Download Scout.glb](https://github.com/arpeegeestudio/arpeegee-glb-editor/raw/refs/heads/main/examples/Scout.glb) · [User guide](docs/guide.md)

Inspect an animated glTF scene, change a material on one part of a model, and export a smaller GLB directly from your browser. Arpeegee uses Three.js with WebGPU and a WebGL 2 fallback. Models and textures are processed locally. No account or file upload is required.

![Scout in the 3D viewport with its shell selected, local transforms on the right and the Hover animation paused halfway through](docs/images/viewport.png)

## Arpeegee vs. glTF viewers and Blender

**Arpeegee works best when you already have a GLB and need to change it before shipping.** For example, you can open a character, swap the material on its jacket, check the result during a walk cycle and export a compressed copy without leaving the browser.

| Task | Typical glTF viewer | Arpeegee | Blender |
| --- | --- | --- | --- |
| Review an asset | Quickly check appearance and playback | Inspect the same scene in Three.js using WebGPU or WebGL 2 and edit what you see | Import into a desktop workspace for detailed inspection |
| Assemble a scene | Usually focused on previewing one asset | Drop in multiple GLBs, reposition objects and export them together | Build scenes, model geometry and edit UVs |
| Change a surface | Often limited to display settings or existing variants | Replace one material slot, preview procedural masks and bake changed maps | Build complex shaders and bake textures for glTF export |
| Work with animation | Play imported clips | Scrub, loop or ping-pong clips while adjusting materials and placement | Rig characters, edit keyframes and create new clips |
| Prepare a web asset | Export and optimization tools vary | Check scene statistics and choose KTX2 texture compression and Draco geometry compression in one export | Configure glTF export and use additional tools as needed for texture compression |

Choose a **viewer** for a quick visual check. Choose **Arpeegee** for browser-based edits with familiar Blender controls such as **G**, **R**, **S** and **Shift+A**. Choose **Blender** for sculpting, retopology, UV unwrapping, rigging, simulation or final rendering.

Viewer capabilities vary. For reference, see [Three.js glTF Viewer](https://github.com/donmccurdy/three-gltf-viewer) and [Blender’s glTF import and export guide](https://docs.blender.org/manual/en/5.2/addons/scene_gltf2.html).

## Ideal use cases

- **Game developers** can combine downloaded props, check their relative scale and export a scene for an engine.
- **Three.js and WebGPU developers** can inspect materials and cameras in a browser before integrating a model into an app.
- **Technical artists** can inspect packed texture channels, remap masks and compare compressed exports against the original.
- **Designers** can create colour and finish variations while keeping shared materials on other parts intact.
- **E-commerce teams** can preview product finishes and prepare lightweight GLBs for a web configurator.
- **Creators working with AI-generated models** can remove unwanted objects, adjust scale and replace materials before sharing an asset.
- **Animators and reviewers** can scrub imported clips, check transitions at loop boundaries and inspect a moving character from different angles.

## Try it with Scout

1. Download the [animated sample](examples/Scout.glb) and drop it into the editor. Click the grip above the timeline to reveal playback controls. Press **Space** to pause.
2. Expand **Scout.glb → Scout → Shell**. Open **Materials** and choose **Make unique to selection** to isolate the shell from other parts using the same paint.
3. Open **Shader Editor**. Hover over the graph, press **Shift+A**, and search for **Noise blend**. Adjust the ramp handles to change the pattern. Hold **Shift** for fine control.
4. Enable **Bake modified maps** and click **Export**. Reopen the downloaded GLB to inspect your changes. Export before refreshing or closing the tab. Edits live in memory.

## Scene and animation

| Area | Controls and capabilities |
| --- | --- |
| Import | Open GLB or glTF files, including several at once. Drop external buffers and textures together with their model. Additional imports keep their original coordinates. |
| Outliner | Search nested groups, expand file folders, reorder imports, toggle visibility and select multiple objects with Shift-click. Delete or Backspace removes the selection and its children. |
| Viewport | Select by clicking a surface, inspect the matching outline and gizmo, and check triangle, object, material and instance counts. Collapse the side panels to make space. |
| Navigation | Middle-drag to orbit, Shift + middle-drag to pan and scroll to zoom. Use Home to frame everything or numpad decimal to frame the selection. Trackpad controls are available under Shortcuts. |
| Transforms | Move, rotate or scale with **G**, **R**, **S**. Constrain with X, Y or Z. Edit local values numerically or use animation offsets to keep imported tracks playing. |
| Cameras | Enter a scene camera from its outliner icon, inspect its projection settings and press Esc to return to the editor view. |
| Animation | Autoplay the first clip. Choose an animated asset and clip, search libraries above ten clips, play, pause, stop, loop or ping-pong. Scrub even with the timeline folded. |
| History | Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo and redo scene edits, material assignments, node moves, wiring and value changes. |

## Materials and renaming

- **Find and rename materials.** Search the material list, expand a row to see its users and edit **Name**. Object and clip names come from the import. The editor currently supports renaming materials only.
- **Manage slots.** Click a surface to follow its material, or choose a numbered slot. Select a replacement and use **Apply material** to update only the active slot on each selected object.
- **Control sharing.** Add or remove a material, make a shared material unique to the selection, or pin the shader while selecting another object.
- **Edit PBR values.** Use colour swatches, hex values and numeric sliders for surface and emission settings. Changes appear in the viewport as you drag.

## Shader Editor

![Noise feeds a Colour Ramp and Mix node driving the shell's base colour. The pin keeps Saffron active.](docs/images/shader.png)

| Area | Tools |
| --- | --- |
| Inputs and mapping | Texture, Colour, UV and Transform. Switch between UV and triplanar projection, then adjust scale, rotation and offset. |
| Procedural masks | Value, Perlin, Ridged and Voronoi noise with seed, frequency and mode-specific controls. Shape a mask with a two-stop Colour Ramp. |
| Blending and math | Mix colours or textures with modes including Multiply, Screen, Overlay and Soft Light. Use Math and Map Range to shape and clamp values. |
| Channel packing | Separate and Combine RGB, individual texture outputs and [filename-based channel mapping](docs/guide.md#node-shortcuts-and-packed-textures). Check imported assignments before exporting. |
| Graph editing | Shift+A or right-click to search. Drop a wire on empty space to add a compatible node. Drop a node onto a wire to insert it, Alt-drag to detach, or Ctrl + right-drag to cut connections. |
| Selection and preview | Box-select, **A** to select all, **G** to move, **Shift+D** to duplicate and **X** to delete. Ctrl+Shift-click previews a node on the model. Repeat to cycle outputs. |

## Export and compression

![Export settings with modified maps at 2K, KTX2 and Draco enabled, alongside the edited Scout material](docs/images/export.png)

| Option | What changes | When to use it |
| --- | --- | --- |
| GLB | Combines imported roots in outliner order, including supported cameras, materials and animation clips. | Save a new file without changing the originals. |
| Bake modified maps | Creates standard textures for changed channels and reuses unchanged bakes. Choose 512, 1K, 2K or 4K. | Share procedural materials with viewers that cannot read the editable graph. Use clean UV0 layouts. |
| KTX2 | Encodes colour maps with ETC1S and data maps with UASTC. The encoder limits individual images to 12 megapixels and the bake menu to 2K. | Reduce texture storage when the target supports KTX2/Basis Universal. |
| Draco | Compresses triangle geometry and quantizes positions, normals and UVs. Animation tracks stay uncompressed. | Reduce geometry size when the target has a Draco decoder. |

**Round-trip limits.** Other viewers may ignore graph metadata, hidden flags and skinned mesh offsets. Hidden objects are included in exports. Unsupported glTF extensions can be lost. Disconnected nodes and unassigned materials are session-only. Keep your original assets and test the export in its destination viewer.

## Run locally

Use Node.js 24 and npm. From the repository root, run

```sh
npm ci
npm run dev
```

For a production build, run `npm run build` and serve `dist/` or run `npm run preview -- --port 4297 --strictPort`. After building, you can also open `index.html` in Chrome. On macOS, `Ouvrir.command` starts the local preview.

## Development and verification

- Regenerate the original demo with `node examples/scout.mjs`.
- With the production preview running on port 4297 and Chrome installed, run `npm install --no-save --package-lock=false playwright-core`, then `node tests/selection.cjs` to check material selection in both rendering modes.
- Run `node tests/screenshots.cjs` to refresh these screenshots and test compressed export and reimport. Other integration tests may require specific animated fixtures that are not distributed here.

Built with [Three.js](https://threejs.org/), [Draco](https://github.com/google/draco) and [Basis Universal](https://github.com/BinomialLLC/basis_universal). See [third-party notices](public/licenses/).
