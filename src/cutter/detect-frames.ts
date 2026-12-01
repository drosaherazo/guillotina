import type { Detection, Pixels, Rect } from '../core/types';

/** Width : height of a half frame held as a portrait (18 × 24 mm). */
const FRAME_RATIO = 3 / 4;
/** Long side : short side below which a Scan is a single Frame (between 4:3 and 3:2). */
const LONE_FRAME_LIMIT = (4 / 3 + 3 / 2) / 2;

/** Cells of the analysis grid along the Scan's long side. */
const ANALYSIS_CELLS = 1200;
/** Share of a line's samples that must match for the line to count as unexposed film. */
const UNIFORM_SHARE = 0.9;
/** Colour distance (per channel, 0–255) that still counts as the same film while looking for Gaps. */
const SEARCH_TOLERANCE = 12;
/** Bounds for the colour distance learnt from the grain of each Gap or Border. */
const MIN_TOLERANCE = 6;
const MAX_TOLERANCE = 32;
/** Part of the short side, at each edge, left out when looking for Gaps (sprocket holes live there). */
const EDGE_SKIP = 0.15;
/** How far into the short side a Border may reach from each edge. */
const BORDER_REACH = 0.3;
/** A Frame may be this much shorter or longer than its 3:4 geometry along the long side. */
const FRAME_SLACK = 0.5;
/** Frame sizes tried, relative to the 3:4 geometry of the whole short side (Borders shrink it). */
const FRAME_SCALES = [0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1, 1.05, 1.1];
/** Cost of each step away from the plain 3:4 geometry, so it wins a tie. */
const SCALE_COST = 0.5;
/** Cost per Frame length of throwing away a sliver of a neighbouring Frame at either end. */
const SLIVER_COST = 0.5;
/** Cost of leaving a uniform band inside a Frame right at its edge (none at its centre). */
const IGNORED_RUN_COST = 0.15;
/** Bands narrower than this share of a Frame are too thin to be a Gap or Border. */
const GAP_LIKE = 0.04;
/** Colour distance within which two bands are the same film. */
const FILM_MATCH = 2 * SEARCH_TOLERANCE;
/** How far a Frame's Border may differ from the other Frames' (a skewed scan), as a share of the short side. */
const SKEW_ALLOWANCE = 0.01;
/** A band wider than this share of a Frame is more than a Gap: dark picture shares it. */
const WIDE_BAND = 0.2;
/** Share of a Frame left as Gap when a Frame reaches into a wide band (lab scans show 8–10%). */
const GAP_KEPT = 0.07;
/** Cost of reaching into a wide band, so a Frame that fits without it is preferred. */
const BORROW_COST = 0.1;
/** Inward safety margin after every trimmed edge, as a share of the short side. */
const SAFETY_MARGIN = 0.004;

type Colour = readonly [number, number, number];

/** A band of unexposed film across the Scan: a Gap or an end Border, in grid cells. */
interface Run {
  start: number;
  /** Exclusive. */
  end: number;
  /** Median colour across the band's middle line. */
  colour: Colour;
}

/** The stretch of the long side holding one Frame, in grid cells, with what bounds it. */
interface Segment {
  start: number;
  end: number;
  before?: Run;
  after?: Run;
  /** The Frame reaches into the band before or after it, which hides part of its picture. */
  reachesBefore?: boolean;
  reachesAfter?: boolean;
}

/**
 * The Scan seen along its long side: `u` runs along the long side, `v` across it,
 * so landscape and portrait Scans share one code path.
 */
interface View {
  scan: Pixels;
  landscape: boolean;
  long: number;
  short: number;
}

/** The Scan box-averaged into cells of `step` × `step` pixels, in (u, v) order. */
interface Grid {
  step: number;
  long: number;
  short: number;
  rgb: Uint8Array;
}

/**
 * Finds the Frames in a Scan: Gaps along its long side, Borders around it, then a
 * small inward margin so no line of unexposed film survives. Falls back to a Ratio cut
 * when the Gaps can't be told apart from the pictures.
 */
