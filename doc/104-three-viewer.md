# 104 - Three.js viewer

The scene is generated in `js/three-viewer.js`; it does not require external
assets. It demonstrates geometry, lighting, shadows, orbit controls, a point
cloud, resize handling, and rendering only while the slide is visible.

`CameraKeyboardControls` adds continuous translation while this slide is active:
`W/S` move along the horizontal camera direction, `A/D` move sideways, and
`Q/E` move down/up on the world Y axis. Both the camera and OrbitControls target
move together, preserving the current viewing direction. The controller captures
these keys before Reveal handles them and releases all listeners when destroyed.

For a real presentation, place GLTF, PLY, image, or HDR files under
`resource/` and load them from root-relative URLs such as `/models/demo.glb`.
Keep the loading and error states when replacing the example scene.
