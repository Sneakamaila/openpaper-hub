/**
 * Gamut-aware RGB convex-hull projection adapted from paperlesspaper/epdoptimize (Apache-2.0).
 * Projects out-of-gamut source RGB code values onto the closest reachable mixture on the
 * calibrated palette convex hull BEFORE adding incoming signed floating-point diffusion residuals.
 */

export type RgbTriplet = readonly [number, number, number];

interface HullEdge {
  a: RgbTriplet;
  u: RgbTriplet;
  lengthSq: number;
}

interface HullFace {
  a: RgbTriplet;
  u: RgbTriplet;
  v: RgbTriplet;
  normal: RgbTriplet;
  uu: number;
  uv: number;
  vv: number;
  invDet: number;
}

export type PaletteGamutProjector = (
  r: number,
  g: number,
  b: number,
  output: Float64Array,
  offset?: number
) => void;

function sub(a: RgbTriplet, b: RgbTriplet): RgbTriplet {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function dot(a: RgbTriplet, b: RgbTriplet): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: RgbTriplet, b: RgbTriplet): RgbTriplet {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function lineEndpoints(colors: RgbTriplet[]): RgbTriplet[] | null {
  const a = colors[0]!;
  const u = sub(colors[1]!, a);
  const length = dot(u, u);
  if (length <= 1e-12) return null;
  let low = 0;
  let high = 1;
  let first = a;
  let last = colors[1]!;
  for (const color of colors) {
    const delta = sub(color, a);
    const perp = cross(delta, u);
    if (dot(perp, perp) > 1e-12 * length) return null;
    const t = dot(delta, u) / length;
    if (t < low) {
      low = t;
      first = color;
    }
    if (t > high) {
      high = t;
      last = color;
    }
  }
  return [first, last];
}

export function createPaletteGamutProjector(
  palette: ReadonlyArray<RgbTriplet>,
  pixelCount = 65536
): PaletteGamutProjector | null {
  let colors = [...new Map(palette.map((c) => [`${c[0]},${c[1]},${c[2]}`, c])).values()];
  if (colors.length === 0) return null;

  if (colors.length > 1) {
    const line = lineEndpoints(colors);
    if (line) colors = line;
  }
  if (colors.length > 8) return null;

  const edges: HullEdge[] = [];
  const faces: HullFace[] = [];
  let fullDimensional = false;

  for (let i = 0; i < colors.length; i++) {
    for (let j = i + 1; j < colors.length; j++) {
      const a = colors[i]!;
      const u = sub(colors[j]!, a);
      const uu = dot(u, u);
      if (uu > 1e-12) {
        edges.push({ a, u, lengthSq: uu });
      }

      for (let k = j + 1; k < colors.length; k++) {
        const v = sub(colors[k]!, a);
        const normal = cross(u, v);
        if (dot(normal, normal) < 1e-12) continue;

        let positive = false;
        let negative = false;
        for (const p of colors) {
          const side = dot(normal, sub(p, a));
          if (side > 1e-6) positive = true;
          if (side < -1e-6) negative = true;
        }
        if (positive && negative) continue;
        fullDimensional = fullDimensional || positive || negative;

        const vv = dot(v, v);
        const uv = dot(u, v);
        const denom = uu * vv - uv * uv;
        if (Math.abs(denom) < 1e-12) continue;

        faces.push({
          a,
          u,
          v,
          uu,
          uv,
          vv,
          invDet: 1 / denom,
          normal: positive ? [-normal[0], -normal[1], -normal[2]] : normal,
        });
      }
    }
  }

  const bits = Math.min(16, Math.max(8, Math.ceil(Math.log2(Math.max(1, pixelCount)))));
  const size = 1 << bits;
  const keys = new Uint32Array(size).fill(0xffffffff);
  const cache = new Float64Array(size * 3);

  return (r, g, b, output, offset = 0) => {
    const ri = r < 0 ? 0 : r > 255 ? 255 : Math.round(r);
    const gi = g < 0 ? 0 : g > 255 ? 255 : Math.round(g);
    const bi = b < 0 ? 0 : b > 255 ? 255 : Math.round(b);
    const key = (ri << 16) | (gi << 8) | bi;
    const slot = Math.imul(key, 0x9e3779b1) >>> (32 - bits);
    const at = slot * 3;

    if (keys[slot] !== key) {
      let inside = fullDimensional && faces.length > 0;
      if (inside) {
        for (const f of faces) {
          if (
            f.normal[0] * (r - f.a[0]) +
              f.normal[1] * (g - f.a[1]) +
              f.normal[2] * (b - f.a[2]) >
            1e-6
          ) {
            inside = false;
            break;
          }
        }
      }

      let red = r;
      let green = g;
      let blue = b;

      if (!inside) {
        let bestDist = Infinity;
        const consider = (cr: number, cg: number, cb: number) => {
          const dr = r - cr;
          const dg = g - cg;
          const db = b - cb;
          const d = dr * dr + dg * dg + db * db;
          if (d < bestDist) {
            bestDist = d;
            red = cr;
            green = cg;
            blue = cb;
          }
        };

        for (const c of colors) {
          consider(c[0], c[1], c[2]);
        }

        for (const { a, u, lengthSq } of edges) {
          const t = Math.max(
            0,
            Math.min(
              1,
              ((r - a[0]) * u[0] + (g - a[1]) * u[1] + (b - a[2]) * u[2]) / lengthSq
            )
          );
          consider(a[0] + t * u[0], a[1] + t * u[1], a[2] + t * u[2]);
        }

        for (const { a, u, v, uu, uv, vv, invDet } of faces) {
          const dr = r - a[0];
          const dg = g - a[1];
          const db = b - a[2];
          const du = dr * u[0] + dg * u[1] + db * u[2];
          const dv = dr * v[0] + dg * v[1] + db * v[2];
          const beta = (du * vv - dv * uv) * invDet;
          const gamma = (dv * uu - du * uv) * invDet;
          if (beta < 0 || gamma < 0 || beta + gamma > 1) continue;
          consider(
            a[0] + beta * u[0] + gamma * v[0],
            a[1] + beta * u[1] + gamma * v[1],
            a[2] + beta * u[2] + gamma * v[2]
          );
        }
      }

      keys[slot] = key;
      cache[at] = red;
      cache[at + 1] = green;
      cache[at + 2] = blue;
    }

    output[offset] = cache[at]!;
    output[offset + 1] = cache[at + 1]!;
    output[offset + 2] = cache[at + 2]!;
  };
}