export function detectFrames(scan: Pixels): Detection {
  const landscape = scan.width >= scan.height;
  const view: View = {
    scan,
    landscape,
    long: landscape ? scan.width : scan.height,
    short: landscape ? scan.height : scan.width,
  };
  if (view.short < 16) return { frames: ratioCut(scan), method: 'ratio' };

  const grid = buildGrid(view);
  const runs = findUniformRuns(grid);
  const margin = Math.max(2, Math.round(view.short * SAFETY_MARGIN));

  const segments = chooseGaps(grid, runs);
  if (segments) {
    const frames = cutFrames(view, grid, segments, margin);
    // Borders along the long edges can make a Pair look as square as a lone Frame,
    // so a lone-looking Scan needs its Frames, once trimmed, to say otherwise.
    if (view.long / view.short >= LONE_FRAME_LIMIT || spanRatio(view, frames) >= LONE_FRAME_LIMIT) {
      return { frames, method: 'gaps' };
    }
  }

  // No Gaps: the picture area is a lone Frame, or gets a Ratio cut.
  const whole = endSegment(grid, runs);
  const area = cutFrames(view, grid, [whole], 0)[0] as Rect;
  const inner = toView(view, area);
  if (inner.long / inner.short < LONE_FRAME_LIMIT) {
    return { frames: cutFrames(view, grid, [whole], margin), method: 'gaps' };
  }
  const pieces = ratioCut(area);
  return { frames: pieces.map((r) => ({ ...r, x: r.x + area.x, y: r.y + area.y })), method: 'ratio' };
}

/** A rectangle's extent along and across the Scan's long side. */
function toView(view: View, rect: Rect): { long: number; short: number } {
  return view.landscape ? { long: rect.width, short: rect.height } : { long: rect.height, short: rect.width };
}

/** Long : short ratio of the area the Frames span together. */
function spanRatio(view: View, frames: Rect[]): number {
  const first = frames[0];
  const last = frames.at(-1);
  if (!first || !last) return 0;
  const start = view.landscape ? first.x : first.y;
  const end = view.landscape ? last.x + last.width : last.y + last.height;
  const shorts = frames.map((f) => toView(view, f).short).sort((a, b) => a - b);
  const short = shorts[Math.floor(shorts.length / 2)] as number;
  return (end - start) / short;
}

/**
 * Cuts a Scan into equal Frames along its long side, in reading order:
 * left to right when landscape, top to bottom when portrait.
 */
export function ratioCut({ width, height }: Pick<Pixels, 'width' | 'height'>): Rect[] {
  const landscape = width >= height;
  const long = landscape ? width : height;
  const short = landscape ? height : width;
  // A lone Frame is 4:3 (1.33) on its own; a Pair is already 3:2 (1.5).
  const loneFrame = long / short < LONE_FRAME_LIMIT;
  const count = loneFrame ? 1 : Math.max(1, Math.round(long / (short * FRAME_RATIO)));

  return Array.from({ length: count }, (_, i) => {
    const start = Math.round((i * long) / count);
    const end = Math.round(((i + 1) * long) / count);
    return landscape
      ? { x: start, y: 0, width: end - start, height }
      : { x: 0, y: start, width, height: end - start };
  });
}

// ---------------------------------------------------------------------------
// Finding Gaps

