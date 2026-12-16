# The room

The room is a Blender scene written in Python. Each light is rendered on its own, so the page can
mix them live; that is why changing the light on the site is instant.

You only need this to change the room itself: furniture, paint, where things stand.

```sh
pip install bpy numpy scikit-image opencv-python pillow openexr
python3 textures.py                      # plaster and teak
python3 helmet.py                        # the helmet's shape
FRAME_DASHBOARD=~/frame-dashboard python3 room.py job.json   # about 40 minutes on two cores
python3 encode.py out ../../public/room  # the pictures the page loads
cd ../.. && npm run pictures             # fresh photos and share cards
```

`FRAME_DASHBOARD` points at the frame-dashboard repo: the wall display's case comes from its print
files. `job.json` lists the renders; finished ones are skipped, so delete a file in `out/` to make
it again. `encode.py` also writes `room.json` next to the pictures: copy its numbers into
`src/content/room.json` if you moved something.
