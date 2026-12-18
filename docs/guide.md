# Arpeegee - GLB Editor · User guide

[Back to overview](../README.md)

Drop one or more GLBs onto the viewport or use Import. Additional drops append to the scene and preserve authored coordinates. Models can overlap. Select the file folder and use G to move the entire model. External textures and buffers must accompany the model with unique filenames. File references are matched by basename. Edits are in memory and leave source files untouched.

## Outliner and timeline

Press Delete or Backspace to remove the selected objects and their children from the scene. Deleting a file folder removes that import. The source files stay on disk. Ctrl/Cmd+Z restores the selection and its original order. Bones still used by a remaining mesh are protected.

Expand folders and groups with the chevron. Drag a file row onto another to move it to that position. Use the eye to toggle visibility. A hidden parent hides its descendants. Click a camera icon to enter or exit that view. Select a mesh in the viewport or any row in the tree. Orange marks selection. Mesh silhouettes have an outline. Bones, lights and cameras have no rendered surface.

Each animated import starts its first clip with the timeline folded. Hover above the playhead and click or drag the grip upward for playback controls. Selecting an animated object or choosing a file in the timeline changes which file the transport controls. Other files retain independent playback. Drag the playhead to scrub, use Space to pause or play and the square to stop at zero. Ping-pong enables looping. Turn Loop off for a single forward pass.

## Navigation

- Middle drag orbits, Shift + middle drag pans, wheel or Ctrl + middle drag zooms. Enable Trackpad in Shortcuts for two-finger orbit, Shift pan and pinch zoom.
- Home frames all. Numpad decimal frames selection. Numpad 1, 3 and 7 choose front, right and top. Ctrl gives opposite views. Numpad 5 toggles projection, 0 toggles camera, 2/4/6/8 orbit, 9 reverses, + and - zoom.
- G moves, R rotates, S scales. Move the pointer, optionally constrain with X, Y or Z, hold Shift for precision, then click or press Enter. Escape or right click cancels. The toolbar chooses the gizmo for direct manipulation.
- Coordinate axes follow Three.js and glTF with Y up. Browser and OS shortcuts can intercept some keys.

## Inspector and export

Select an object, camera or file to inspect it on the right. Transform values are local to the parent. Animated nodes use editable offsets so the original tracks keep playing. The Materials tab lists materials in the selection, including descendants. Edits apply to all users of that material. Choose Make unique to selection before editing to isolate those users. Base color multiplies the linked texture.

Export downloads a new binary GLB containing all imported roots, in outliner order, with their materials, cameras and animation clips. Editor helpers and the viewport camera are excluded. The exported scene contains the clips, not the current playhead or loop settings. Hidden objects are included and their visibility is stored in viewer-specific extras, so other apps may show them. Individual skinned mesh offsets also use viewer metadata. For portable rig placement transform the whole file folder. Export rebuilds the scene through Three.js and may re-encode textures or omit unsupported glTF extensions. Keep the originals.

## Find and assign materials

Outliner search temporarily expands paths to matching objects. Clear the query to return to the folded tree. Animation search appears for files with more than ten clips. Type a portion of the name and press Enter to play the first match, or use the filtered menu.

Shift-click in the viewport or outliner to select multiple objects for material assignment. The gizmo controls the last object. In Materials, search all materials in the scene by name, or click Add material and give it a name. Apply material replaces only the active slot on each selected object. Unassigned materials stay available for the session. Export includes only assigned materials.

Expand the Shader Editor below the viewport to edit the active material, even in a static scene. The draggable PBR Material node mirrors the inspector. Base color and emission use RGB. Metallic, roughness, opacity and supported physical factors use grayscale values between black (0) and white (1). Picking a saturated color for a scalar uses weighted brightness. Existing texture links are preserved when editing factors. Adding a material starts with no texture links.

## Colour inputs