/** Bands of lines across the short side whose samples all look like one colour. */
function findUniformRuns(grid: Grid): Run[] {
  const from = Math.floor(grid.short * EDGE_SKIP);
  const to = Math.max(from + 1, Math.ceil(grid.short * (1 - EDGE_SKIP)));
  const samples = new Uint8Array(grid.short * 3);
  const runs: Run[] = [];
  let open: Run | undefined;
  for (let u = 0; u < grid.long; u++) {
    const n = gridLine(grid, 'across', u, from, to, samples);
    const uniform = matchShare(samples, n, medianColour(samples, n), SEARCH_TOLERANCE) >= UNIFORM_SHARE;
    if (uniform && open) open.end = u + 1;
    else if (uniform) runs.push((open = { start: u, end: u + 1, colour: [0, 0, 0] }));
    else open = undefined;
  }
  // A scratch or a speck of dust can split one Gap in two; stitch those back together.
  const merged: Run[] = [];
  for (const run of runs) {
    const last = merged.at(-1);
    if (last && run.start - last.end <= 2) last.end = run.end;
    else merged.push({ ...run });
  }
  for (const run of merged) {
    const n = gridLine(grid, 'across', Math.floor((run.start + run.end) / 2), from, to, samples);
    run.colour = medianColour(samples, n);
  }
  return merged;
}

/**
 * Picks the Gaps that cut the long side into Frames closest to the 3:4 geometry,
 * dropping uniform bands inside pictures and slivers of neighbouring Frames at the
 * ends. Returns null when no choice of Gaps gives believable Frames.
 */
function chooseGaps(grid: Grid, runs: Run[]): Segment[] | null {
  const first = segmentAtBestScale(grid, runs);
  if (!first) return null;
  // Every Gap and Border in a Scan is the same film, so bands of another colour
  // (a burnt-out sky beside a black Gap) are pictures: choose again without them.
  const film = filmColour(first, grid.long);
  const filmRuns = film ? runs.filter((run) => colourDistance(run.colour, film) <= FILM_MATCH) : runs;
  const chosen = filmRuns.length === runs.length ? first : segmentAtBestScale(grid, filmRuns);
  // A single Frame in a Scan shaped like a Pair or a Strip means the Gaps were missed.
  if (!chosen || (chosen.length === 1 && !chosen[0]?.before && !chosen[0]?.after)) return null;
  return withDarkFrames(chosen, grid.long);
}

/**
 * Adds a Frame wherever the film between (or beyond) the chosen Frames is long
 * enough to hold one. Such a band is an underexposed picture that matches the film
 * (a night shot with a few faint lights) or a blank Frame; either way it keeps its
 * place, so the Sides after it don't shift.
 */
function withDarkFrames(segments: Segment[], long: number): Segment[] {
  const lengths = segments.map((s) => s.end - s.start).sort((a, b) => a - b);
  const frame = lengths[Math.floor(lengths.length / 2)] as number;
  const gap = Math.round(GAP_KEPT * frame);
  const result: Segment[] = [];

  const fill = (start: number, end: number, place: 'start' | 'between' | 'end') => {
    // A Frame flush with the Scan's end needs a Gap on one side only.
    const gaps = place === 'between' ? 1 : 0;
    const count = Math.max(0, Math.round((end - start - gap * (gaps + 1)) / (frame + gap)));
    if (count === 0) return;
    const length = Math.min(frame, Math.floor((end - start - gap * (count + gaps)) / count));
    const total = count * length + (count - 1) * gap;
    const first = place === 'start' ? start : place === 'end' ? end - total : Math.round((start + end - total) / 2);
    for (let k = 0; k < count; k++) {
      const s = first + k * (length + gap);
      result.push({ start: s, end: s + length, reachesBefore: true, reachesAfter: true });
    }
  };

  fill(0, (segments[0] as Segment).start, 'start');
  segments.forEach((segment, i) => {
    if (i > 0) fill((segments[i - 1] as Segment).end, segment.start, 'between');
    result.push(segment);
  });
  fill((segments.at(-1) as Segment).end, long, 'end');
  return result;
}

function segmentAtBestScale(grid: Grid, runs: Run[]): Segment[] | null {
  let best: { cost: number; segments: Segment[] } | null = null;
  for (const scale of FRAME_SCALES) {
    const found = bestSegmentation(runs, grid.long, FRAME_RATIO * grid.short * scale);
    if (!found) continue;
    const cost = found.cost + SCALE_COST * Math.abs(1 - scale);
    if (!best || cost < best.cost) best = { cost, segments: found.segments };
  }
  return best?.segments ?? null;
}

