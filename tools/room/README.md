# The 3D scenes

The room, and the scenes on the two live project pages, are Blender scenes written in Python. Each
light is rendered on its own, so the page can mix them live; that is why changing the light on the
site is instant. `kit.py` holds the materials and shapes they share.

## The room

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

## The live pages

```sh
python3 bike.py bike                                                # the bars and the phone, lit from eight places
python3 tv.py tv remote                                             # the remote
FRAME_DASHBOARD=~/frame-dashboard python3 tv.py tv set backl backc backr frontl frontc frontr sky bulb
python3 art.py art                                                  # the six made-up films on the television
python3 pack.py bike tv art ../../public/live                       # the pictures the pages load
```

About an hour in all on two cores. `pack.py` also writes `src/content/live.json`: where the keys and
screens are in each picture, and how strong each light is.