Click a swatch to use the native picker or edit the adjacent hex field. Six-digit colours preview live. Press Enter to commit a three- or six-digit value, with or without the leading #. Escape restores the original colour. Scalar PBR inputs convert the colour to grayscale.

## Material outliner and nodes

The pin beside the shader material picker keeps the current material active as you select other objects. Unpin to follow the active object again. Choosing a material or slot explicitly changes which material is pinned.

Slot 2 / 3 means the second of three assignments. Hover to see how many distinct materials they use. The menu lists the selected object's slots, including sibling primitives from the same glTF mesh. For a folder it lists descendant mesh assignments. Picking a slot opens its shader for editing without reassigning it. Choose the destination slot first, then pick or create a material and click Apply material. Other slots keep their assignments, even if they shared the previous material.

Use Material beside Shader Editor to search the material library with the inspector closed. Click a result or use the arrow keys and Enter. Escape dismisses the picker. The active material name stays at the upper left of the node canvas while you pan and zoom. Picking a material changes the graph you edit. Apply material separately to assign it to selected meshes.

Expand material rows to see their mesh users. Remove material drops the selected material from the session and assigns neutral grey to any affected meshes. Undo removal restores the last removed material on meshes that still use its replacement.

The Shader Editor starts folded. Click its labelled header below the viewport or drag it upward to open. Drag down to resize or fold, double-click to reset the height, or right-click the bar for the optional toolbar. Shift + A opens the searchable node menu.

Drag across a number in Properties, Materials or a node to adjust it live in the viewport. Hold Shift to move more slowly and press Escape to cancel a drag. Click the number to type an exact value and press Enter to finish. Each drag counts as one undo step. The fill behind each number shows the value within its range, with a compressed scale for large ranges.

Existing maps appear as Texture nodes. Add a Texture and pick a loaded image or open a local PNG, JPEG or WebP. Colour provides a constant RGB source. Noise generates a seamless grayscale texture with frequency and seed controls. Use the blue output of a UV node to drive the Vector input of Texture or Noise. The default uses the mesh UVs. Triplanar blends three local planar samples using the surface normal. Scale controls repetition.

Drag from an output on the right to an input on the left, or click the two sockets in order. Click a connected input alone to disconnect it. Drag node headers to arrange the graph. Use × to delete a source node. The material factors multiply the connected maps. The full texture output uses standard glTF channel conventions. Use the individual R, G and B outputs to override them. Normal inputs expect tangent-space data.

Assigned material maps export as textures. Connected projection and generator settings and separate alpha maps use viewer metadata. Other applications can fall back to ordinary UV sampling and may skip standalone alpha. Disconnected nodes and unassigned materials are session-only.

## Noise masks and blending

New Mix nodes default to black for A and white for B. The blending dropdown offers Mix, Darken, Multiply, Burn, Lighten, Screen, Dodge, Add, Overlay, Soft Light, Linear Light, Difference, Exclusion, Subtract and Divide. Factor 0 keeps A and Factor 1 gives the full result. A mask drives the factor per pixel. Blend calculations use linear RGB. Other than standard Mix, the modes keep A’s alpha. Connected inputs and stored swatches take precedence.

All noise modes share Frequency and Seed. Value, Perlin and Ridged offer Octaves (layers), Roughness (strength of successive layers) and Lacunarity (frequency multiplier). Frequencies round to whole cell counts for seamless tiling. Layers beyond the 256-pixel noise grid are skipped.

- Value adjusts Smoothness between linear interpolation and a smooth curve.
- Perlin uses Contrast to increase or decrease variation around mid-gray.
- Ridged controls Ridge width and Sharpness independently.
- Voronoi uses Randomness to scatter cell centres. Choose Euclidean, Manhattan or Chebyshev distance. F1 measures the closest centre, F2 the second closest and F2 − F1 gives dark borders where the two distances coincide.

Switching modes retains the settings for each mode.

Click Noise blend to insert Noise → Colour Ramp → Mix → Base color. The previous base-color connection becomes A. If A or B has no connection, its swatch supplies the colour. Connect a Texture or Colour output to replace either swatch. Click a connected socket to return to its swatch.