/**
 * The colour of the unexposed film, from the bands that bound the chosen Frames:
 * the narrowest Gap between two Frames (least likely to hold picture), or failing
 * that the darkest end band, as unexposed film scans dark far more often than light.
 */
function filmColour(segments: Segment[], long: number): Colour | undefined {
  const bands = [...new Set(segments.flatMap((s) => [s.before, s.after]).filter((r) => r !== undefined))];
  const gaps = bands.filter((r) => r.start > 0 && r.end < long).sort((a, b) => a.end - a.start - (b.end - b.start));
  if (gaps[0]) return gaps[0].colour;
  const brightness = (c: Colour) => c[0] + c[1] + c[2];
  return bands.sort((a, b) => brightness(a.colour) - brightness(b.colour))[0]?.colour;
}

function colourDistance(a: Colour, b: Colour): number {
  return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
}

/**
 * Dynamic programme over the runs: each chosen pair of neighbouring boundaries
 * bounds either a Frame (costed by how far its length is from `frame`) or, at the
 * ends only, a sliver to throw away.
 */
function bestSegmentation(
  runs: Run[],
  long: number,
  frame: number,
): { cost: number; segments: Segment[] } | null {
  // Boundaries: the start of the Scan, every run, the end of the Scan.
  const bounds: Run[] = [{ start: 0, end: 0, colour: [0, 0, 0] }, ...runs, { start: long, end: long, colour: [0, 0, 0] }];
  const last = bounds.length - 1;
  // State per boundary and per "has at least one Frame so far".
  const cost = [new Array<number>(bounds.length).fill(Infinity), new Array<number>(bounds.length).fill(Infinity)];
  const from = [new Array<number>(bounds.length).fill(-1), new Array<number>(bounds.length).fill(-1)];
  const wasFrame = [new Array<boolean>(bounds.length).fill(false), new Array<boolean>(bounds.length).fill(false)];
  (cost[0] as number[])[0] = 0;

  const borrowed = [new Array<[number, number]>(bounds.length), new Array<[number, number]>(bounds.length)];
  // A band far wider than a Gap is a Gap merged with a dark part of a picture beside
  // it; the Frame next to it may reach into the band to make up its length.
  const reach = (k: number) => {
    const run = bounds[k] as Run;
    const interior = k > 0 && k < last && run.start > 0 && run.end < long;
    const width = run.end - run.start;
    return interior && width > WIDE_BAND * frame ? width - GAP_KEPT * frame : 0;
  };

  for (let j = 1; j <= last; j++) {
    for (let i = 0; i < j; i++) {
      const picture = (bounds[j] as Run).start - (bounds[i] as Run).end;
      if (picture < 0) continue;
      const reachBefore = reach(i);
      const reachAfter = reach(j);
      const borrow = picture < frame ? Math.min(frame - picture, reachBefore + reachAfter) : 0;
      const borrowBefore = borrow > 0 ? Math.round((borrow * reachBefore) / (reachBefore + reachAfter)) : 0;
      const length = picture + borrow;
      const isFrame = length >= frame * (1 - FRAME_SLACK) && length <= frame * (1 + FRAME_SLACK);
      const isSliver = !isFrame && picture < frame && (i === 0 || j === last) && !(i === 0 && j === last);
      if (!isFrame && !isSliver) continue;
      const step = isFrame
        ? Math.abs(length - frame) / frame + ignoredRunsCost(bounds, i, j, frame) + (borrow > 0 ? BORROW_COST : 0)
        : (SLIVER_COST * picture) / frame;
      for (const had of [0, 1] as const) {
        const before = (cost[had] as number[])[i] as number;
        if (before === Infinity) continue;
        const has = isFrame ? 1 : had;
        if (before + step < ((cost[has] as number[])[j] as number)) {
          (cost[has] as number[])[j] = before + step;
          (from[has] as number[])[j] = i * 2 + had;
          (wasFrame[has] as boolean[])[j] = isFrame;
          (borrowed[has] as [number, number][])[j] = isFrame ? [borrowBefore, Math.round(borrow) - borrowBefore] : [0, 0];
        }
      }
    }
  }

  const total = (cost[1] as number[])[last] as number;
  if (total === Infinity) return null;
  const segments: Segment[] = [];
  let j = last;
  let has = 1;
  while (j > 0) {
    const back = (from[has] as number[])[j] as number;
    const i = Math.floor(back / 2);
    if ((wasFrame[has] as boolean[])[j]) {
      const [intoBefore, intoAfter] = (borrowed[has] as [number, number][])[j] ?? [0, 0];
      const segment: Segment = { start: (bounds[i] as Run).end - intoBefore, end: (bounds[j] as Run).start + intoAfter };
      if (i > 0) segment.before = bounds[i] as Run;
      if (j < last) segment.after = bounds[j] as Run;
      if (intoBefore > 0) segment.reachesBefore = true;
      if (intoAfter > 0) segment.reachesAfter = true;
      segments.unshift(segment);
    }
    j = i;
    has = back % 2;
  }
  return { cost: total, segments };
}

