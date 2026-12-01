# Guillotina

Guillotina cuts lab scans of half-frame film into single photographs, on the user's own device.

## Language

### Film

**Scan**:
One image file a lab produced by digitising a piece of film; it holds one or more Frames.
_Avoid_: photo, picture, input image

**Frame**:
One half-frame exposure (18 × 24 mm on film): a single photograph.
_Avoid_: photo, half, crop, picture

**Pair**:
A Scan holding exactly two Frames side by side, the area of one full 35 mm frame.
_Avoid_: double, diptych

**Strip**:
A Scan holding more than two Frames in a row.
_Avoid_: roll, film strip, contact

**Gap**:
The band of unexposed film between two neighbouring Frames.
_Avoid_: separator, divider, spacer, frame line

**Border**:
The unexposed film around the outside of the Frames in a Scan, including any sprocket holes or edge markings.
_Avoid_: margin, edge, rebate, frame

### Cutting

**Reading order**:
The order of the Frames in a Scan: left to right when the Scan is landscape, top to bottom when it is portrait.
_Avoid_: sequence, index order

**Side**:
The letter a Frame takes from its place in Reading order: A, B, C and onwards, like the sides of a record.
_Avoid_: index, number, suffix

**Ratio cut**:
Cutting a Scan into equal Frames of half-frame proportions when no Gaps can be found in it.
_Avoid_: fallback, geometric cut, even split

### Batches

**Batch**:
Everything the user hands over in one go: Scans, zips of Scans, or both.
_Avoid_: upload, job, request

**Bundle**:
The zip Guillotina gives back for a Batch, holding every Frame it cut.
_Avoid_: output, result, download

**Skipped file**:
A file in a Batch that yielded no Frames, together with the reason.
_Avoid_: error, failure, rejected file