Hold Shift before or during a Shader Editor slider or ramp handle drag for one-tenth speed. Release Shift to resume normal speed from the current value. Integer settings such as Seed still move in whole steps.

The ramp takes a grayscale Factor and maps it between Low and High. New ramps start with stops at 0 and 1. Start and End position the stops. Move them closer for stronger contrast. Linear and Smooth give gradual transitions. Step switches at the midpoint. With a black-to-white ramp, black selects A and white selects B. To skip the ramp, plug Noise directly into Mix Factor. A disconnected Factor uses the slider.

The renderer evaluates connected nodes live. Export includes the editable connected graph in GLB extras and by default bakes a 1024 × 1024 UV texture per blended channel for standard readers. Triplanar bakes project rest-pose local positions and normals onto UV0. Overlapping UV islands, a missing UV set or normals, and deformation can cause differences in other viewers.

## Export options

The lower left settings apply to the next export. The full-width Export button sits below the last compression option. Bake modified maps generates a base colour map for new solid materials and UV0 maps for modified procedural or transformed channels. Choose 512, 1K, 2K or 4K for new bakes. Existing bakes keep their original resolution until their graph inputs change. The viewer reuses baked maps on repeated exports and when reopening an edited GLB. The GLB writer may still combine metallic and roughness into a shared image or encode textures for storage. With baking off, the viewer can restore the editable graph but other apps may only show its material factors. Existing image maps and standalone source textures can still be embedded.

KTX2 uses Basis Universal in a local worker. Colour maps use ETC1S and data maps use UASTC. Dimensions are rounded up to multiples of four. The encoder has a 12 megapixel limit per input image, so KTX2 caps the bake menu at 2K. Disable it for larger images. Draco compresses triangle geometry with quantized positions, normals and UVs. Both options are opt-in and require support in the destination reader. Animation tracks remain uncompressed. File size depends on the source.

## Node navigation

Hover the node editor. Middle drag pans. The wheel zooms at the pointer. Ctrl + middle drag zooms continuously. Shift + wheel pans horizontally. Trackpad mode supports two-finger pan and pinch. Home or Frame nodes fits the graph. Click a node header and press numpad decimal to frame that node. Numpad + and - change zoom. The viewport controls remain independent.

## Node shortcuts and packed textures

Hover the graph and press A to select all, G to move, Shift+D to duplicate, or X to delete. Confirm movement with a left click or Enter. Escape or right click cancels. Copies keep incoming links and links between copied nodes. Existing destinations stay wired to the originals. The PBR output is unique and protected.

Drag a Colour Ramp or Mix onto a wire. A white highlight shows where it will connect. Alt-drag a header to detach a node and reconnect compatible wires across the gap. A detached group retains its internal links. Mix restores the original insertion input, otherwise it prefers A, B and then Factor. A source with no compatible input leaves the destination disconnected. Mix uses its first open input in the order A, B, Factor. Drag either stop directly on the ramp. Noise offers Value, Perlin, Voronoi and Ridged.

Drop PNG, JPEG or WebP images onto the viewer with a PBR material selected, or use Open image in a Texture node. Include a separate filename token such as stone_MRO.png. Names are case insensitive. Existing links take priority.

| Filename token | Red | Green | Blue |
| --- | --- | --- | --- |
| MRO | Metallic | Roughness | Opacity |
| ORM or ARM | Occlusion | Roughness | Metallic |
| RMA | Roughness | Metallic | Occlusion |
| MRA | Metallic | Roughness | Occlusion |
| RMO | Roughness | Metallic | Opacity |
| OMR | Occlusion | Metallic | Roughness |
| MetallicRoughness | Unused | Roughness | Metallic |

## Preview, transform and disconnect

Ctrl + Shift + click a node to preview its output on meshes using the material. Repeat on a Texture to cycle Colour, R, G and B. Escape, the preview button or Ctrl + Shift + click on PBR Material restores shading. Previewing leaves the graph and exported material unchanged.