/**
 * What it costs to leave the runs between boundaries `i` and `j` inside one Frame:
 * a uniform band in the middle of a picture is common (a pole, a dark doorway), one
 * hugging the Frame's edge is far more likely a Gap or Border that should be cut away,
 * unless it is too narrow to be one (a railing, a lamp post).
 */
function ignoredRunsCost(bounds: Run[], i: number, j: number, frame: number): number {
  const start = (bounds[i] as Run).end;
  const length = (bounds[j] as Run).start - start;
  let cost = 0;
  for (let k = i + 1; k < j; k++) {
    const run = bounds[k] as Run;
    const fromEdge = Math.min(run.start - start, start + length - run.end);
    const gapLike = Math.min(1, (run.end - run.start) / (GAP_LIKE * frame));
    cost += IGNORED_RUN_COST * gapLike * Math.max(0, 1 - (2 * fromEdge) / length);
  }
  return cost;
}

/** The whole long side, without any Border touching its ends. */
function endSegment(grid: Grid, runs: Run[]): Segment {
  const segment: Segment = { start: 0, end: grid.long };
  const first = runs[0];
  const last = runs.at(-1);
  if (first && first.start === 0 && first.end < grid.long / 2) {
    segment.start = first.end;
    segment.before = first;
  }
  if (last && last.end === grid.long && last.start > grid.long / 2) {
    segment.end = last.start;
    segment.after = last;
  }
  return segment;
}

// ---------------------------------------------------------------------------
// Trimming each Frame at full resolution

/**
 * Turns Segments into the Frames' rectangles: finds each edge at full resolution,
 * trims the Borders along the long edges, then steps `margin` pixels inward from
 * every edge that was cut away from film.
 *
 * A Border runs the whole length of the film, so it sits at about the same depth
 * in every Frame. A Frame that finds a much deeper one has a dark picture touching
 * its edge (a beam, a shadow), and takes the other Frames' Border instead.
 */
