# SkateTree

[Open SkateTree](https://generalgroovy.github.io/SkateMindMapp/) to explore flatground skateboard tricks and track progress in regular, fakie, switch and nollie. Select a trick to see its component moves and the combinations that build on it.

## Architecture and design

The browser app lives in [index.html](index.html). Its data model, SVG renderer and progress store share a stable identifier for each trick variation.

1. **Generate the tree.** Each family uses a bit mask to specify the movement components it contains. `makeVariants()` expands the choices for those components, and `trickName()` gives each combination a readable name.
2. **Show relationships.** `renderNode()` draws the variations as SVG slices. `relationship()` checks the stance first, then compares component subsets. Selecting a varial kickflip highlights its component tricks within the same stance.
3. **Remember practice.** Each ID combines stance, family and component choices. `setState()` updates progress by ID. `clean()` checks saved entries against the generated variations before they are used.

The ID stays independent of the label and screen coordinates. Changing the zoom or rearranging the drawing leaves progress attached to the same trick. The browser keeps progress in local storage, so use **Export** and **Import** to move a JSON backup between devices.

## Run locally

Serve the repository directory with `python -m http.server 8000 --bind 127.0.0.1` and open [localhost:8000](http://localhost:8000/). No package installation or server-side database is required.

To check the model, change one trick’s progress, switch stances and return. The original variation should keep its level after a reload, while the other stance retains its own progress.