Connect UV → Transform → Texture or Noise, or drag Transform onto an existing vector wire. Scale X/Y, rotation in degrees about the origin and Offset X/Y apply in that order. In Triplanar mode the same transform applies to each of the three projection planes before they are blended by the surface normal.

Click a wire to highlight it, then use Delete, Backspace or X to disconnect it. Ctrl + right-drag draws a cut across multiple wires. Release to cut the highlighted wires. Escape cancels a stroke or restores the selection from before a box drag. Losing pointer capture or window focus also cancels a box drag.

## Undo and redo

Ctrl + Z undoes the last committed edit across the node editor, inspector, outliner and viewport. Ctrl + Shift + Z redoes it. On Mac, Command works in place of Ctrl. Finish the current drag or transform first. Search fields keep their own text undo.

The most recent 80 edits are kept in memory, including imports, outliner order and visibility, object transforms, camera and light properties, material operations, node positions, connections and values. A multi-node drag or a stroke cutting several wires takes one step. Editing after undo clears the redo branch. Selection, preview, panel layout, camera navigation and playback are outside the edit history. Export saves the scene without the history. Reloading starts a new session.

## Node menu and shortcuts

Right-click the node canvas or hover it and press Shift + A. Type to filter, use the arrows and Enter or click a result. Escape closes the menu. The new node starts at the original pointer position.

Drag an unused input or any output socket into empty space and release to search compatible nodes. Choose a result to create and wire the node in one undo step. Mix offers A, B and Factor. Dragging from an input lets you pick a source, including individual texture channels. Escape cancels without replacing an existing connection. Ctrl + right-drag still cuts wires. Noise blend is a preset that creates a connected chain and feeds Base color.

Both editors show contextual shortcuts along the bottom. The viewport briefly displays keystrokes and mouse combinations. Turn this off under Shortcuts → Show keystrokes. Text and search inputs are excluded.

## Timeline and statistics

Click the handle above the timeline or drag down to fold. The controls follow the drag while the original track and playhead stay in place and remain interactive over the viewport. Hover the track to reveal the handle and click it or drag upward to expand. Space toggles playback. Folding preserves the selected clip, time and playback state.

The lower-left statistics count visible imported meshes, lines, points, sprites, cameras and lights. Groups, bones and editor helpers are excluded. Materials are counted once per distinct assigned Three.js material. Instances count the copies in instanced meshes. The triangle total includes every such copy. Hiding an object updates the totals.

## Math and RGB channels

Search for Math, Separate RGB or Combine RGB with Shift + A or right-click. Math works on scalar values. Its 20 operations include arithmetic, Power, Minimum, Maximum, Modulo, comparisons, rounding and trigonometry in radians. A full colour input converts to luminance. Use Separate RGB to isolate one component. Clamp limits the final Math value to 0–1. Leave Clamp off to carry negative values or values above 1 between nodes.

For example, connect a texture to Separate RGB. Feed R through Math set to Multiply, then into Combine RGB's R input. Connect G and B directly to their matching inputs. Connect the combined output to Base color. Ctrl + Shift + click Separate RGB to cycle through R, G and B. Use tests/math.cjs with the animated fixture to check this workflow.

## Map Range and rewiring

Connect Noise to Value. From Min and From Max describe the incoming interval. To Min and To Max set the result at each endpoint. Reverse either pair to invert the ramp. Clamp starts enabled and limits the result to the output interval. With Clamp off, values outside the input interval extrapolate. If both input endpoints are equal the result is To Min. Every parameter accepts a wire or a number.

Drag from a connected input to pick up that end of the wire. Drop on empty canvas to disconnect, or on another compatible input to move the connection. A green ring indicates a valid target and red marks an incompatible socket or a graph cycle. Escape cancels. Undo restores a removed wire. Run tests/range.cjs with the animated fixture.