function cutFrames(view: View, grid: Grid, segments: Segment[], margin: number): Rect[] {
  const along = segments.map((s) => alongEdges(view, grid, s, margin));
  const across = segments.map((s, i) => acrossEdges(view, grid, s, along[i] as [number, number], margin));
  const allowance = Math.round(view.short * SKEW_ALLOWANCE);
  // Frames with no band of film beside them (dark Frames added in a band) have
  // nothing to compare with, so they take the others' Borders.
  const informed = segments.map((s) => s.before !== undefined || s.after !== undefined);
  const sources = across.filter((_, i) => informed[i]);
  const reference = sources.length > 0 ? sources : across;
  const shallowestTop = Math.min(...reference.map(([top]) => top));
  const shallowestBottom = Math.max(...reference.map(([, bottom]) => bottom));

  return segments.map((segment, i) => {
    let [u0, u1] = along[i] as [number, number];
    let [v0, v1] = informed[i] || sources.length === 0 ? (across[i] as [number, number]) : [shallowestTop, shallowestBottom];
    if (v0 > shallowestTop + allowance) v0 = shallowestTop;
    if (v1 < shallowestBottom - allowance) v1 = shallowestBottom;
    if (u1 - u0 < 4 || v1 - v0 < 4) {
      // Nothing believable left; keep the untrimmed stretch rather than a sliver.
      u0 = segment.start * grid.step;
      u1 = Math.min(view.long, segment.end * grid.step);
      v0 = 0;
      v1 = view.short;
    }
    return view.landscape
      ? { x: u0, y: v0, width: u1 - u0, height: v1 - v0 }
      : { x: v0, y: u0, width: v1 - v0, height: u1 - u0 };
  });
}

/** The Frame's start and end along the long side, at full resolution. */
function alongEdges(view: View, grid: Grid, segment: Segment, margin: number): [number, number] {
  const crossFrom = Math.floor(view.short * EDGE_SKIP);
  const crossTo = Math.ceil(view.short * (1 - EDGE_SKIP));
  const stride = grid.step;

  let u0 = segment.start * stride;
  let u1 = Math.min(view.long, segment.end * stride);
  // Where a Frame reaches into a wide band there is no edge to find: its start or end
  // comes from the Frame's length alone.
  if (segment.before && !segment.reachesBefore) {
    const centre = runCentre(segment.before, stride, view.long);
    u0 = findEdge(view, 'across', centre, Math.min(view.long - 1, (segment.start + 3) * stride), 1, crossFrom, crossTo, stride) + margin;
  }
  if (segment.after && !segment.reachesAfter) {
    const centre = runCentre(segment.after, stride, view.long);
    u1 = findEdge(view, 'across', centre, Math.max(0, (segment.end - 3) * stride), -1, crossFrom, crossTo, stride) + 1 - margin;
  }
  return [u0, u1];
}

/** The Frame's start and end across the short side, without the Borders along the long edges. */
function acrossEdges(view: View, grid: Grid, segment: Segment, [u0, u1]: [number, number], margin: number): [number, number] {
  const along0 = u0 + Math.floor((u1 - u0) * 0.05);
  const along1 = u1 - Math.floor((u1 - u0) * 0.05);
  const top = findBorder(view, grid, segment, along0, along1, 1);
  const bottom = findBorder(view, grid, segment, along0, along1, -1);
  return [top === null ? 0 : top + margin, bottom === null ? view.short : bottom + 1 - margin];
}

function runCentre(run: Run, stride: number, long: number): number {
  return Math.min(long - 1, Math.floor(((run.start + run.end) / 2) * stride));
}

/**
 * Walks from a line inside unexposed film (`from`) towards the picture until two
 * lines in a row stop matching that film, and returns the first picture line.
 * The film's colour and grain are read from the starting line itself.
 */
function findEdge(
  view: View,
  axis: 'across' | 'along',
  from: number,
  limit: number,
  direction: 1 | -1,
  crossFrom: number,
  crossTo: number,
  stride: number,
): number {
  const samples = new Uint8Array((Math.max(view.long, view.short) / stride + 2) * 3);
  let n = fullLine(view, axis, from, crossFrom, crossTo, stride, samples);
  const film = medianColour(samples, n);
  const tolerance = toleranceFor(samples, n, film);
  let misses = 0;
  for (let p = from + direction; direction > 0 ? p <= limit : p >= limit; p += direction) {
    n = fullLine(view, axis, p, crossFrom, crossTo, stride, samples);
    if (matchShare(samples, n, film, tolerance) >= UNIFORM_SHARE) misses = 0;
    else if (++misses === 2) return p - direction;
  }
  return limit;
}

/**
 * Finds the Border along one long edge of a Frame (`side` 1 for the start of the
 * short side, −1 for its end) and returns the first picture line, or null when
 * the picture runs to the edge. The film colour comes from the Frame's Gaps, or
 * failing those from a Border at the Scan's end.
 */
function findBorder(
  view: View,
  grid: Grid,
  segment: Segment,
  along0: number,
  along1: number,
  side: 1 | -1,
): number | null {
  const samples = new Uint8Array((grid.long + grid.short) * 3);
  const gStart = Math.floor(along0 / grid.step);
  const gEnd = Math.max(gStart + 1, Math.ceil(along1 / grid.step));
  const reach = Math.floor(grid.short * BORDER_REACH);

  // A Gap between Frames is surely film; a band at the Scan's end may be a dark picture.
  // With neither there is no film to compare with: a uniform band along the edge is as
  // likely a night sky as a Border, so the picture is left whole.
  const interior = (run?: Run) => run && run.start > 0 && run.end < grid.long;
  const reference = interior(segment.before)
    ? segment.before
    : interior(segment.after)
      ? segment.after
      : (segment.before ?? segment.after);
  if (!reference) return null;
  const centre = Math.floor((reference.start + reference.end) / 2);
  const n = gridLine(grid, 'across', centre, Math.floor(grid.short * EDGE_SKIP), Math.ceil(grid.short * (1 - EDGE_SKIP)), samples);
  const film = medianColour(samples, n);
  const tolerance = toleranceFor(samples, n, film);

  // From inside the picture outwards: the first line of film is where the Border starts.
  let border = -1;
  for (let k = reach; k >= 0; k--) {
    const v = side > 0 ? k : grid.short - 1 - k;
    const n = gridLine(grid, 'along', v, gStart, gEnd, samples);
    if (matchShare(samples, n, film, tolerance) >= UNIFORM_SHARE) {
      border = v;
      break;
    }
  }
  if (border < 0) return null;

  const stride = grid.step;
  const from = Math.min(view.short - 1, Math.floor((border + 0.5) * stride));
  const limit = side > 0 ? Math.min(view.short - 1, (border + 3) * stride) : Math.max(0, (border - 2) * stride);
  return findEdge(view, 'along', from, limit, side, along0, along1, stride);
}

// ---------------------------------------------------------------------------
// Pixels, lines and colours

function buildGrid(view: View): Grid {
  const { scan, landscape } = view;
  const step = Math.max(1, Math.ceil(view.long / ANALYSIS_CELLS));
  const gx = Math.ceil(scan.width / step);
  const gy = Math.ceil(scan.height / step);
  const sums = new Float64Array(gx * gy * 3);
  const counts = new Uint32Array(gx * gy);
  const cellOfX = new Uint32Array(scan.width);
  for (let x = 0; x < scan.width; x++) cellOfX[x] = Math.floor(x / step);

  const data = scan.data;
  for (let y = 0; y < scan.height; y++) {
    const rowCell = Math.floor(y / step) * gx;
    let i = y * scan.width * 4;
    for (let x = 0; x < scan.width; x++, i += 4) {
      const c = rowCell + (cellOfX[x] as number);
      sums[c * 3]! += data[i] as number;
      sums[c * 3 + 1]! += data[i + 1] as number;
      sums[c * 3 + 2]! += data[i + 2] as number;
      counts[c]! += 1;
    }
  }

  const long = landscape ? gx : gy;
  const short = landscape ? gy : gx;
  const rgb = new Uint8Array(long * short * 3);
  for (let cy = 0; cy < gy; cy++) {
    for (let cx = 0; cx < gx; cx++) {
      const c = cy * gx + cx;
      const count = counts[c] as number;
      const target = landscape ? cy * long + cx : cx * long + cy;
      for (let k = 0; k < 3; k++) rgb[target * 3 + k] = Math.round((sums[c * 3 + k] as number) / count);
    }
  }
  return { step, long, short, rgb };
}

/**
 * Copies one line of grid cells into `out`: `across` the short side at long position
 * `at`, or `along` the long side at short position `at`. Returns the sample count.
 */
function gridLine(grid: Grid, axis: 'across' | 'along', at: number, from: number, to: number, out: Uint8Array): number {
  let n = 0;
  for (let k = from; k < to; k++, n++) {
    const cell = axis === 'across' ? k * grid.long + at : at * grid.long + k;
    out[n * 3] = grid.rgb[cell * 3] as number;
    out[n * 3 + 1] = grid.rgb[cell * 3 + 1] as number;
    out[n * 3 + 2] = grid.rgb[cell * 3 + 2] as number;
  }
  return n;
}

/**
 * Copies one full-resolution line of the Scan into `out` as samples, each the
 * average of `stride` neighbouring pixels along the line (so the line keeps its
 * one-pixel position). Returns the sample count.
 */
function fullLine(
  view: View,
  axis: 'across' | 'along',
  at: number,
  from: number,
  to: number,
  stride: number,
  out: Uint8Array,
): number {
  const { scan, landscape } = view;
  // `across`: u = at, walk v. `along`: v = at, walk u.
  const walksX = (axis === 'across') !== landscape;
  const fixed = at;
  let n = 0;
  for (let k = from; k < to; k += stride, n++) {
    const end = Math.min(to, k + stride);
    let r = 0;
    let g = 0;
    let b = 0;
    for (let m = k; m < end; m++) {
      const x = walksX ? m : fixed;
      const y = walksX ? fixed : m;
      const i = (y * scan.width + x) * 4;
      r += scan.data[i] as number;
      g += scan.data[i + 1] as number;
      b += scan.data[i + 2] as number;
    }
    const count = end - k;
    out[n * 3] = r / count;
    out[n * 3 + 1] = g / count;
    out[n * 3 + 2] = b / count;
  }
  return n;
}

const histogram = new Uint32Array(256 * 3);

function medianColour(samples: Uint8Array, n: number): Colour {
  histogram.fill(0);
  for (let i = 0; i < n; i++) {
    histogram[samples[i * 3] as number]! += 1;
    histogram[256 + (samples[i * 3 + 1] as number)]! += 1;
    histogram[512 + (samples[i * 3 + 2] as number)]! += 1;
  }
  const median = (offset: number) => {
    let seen = 0;
    for (let value = 0; value < 256; value++) {
      seen += histogram[offset + value] as number;
      if (seen * 2 >= n) return value;
    }
    return 255;
  };
  return [median(0), median(256), median(512)];
}

function distance(samples: Uint8Array, i: number, colour: Colour): number {
  return Math.max(
    Math.abs((samples[i * 3] as number) - colour[0]),
    Math.abs((samples[i * 3 + 1] as number) - colour[1]),
    Math.abs((samples[i * 3 + 2] as number) - colour[2]),
  );
}

function matchShare(samples: Uint8Array, n: number, colour: Colour, tolerance: number): number {
  if (n === 0) return 0;
  let matches = 0;
  for (let i = 0; i < n; i++) if (distance(samples, i, colour) <= tolerance) matches++;
  return matches / n;
}

/** A colour distance that covers the grain of a line of film: twice its 90th percentile, bounded. */
function toleranceFor(samples: Uint8Array, n: number, colour: Colour): number {
  const distances = histogram.subarray(0, 256);
  distances.fill(0);
  for (let i = 0; i < n; i++) distances[distance(samples, i, colour)]! += 1;
  let seen = 0;
  let p90 = 255;
  for (let d = 0; d < 256; d++) {
    seen += distances[d] as number;
    if (seen >= n * 0.9) {
      p90 = d;
      break;
    }
  }
  return Math.min(MAX_TOLERANCE, Math.max(MIN_TOLERANCE, 2 * p90 + 4));
}
