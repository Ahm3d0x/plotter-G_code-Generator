import type { Point, TextAlignMode } from '../types/plotter';

export type VectorFontVariant = 'ballpoint-print' | 'ballpoint-script' | 'drafting-mono';

export interface VectorGlyph {
  w: number;
  strokes: Point[][];
  joinIn?: Point;
  joinOut?: Point;
}

const BASE = 21; // Baseline Y
const XH = 9; // Lowercase x-height top Y
const CAP = 2; // Capital / ascender top Y
const DESC = 27; // Descender bottom Y

/** Smooth quadratic curve sampler into polyline points */
function quad(p0: Point, p1: Point, p2: Point, steps = 6): Point[] {
  const out: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    out.push([
      +(u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0]).toFixed(2),
      +(u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]).toFixed(2),
    ]);
  }
  return out;
}

/** Smooth elliptical arc */
function arc(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startDeg: number,
  endDeg: number,
  steps = 10
): Point[] {
  const n = Math.max(2, Math.abs(steps));
  const out: Point[] = [];
  for (let i = 0; i <= n; i++) {
    const deg = startDeg + ((endDeg - startDeg) * i) / n;
    const rad = (deg * Math.PI) / 180;
    out.push([
      +(cx + rx * Math.cos(rad)).toFixed(2),
      +(cy + ry * Math.sin(rad)).toFixed(2),
    ]);
  }
  return out;
}

/** Concatenate point arrays avoiding exact duplicate adjacent vertices */
function joinPts(...parts: Point[][]): Point[] {
  const out: Point[] = [];
  for (const part of parts) {
    for (const p of part) {
      const last = out[out.length - 1];
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.05) {
        out.push(p);
      }
    }
  }
  return out;
}

/**
 * Clean single-line print/handwriting glyph set (used directly for ballpoint-print
 * and drafting-mono, and as crisp fallback for capitals/punctuation).
 */
function buildPrintGlyph(ch: string, isDrafting: boolean): VectorGlyph {
  const mw = isDrafting ? 12 : 11;
  switch (ch) {
    case ' ':
      return { w: isDrafting ? 8.5 : 7.2, strokes: [] };
    // Capitals A-Z
    case 'A':
      return {
        w: 13,
        strokes: [
          [[1, BASE], [6.5, CAP], [12, BASE]],
          [[2.8, 15], [10.2, 15]],
        ],
      };
    case 'B':
      return {
        w: 12.5,
        strokes: [
          joinPts(
            [[1.5, BASE], [1.5, CAP], [7, CAP]],
            arc(7, 6.8, 3.8, 4.8, -90, 90, 8),
            [[1.5, 11.6], [7.6, 11.6]],
            arc(7.6, 16.3, 4.1, 4.7, -90, 90, 8),
            [[1.5, BASE]]
          ),
        ],
      };
    case 'C':
      return { w: 12, strokes: [arc(7.2, 11.5, 5.6, 9.5, -45, -315, 14)] };
    case 'D':
      return {
        w: 13,
        strokes: [
          joinPts([[1.5, BASE], [1.5, CAP], [5.8, CAP]], arc(5.8, 11.5, 5.8, 9.5, -90, 90, 12), [[1.5, BASE]]),
        ],
      };
    case 'E':
      return {
        w: 11.5,
        strokes: [
          [[10.2, CAP], [1.6, CAP], [1.6, BASE], [10.5, BASE]],
          [[1.6, 11.2], [8.5, 11.2]],
        ],
      };
    case 'F':
      return {
        w: 11,
        strokes: [
          [[10, CAP], [1.6, CAP], [1.6, BASE]],
          [[1.6, 11.4], [8.2, 11.4]],
        ],
      };
    case 'G':
      return {
        w: 13,
        strokes: [
          joinPts(arc(7.2, 11.5, 5.6, 9.5, -40, -355, 14), [[11.8, 12.2], [7.5, 12.2]]),
        ],
      };
    case 'H':
      return {
        w: 12.5,
        strokes: [
          [[1.6, CAP], [1.6, BASE]],
          [[10.8, CAP], [10.8, BASE]],
          [[1.6, 11.4], [10.8, 11.4]],
        ],
      };
    case 'I':
      return isDrafting
        ? {
            w: 7,
            strokes: [
              [[1.5, CAP], [5.5, CAP]],
              [[3.5, CAP], [3.5, BASE]],
              [[1.5, BASE], [5.5, BASE]],
            ],
          }
        : {
            w: 5.5,
            strokes: [[[2.7, CAP], [2.7, BASE]]],
          };
    case 'J':
      return {
        w: 10.5,
        strokes: [joinPts([[8.5, CAP], [8.5, 16]], arc(4.8, 16, 3.7, 5, 0, 175, 8))],
      };
    case 'K':
      return {
        w: 12,
        strokes: [
          [[1.6, CAP], [1.6, BASE]],
          [[10.5, CAP], [1.6, 13.2], [10.8, BASE]],
        ],
      };
    case 'L':
      return { w: 10.5, strokes: [[[1.6, CAP], [1.6, BASE], [9.5, BASE]]] };
    case 'M':
      return { w: 14.5, strokes: [[[1.5, BASE], [1.5, CAP], [7.2, 15.5], [13, CAP], [13, BASE]]] };
    case 'N':
      return { w: 12.5, strokes: [[[1.6, BASE], [1.6, CAP], [10.8, BASE], [10.8, CAP]]] };
    case 'O':
      return { w: 13.5, strokes: [arc(6.8, 11.5, 5.4, 9.5, 0, 360, 16)] };
    case 'P':
      return {
        w: 12,
        strokes: [
          joinPts([[1.6, BASE], [1.6, CAP], [6.8, CAP]], arc(6.8, 7.1, 4.1, 5.1, -90, 90, 9), [[1.6, 12.2]]),
        ],
      };
    case 'Q':
      return {
        w: 13.5,
        strokes: [arc(6.8, 11.5, 5.4, 9.5, 0, 360, 16), [[8.2, 17], [12.4, 22.8]]],
      };
    case 'R':
      return {
        w: 12.2,
        strokes: [
          joinPts([[1.6, BASE], [1.6, CAP], [6.8, CAP]], arc(6.8, 7.1, 4.1, 5.1, -90, 90, 9), [[1.6, 12.2]]),
          [[6.2, 12.2], [11.2, BASE]],
        ],
      };
    case 'S':
      return {
        w: 11.8,
        strokes: [
          joinPts(
            arc(6.2, 6.7, 4.3, 4.7, -30, -255, 10),
            arc(5.8, 16.2, 4.5, 4.8, -80, 160, 10)
          ),
        ],
      };
    case 'T':
      return {
        w: 11.5,
        strokes: [
          [[0.8, CAP], [10.7, CAP]],
          [[5.75, CAP], [5.75, BASE]],
        ],
      };
    case 'U':
      return {
        w: 12.5,
        strokes: [joinPts([[1.6, CAP], [1.6, 15.5]], arc(6.2, 15.5, 4.6, 5.5, 180, 0, 10), [[10.8, CAP]])],
      };
    case 'V':
      return { w: 12.5, strokes: [[[1.2, CAP], [6.2, BASE], [11.2, CAP]]] };
    case 'W':
      return { w: 15.5, strokes: [[[1, CAP], [4.3, BASE], [7.8, 9], [11.2, BASE], [14.5, CAP]]] };
    case 'X':
      return { w: 12, strokes: [[[1.4, CAP], [10.6, BASE]], [[10.6, CAP], [1.4, BASE]]] };
    case 'Y':
      return { w: 12, strokes: [[[1.2, CAP], [6, 12], [10.8, CAP]], [[6, 12], [6, BASE]]] };
    case 'Z':
      return { w: 11.5, strokes: [[[1.4, CAP], [10.2, CAP], [1.4, BASE], [10.4, BASE]]] };

    // Lowercase a-z
    case 'a':
      return {
        w: 10.6,
        strokes: [
          joinPts(arc(5.2, 15, 4.1, 6, 35, 330, 12), [[9.3, XH], [9.3, 19.5], [10.2, BASE]]),
        ],
      };
    case 'b':
      return {
        w: 10.8,
        strokes: [
          joinPts([[1.6, CAP], [1.6, BASE]], arc(5.5, 15, 3.9, 6, 145, -145, 12)),
        ],
      };
    case 'c':
      return { w: 9.8, strokes: [arc(5.8, 15, 4.5, 6, -40, -320, 12)] };
    case 'd':
      return {
        w: 10.8,
        strokes: [
          joinPts(arc(5.3, 15, 3.9, 6, 35, 325, 12), [[9.2, CAP], [9.2, 19.5], [10.1, BASE]]),
        ],
      };
    case 'e':
      return {
        w: 10.2,
        strokes: [joinPts([[1.2, 14.6], [9.2, 14.6]], arc(5.2, 15, 4.1, 6, -5, -315, 13))],
      };
    case 'f':
      return {
        w: 7.4,
        strokes: [
          joinPts(arc(5.6, 5.2, 2.5, 3.2, -30, -180, 7), [[3.1, BASE]]),
          [[1.1, XH + 1.5], [6.4, XH + 1.5]],
        ],
      };
    case 'g':
      return {
        w: 10.8,
        strokes: [
          joinPts(arc(5.3, 15, 3.9, 6, 35, 325, 12), [[9.2, XH], [9.2, 22]], arc(5.3, 22, 3.9, 4.8, 0, 165, 8)),
        ],
      };
    case 'h':
      return {
        w: 10.6,
        strokes: [
          [[1.6, CAP], [1.6, BASE]],
          joinPts([[1.6, 13.8]], quad([1.6, 13.8], [5.5, 8.2], [9.1, 13.2], 6), [[9.1, BASE]]),
        ],
      };
    case 'i':
      return {
        w: 4.6,
        strokes: [
          [[2.3, XH], [2.3, BASE]],
          [[2.3, 4.5], [2.3, 5.3]],
        ],
      };
    case 'j':
      return {
        w: 5.5,
        strokes: [
          joinPts([[3.7, XH], [3.7, 22.2]], arc(1.4, 22.2, 2.3, 4.5, 0, 155, 7)),
          [[3.7, 4.5], [3.7, 5.3]],
        ],
      };
    case 'k':
      return {
        w: 9.8,
        strokes: [
          [[1.6, CAP], [1.6, BASE]],
          [[8.4, XH], [1.6, 15.6], [8.8, BASE]],
        ],
      };
    case 'l':
      return isDrafting
        ? { w: 4.8, strokes: [[[2.4, CAP], [2.4, BASE]]] }
        : { w: 5.2, strokes: [joinPts([[2.2, CAP], [2.2, 18.8]], quad([2.2, 18.8], [2.5, BASE], [4.3, 20.4], 4))] };
    case 'm':
      return {
        w: 14.5,
        strokes: [
          joinPts(
            [[1.5, XH], [1.5, BASE]],
            quad([1.5, 13.4], [4.4, 8.2], [7.2, 13.2], 6),
            [[7.2, BASE]],
            quad([7.2, 13.4], [10.1, 8.2], [12.9, 13.2], 6),
            [[12.9, BASE]]
          ),
        ],
      };
    case 'n':
      return {
        w: 10.4,
        strokes: [
          joinPts([[1.5, XH], [1.5, BASE]], quad([1.5, 13.5], [5.4, 8.2], [8.9, 13.2], 6), [[8.9, BASE]]),
        ],
      };
    case 'o':
      return { w: 10.4, strokes: [arc(5.2, 15, 4.0, 6, 0, 360, 14)] };
    case 'p':
      return {
        w: 10.8,
        strokes: [
          joinPts([[1.6, XH], [1.6, DESC]], [[1.6, 12.2]], arc(5.5, 15, 3.9, 6, -145, 145, 12)),
        ],
      };
    case 'q':
      return {
        w: 10.8,
        strokes: [
          joinPts(arc(5.3, 15, 3.9, 6, 35, 325, 12), [[9.2, XH], [9.2, DESC]]),
        ],
      };
    case 'r':
      return {
        w: 7.4,
        strokes: [joinPts([[1.6, XH], [1.6, BASE]], quad([1.6, 13.5], [4.2, 8.3], [6.6, 10.6], 5))],
      };
    case 's':
      return {
        w: 9.2,
        strokes: [
          joinPts(
            arc(4.8, 12, 3.4, 3, -30, -255, 8),
            arc(4.5, 18, 3.6, 3, -80, 155, 8)
          ),
        ],
      };
    case 't':
      return {
        w: 7,
        strokes: [
          joinPts([[3.1, 4.4], [3.1, 18.6]], quad([3.1, 18.6], [3.5, BASE], [5.9, 20.3], 4)),
          [[1.1, XH + 1.2], [5.6, XH + 1.2]],
        ],
      };
    case 'u':
      return {
        w: 10.5,
        strokes: [
          joinPts([[1.6, XH], [1.6, 16]], arc(5.2, 16, 3.6, 5, 180, 0, -8), [[8.8, XH], [8.8, BASE]]),
        ],
      };
    case 'v':
      return { w: 9.6, strokes: [[[1, XH], [4.8, BASE], [8.6, XH]]] };
    case 'w':
      return { w: 13.2, strokes: [[[1, XH], [3.6, BASE], [6.6, 12.2], [9.6, BASE], [12.2, XH]]] };
    case 'x':
      return { w: 9.5, strokes: [[[1.2, XH], [8.3, BASE]], [[8.3, XH], [1.2, BASE]]] };
    case 'y':
      return {
        w: 9.8,
        strokes: [
          [[1.2, XH], [5, BASE]],
          [[8.6, XH], [3.4, DESC]],
        ],
      };
    case 'z':
      return { w: 9.2, strokes: [[[1.2, XH], [8, XH], [1.2, BASE], [8.2, BASE]]] };

    // Digits 0-9
    case '0':
      return { w: mw, strokes: [arc(mw / 2, 11.5, 4.4, 9.5, 0, 360, 14)] };
    case '1':
      return {
        w: 8.5,
        strokes: [[[2, 5.8], [4.8, CAP], [4.8, BASE]], [[1.8, BASE], [7.2, BASE]]],
      };
    case '2':
      return {
        w: mw,
        strokes: [joinPts(arc(5.5, 6.8, 4.2, 4.8, 190, 385, 9), [[1.4, BASE], [9.8, BASE]])],
      };
    case '3':
      return {
        w: mw,
        strokes: [
          joinPts(
            arc(5.4, 6.8, 4.0, 4.8, -145, 90, 8),
            arc(5.4, 16.2, 4.2, 4.8, -90, 155, 8)
          ),
        ],
      };
    case '4':
      return { w: mw, strokes: [[[8.2, BASE], [8.2, CAP], [1.2, 14.8], [10.2, 14.8]]] };
    case '5':
      return {
        w: mw,
        strokes: [
          joinPts([[9.2, CAP], [2.2, CAP], [1.8, 10.6]], arc(5.6, 15.6, 4.4, 5.4, -125, 145, 10)),
        ],
      };
    case '6':
      return {
        w: mw,
        strokes: [joinPts(arc(6.0, 11.5, 4.4, 9.5, -55, -260, 10), arc(5.8, 15.8, 4.2, 5.2, 180, -180, -12))],
      };
    case '7':
      return { w: mw, strokes: [[[1.4, CAP], [9.8, CAP], [4.1, BASE]]] };
    case '8':
      return {
        w: mw,
        strokes: [
          arc(5.5, 6.7, 3.8, 4.7, 0, 360, 12),
          arc(5.5, 16.1, 4.2, 4.9, 0, 360, 12),
        ],
      };
    case '9':
      return {
        w: mw,
        strokes: [joinPts(arc(5.3, 7.2, 4.1, 5.2, 0, 360, 12), [[9.4, 7.2], [9.4, 14.5]], arc(5.4, 15.5, 4.0, 5.5, 0, 130, 7))],
      };

    // Punctuation & Symbols
    case '.':
      return { w: 4.2, strokes: [arc(2.1, BASE - 0.8, 0.7, 0.7, 0, 360, 6)] };
    case ',':
      return { w: 4.5, strokes: [[[2.3, BASE - 1], [1.4, BASE + 2.8]]] };
    case ':':
      return {
        w: 4.4,
        strokes: [
          arc(2.2, 11.5, 0.7, 0.7, 0, 360, 6),
          arc(2.2, BASE - 0.8, 0.7, 0.7, 0, 360, 6),
        ],
      };
    case ';':
      return {
        w: 4.6,
        strokes: [arc(2.3, 11.5, 0.7, 0.7, 0, 360, 6), [[2.5, BASE - 1], [1.5, BASE + 2.8]]],
      };
    case '!':
      return { w: 4.6, strokes: [[[2.3, CAP], [2.3, 15.5]], arc(2.3, BASE - 0.8, 0.7, 0.7, 0, 360, 6)] };
    case '?':
      return {
        w: 9.5,
        strokes: [
          joinPts(arc(4.8, 6.4, 3.6, 4.4, 180, 390, 9), [[4.8, 12.2], [4.8, 15.8]]),
          arc(4.8, BASE - 0.8, 0.7, 0.7, 0, 360, 6),
        ],
      };
    case '-':
      return { w: 7.5, strokes: [[[1.5, 13], [6, 13]]] };
    case '_':
      return { w: 9.5, strokes: [[[0.8, BASE + 2], [8.7, BASE + 2]]] };
    case '+':
      return { w: 10, strokes: [[[5, 8], [5, 18]], [[1.2, 13], [8.8, 13]]] };
    case '=':
      return { w: 10, strokes: [[[1.4, 10.5], [8.6, 10.5]], [[1.4, 15.5], [8.6, 15.5]]] };
    case '/':
      return { w: 8, strokes: [[[6.6, CAP], [1.4, BASE + 1]]] };
    case '\\':
      return { w: 8, strokes: [[[1.4, CAP], [6.6, BASE + 1]]] };
    case '(':
      return { w: 6, strokes: [arc(5.5, 12, 3.6, 10.5, 125, 235, 8)] };
    case ')':
      return { w: 6, strokes: [arc(0.5, 12, 3.6, 10.5, -55, 55, 8)] };
    case '[':
      return { w: 6, strokes: [[[4.6, CAP - 0.5], [1.8, CAP - 0.5], [1.8, BASE + 1.5], [4.6, BASE + 1.5]]] };
    case ']':
      return { w: 6, strokes: [[[1.4, CAP - 0.5], [4.2, CAP - 0.5], [4.2, BASE + 1.5], [1.4, BASE + 1.5]]] };
    case '\'':
    case '’':
      return { w: 3.8, strokes: [[[1.9, CAP], [1.6, 6.2]]] };
    case '"':
    case '“':
    case '”':
      return { w: 6.2, strokes: [[[1.9, CAP], [1.6, 6.2]], [[4.3, CAP], [4, 6.2]]] };
    case '&':
      return {
        w: 12.2,
        strokes: [
          joinPts([[10.8, BASE], [2.8, 10]], arc(4.8, 5.8, 2.8, 3.8, 160, 410, 9), arc(5.6, 16.5, 4.2, 4.5, -135, -365, 10)),
        ],
      };
    case '%':
      return {
        w: 12.8,
        strokes: [
          arc(3.4, 6, 2.1, 2.6, 0, 360, 8),
          [[10.6, CAP], [2.2, BASE]],
          arc(9.4, 17.5, 2.1, 2.6, 0, 360, 8),
        ],
      };
    case '*':
      return { w: 8.5, strokes: [[[4.2, 5.5], [4.2, 12.5]], [[1.4, 7.2], [7, 10.8]], [[7, 7.2], [1.4, 10.8]]] };
    case '@':
      return {
        w: 14,
        strokes: [
          joinPts(arc(7, 14.5, 3.2, 4.2, 0, 360, 10), [[10.2, 10.5], [10.2, 17.5]], arc(7, 12.5, 5.8, 9.2, 20, -290, 14)),
        ],
      };
    case '#':
      return {
        w: 11.2,
        strokes: [
          [[3.8, CAP + 1], [2.6, BASE - 1]],
          [[8.2, CAP + 1], [7, BASE - 1]],
          [[1.2, 9.5], [10, 9.5]],
          [[0.8, 15.5], [9.6, 15.5]],
        ],
      };
    case '°':
      return { w: 5.8, strokes: [arc(2.9, 5, 1.8, 1.8, 0, 360, 8)] };
    default:
      return { w: 0, strokes: [] };
  }
}

/**
 * Flowing cursive script glyphs with baseline entry/exit ligatures at y=19..20
 * so lowercase sequences write like smooth ballpoint cursive handwriting.
 */
function buildScriptGlyph(ch: string): VectorGlyph {
  const JIN = 19.6;
  const JOUT = 19.6;
  switch (ch) {
    case 'a':
      return {
        w: 10.2,
        joinIn: [0, JIN],
        joinOut: [10.2, JOUT],
        strokes: [
          joinPts(
            quad([0, JIN], [1.8, 18], [4.5, 11], 4),
            arc(5.1, 15, 3.8, 5.8, -50, -350, 11),
            [[8.9, 10], [8.8, 19.5], [10.2, JOUT]]
          ),
        ],
      };
    case 'b':
      return {
        w: 10.4,
        joinIn: [0, JIN],
        joinOut: [10.4, 15.2],
        strokes: [
          joinPts(
            quad([0, JIN], [4.2, 11], [3.6, CAP], 6),
            quad([3.6, CAP], [1.6, 9], [2.2, 19.2], 6),
            arc(5.6, 16, 3.6, 4.9, 150, -45, -10),
            [[10.4, 15.2]]
          ),
        ],
      };
    case 'c':
      return {
        w: 8.8,
        joinIn: [0, JIN],
        joinOut: [8.8, JOUT],
        strokes: [
          joinPts(quad([0, JIN], [2.2, 15], [5.8, 10.5], 4), arc(5.2, 15, 3.9, 5.8, -55, -310, 10), [[8.8, JOUT]]),
        ],
      };
    case 'd':
      return {
        w: 10.6,
        joinIn: [0, JIN],
        joinOut: [10.6, JOUT],
        strokes: [
          joinPts(
            quad([0, JIN], [2, 17], [4.8, 10.8], 4),
            arc(5.1, 15, 3.8, 5.8, -50, -350, 11),
            [[8.9, CAP], [8.8, 19.6], [10.6, JOUT]]
          ),
        ],
      };
    case 'e':
      return {
        w: 8.8,
        joinIn: [0, JIN],
        joinOut: [8.8, JOUT],
        strokes: [
          joinPts(
            quad([0, JIN], [5.6, 14.5], [5.2, 10.2], 5),
            quad([5.2, 10.2], [2.2, 9.6], [2.2, 16.4], 5),
            quad([2.2, 16.4], [3.8, 21.6], [8.8, JOUT], 5)
          ),
        ],
      };
    case 'f':
      return {
        w: 8.6,
        joinIn: [0, JIN],
        joinOut: [8.6, JOUT],
        strokes: [
          joinPts(
            quad([0, JIN], [4.8, 12], [6.4, CAP], 6),
            quad([6.4, CAP], [3.8, 1.5], [3.6, 13], 5),
            quad([3.6, 13], [3.2, 26.5], [1.6, DESC], 5),
            quad([1.6, DESC], [4.2, 24], [8.6, JOUT], 5)
          ),
        ],
      };
    case 'g':
      return {
        w: 10.4,
        joinIn: [0, JIN],
        joinOut: [10.4, JOUT],
        strokes: [
          joinPts(
            arc(5.0, 15, 3.7, 5.8, -40, -355, 11),
            [[8.7, 10], [8.2, 24.5]],
            quad([8.2, 24.5], [5.8, 28], [4.4, 24.8], 4),
            quad([4.4, 24.8], [6.2, 22], [10.4, JOUT], 4)
          ),
        ],
      };
    case 'h':
      return {
        w: 10.8,
        joinIn: [0, JIN],
        joinOut: [10.8, JOUT],
        strokes: [
          joinPts(
            quad([0, JIN], [4.2, 11], [3.6, CAP], 6),
            quad([3.6, CAP], [1.8, 9], [2.2, BASE], 6),
            quad([2.2, 15.5], [5.8, 8.8], [8.8, 13.5], 5),
            [[8.8, 19.2], [10.8, JOUT]]
          ),
        ],
      };
    case 'i':
      return {
        w: 5.4,
        joinIn: [0, JIN],
        joinOut: [5.4, JOUT],
        strokes: [
          joinPts([[0, JIN], [2.6, 10], [2.8, 19.4], [5.4, JOUT]]),
          [[2.9, 5.0], [2.9, 5.9]],
        ],
      };
    case 'j':
      return {
        w: 6.2,
        joinIn: [0, JIN],
        joinOut: [6.2, JOUT],
        strokes: [
          joinPts(
            [[0, JIN], [3.6, 10], [3.2, 25]],
            quad([3.2, 25], [1.2, 27.8], [0.8, 24.2], 4),
            quad([0.8, 24.2], [2.8, 21.5], [6.2, JOUT], 4)
          ),
          [[3.8, 5.0], [3.8, 5.9]],
        ],
      };
    case 'k':
      return {
        w: 10.2,
        joinIn: [0, JIN],
        joinOut: [10.2, JOUT],
        strokes: [
          joinPts(
            quad([0, JIN], [4.2, 11], [3.6, CAP], 6),
            quad([3.6, CAP], [1.8, 9], [2.2, BASE], 6),
            quad([2.2, 16], [5.8, 9.5], [7.8, 12.2], 5),
            quad([7.8, 12.2], [5.2, 15.2], [3.0, 15.2], 4),
            quad([3.0, 15.2], [6.6, 16.5], [10.2, JOUT], 4)
          ),
        ],
      };
    case 'l':
      return {
        w: 6.4,
        joinIn: [0, JIN],
        joinOut: [6.4, JOUT],
        strokes: [
          joinPts(
            quad([0, JIN], [4.5, 11], [3.8, CAP], 6),
            quad([3.8, CAP], [1.8, 9], [2.4, 19.2], 6),
            [[6.4, JOUT]]
          ),
        ],
      };
    case 'm':
      return {
        w: 15,
        joinIn: [0, JIN],
        joinOut: [15, JOUT],
        strokes: [
          joinPts(
            quad([0, JIN], [1.6, 10.5], [3.4, 10.5], 4),
            [[3.4, BASE]],
            quad([3.4, 14.2], [6.0, 8.8], [8.5, 13.5], 5),
            [[8.5, BASE]],
            quad([8.5, 14.2], [11.2, 8.8], [13.4, 13.5], 5),
            [[13.4, 19.2], [15, JOUT]]
          ),
        ],
      };
    case 'n':
      return {
        w: 10.5,
        joinIn: [0, JIN],
        joinOut: [10.5, JOUT],
        strokes: [
          joinPts(
            quad([0, JIN], [1.6, 10.5], [3.2, 10.5], 4),
            [[3.2, BASE]],
            quad([3.2, 14.2], [6.2, 8.8], [8.8, 13.5], 5),
            [[8.8, 19.2], [10.5, JOUT]]
          ),
        ],
      };
    case 'o':
      return {
        w: 9.8,
        joinIn: [0, JIN],
        joinOut: [9.8, 14.2],
        strokes: [
          joinPts(quad([0, JIN], [2.2, 16], [4.6, 10.4], 4), arc(5.1, 15, 3.8, 5.8, -50, -395, 12), [[9.8, 14.2]]),
        ],
      };
    case 'p':
      return {
        w: 10.4,
        joinIn: [0, JIN],
        joinOut: [10.4, JOUT],
        strokes: [
          joinPts(
            [[0, JIN], [2.4, 10], [2.0, DESC], [2.4, 14]],
            quad([2.4, 14], [5.8, 8.8], [8.6, 14.2], 5),
            quad([8.6, 14.2], [7.8, 20.8], [3.0, 19.6], 5),
            [[10.4, JOUT]]
          ),
        ],
      };
    case 'q':
      return {
        w: 10.6,
        joinIn: [0, JIN],
        joinOut: [10.6, JOUT],
        strokes: [
          joinPts(
            arc(5.1, 15, 3.7, 5.8, -40, -355, 11),
            [[8.8, 10], [8.4, 25.5]],
            quad([8.4, 25.5], [9.2, 23], [10.6, JOUT], 4)
          ),
        ],
      };
    case 'r':
      return {
        w: 8.4,
        joinIn: [0, JIN],
        joinOut: [8.4, JOUT],
        strokes: [
          joinPts(quad([0, JIN], [2.4, 13.5], [3.2, 10.2], 4), [[6.2, 10.8], [6.4, 19.2], [8.4, JOUT]]),
        ],
      };
    case 's':
      return {
        w: 8.8,
        joinIn: [0, JIN],
        joinOut: [8.8, JOUT],
        strokes: [
          joinPts(
            quad([0, JIN], [3.5, 13.5], [5.2, 9.8], 4),
            quad([5.2, 9.8], [8.4, 15.6], [4.6, 20.4], 5),
            quad([4.6, 20.4], [2.2, 19.4], [8.8, JOUT], 4)
          ),
        ],
      };
    case 't':
      return {
        w: 7.4,
        joinIn: [0, JIN],
        joinOut: [7.4, JOUT],
        strokes: [
          joinPts([[0, JIN], [3.6, 4.2], [3.6, 19.2], [7.4, JOUT]]),
          [[1.6, 10.2], [6.2, 10.2]],
        ],
      };
    case 'u':
      return {
        w: 10.2,
        joinIn: [0, JIN],
        joinOut: [10.2, JOUT],
        strokes: [
          joinPts(
            [[0, JIN], [2.4, 10.2]],
            quad([2.4, 16.5], [4.8, 21.6], [8.4, 15.5], 5),
            [[8.6, 10.2], [8.6, 19.4], [10.2, JOUT]]
          ),
        ],
      };
    case 'v':
      return {
        w: 9.6,
        joinIn: [0, JIN],
        joinOut: [9.6, 14.5],
        strokes: [
          joinPts(quad([0, JIN], [1.8, 10.2], [3.2, 10.5], 4), [[5.2, BASE], [8.4, 10.8], [9.6, 14.5]]),
        ],
      };
    case 'w':
      return {
        w: 13.2,
        joinIn: [0, JIN],
        joinOut: [13.2, 14.5],
        strokes: [
          joinPts(
            [[0, JIN], [2.2, 10.5]],
            quad([2.2, 16.8], [4.2, 21.6], [6.4, 12.2], 4),
            quad([6.4, 16.8], [8.8, 21.6], [11.6, 10.8], 4),
            [[13.2, 14.5]]
          ),
        ],
      };
    case 'x':
      return {
        w: 9.2,
        joinIn: [0, JIN],
        joinOut: [9.2, JOUT],
        strokes: [
          [[0, JIN], [2.6, 10.5], [7.2, 19.6], [9.2, JOUT]],
          [[7.6, 10.2], [1.8, 20.5]],
        ],
      };
    case 'y':
      return {
        w: 10.4,
        joinIn: [0, JIN],
        joinOut: [10.4, JOUT],
        strokes: [
          joinPts(
            [[0, JIN], [2.2, 10.2]],
            quad([2.2, 16.8], [4.8, 21.6], [8.4, 10.2], 5),
            [[8.0, 24.8]],
            quad([8.0, 24.8], [5.8, 28], [4.2, 24.8], 4),
            quad([4.2, 24.8], [6.0, 21.8], [10.4, JOUT], 4)
          ),
        ],
      };
    case 'z':
      return {
        w: 9.2,
        joinIn: [0, JIN],
        joinOut: [9.2, JOUT],
        strokes: [
          joinPts(
            quad([0, JIN], [2.8, 10], [7.6, 10.2], 4),
            quad([7.6, 10.2], [4.6, 15.6], [2.4, 19.6], 4),
            quad([2.4, 19.6], [5.6, 20.8], [9.2, JOUT], 4)
          ),
        ],
      };
    default:
      return buildPrintGlyph(ch, false);
  }
}

export function canRenderVectorGlyph(ch: string): boolean {
  if (ch === ' ' || ch === '\t') return true;
  const g = buildPrintGlyph(ch, false);
  return g.w > 0;
}

export function isPureVectorText(text: string): boolean {
  for (const ch of text) {
    if (ch === '\n' || ch === '\r') continue;
    if (!canRenderVectorGlyph(ch)) return false;
  }
  return true;
}

export interface VectorTextRenderOptions {
  variant: VectorFontVariant;
  italic?: boolean;
  letterGap?: number;
  lineHeight?: number;
  align?: TextAlignMode;
}

/**
 * Renders ASCII / English text into ultra-crisp, true single-line vector pen strokes.
 * In `ballpoint-script` mode, consecutive lowercase letters smoothly connect on the baseline
 * so entire words plot in a single continuous stroke with minimal pen lifts.
 */
export function renderSingleLineVectorLines(
  wrappedRows: string[],
  opts: VectorTextRenderOptions
): Point[][] {
  if (!wrappedRows.length) return [];
  const isScript = opts.variant === 'ballpoint-script';
  const isDrafting = opts.variant === 'drafting-mono';
  const slant = opts.italic ? 0.22 : isScript ? 0.14 : opts.variant === 'ballpoint-print' ? 0.06 : 0;
  const gapPx = isScript ? (opts.letterGap || 0) * 0.45 : (opts.letterGap ?? 0) * 0.6 + (isDrafting ? 1.4 : 0.7);
  const lineAdvance = 29 * Math.max(0.9, Math.min(2.2, opts.lineHeight || 1.35));

  const getGlyph = (ch: string): VectorGlyph =>
    isScript ? buildScriptGlyph(ch) : buildPrintGlyph(ch, isDrafting);

  const measureRow = (row: string): number => {
    let total = 0;
    for (let i = 0; i < row.length; i++) {
      const g = getGlyph(row[i]);
      total += g.w || 6;
      if (i < row.length - 1 && !isScript) total += gapPx;
      else if (i < row.length - 1 && isScript && (row[i] === ' ' || row[i + 1] === ' ')) total += gapPx * 0.5;
    }
    return total;
  };

  const rowWidths = wrappedRows.map(measureRow);
  const maxWidth = Math.max(20, ...rowWidths);
  const align = opts.align || 'left';
  const out: Point[][] = [];

  const transformPt = (x: number, y: number, rowY: number): Point => [
    +(x + (BASE - y) * slant).toFixed(2),
    +(rowY + y).toFixed(2),
  ];

  wrappedRows.forEach((row, rIdx) => {
    const rowY = rIdx * lineAdvance;
    const rw = rowWidths[rIdx];
    let cursorX =
      align === 'center' ? (maxWidth - rw) / 2 : align === 'right' ? maxWidth - rw : 0;

    let activeJoinedStroke: Point[] | null = null;
    let prevHasJoinOut = false;

    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      const g = getGlyph(ch);
      if (ch === ' ' || g.strokes.length === 0) {
        if (activeJoinedStroke && activeJoinedStroke.length > 1) {
          out.push(activeJoinedStroke);
        }
        activeJoinedStroke = null;
        prevHasJoinOut = false;
        cursorX += (g.w || 6) + (isScript ? gapPx * 0.5 : gapPx);
        continue;
      }

      const canConnect =
        isScript &&
        prevHasJoinOut &&
        Boolean(g.joinIn) &&
        activeJoinedStroke !== null &&
        g.strokes.length > 0;

      for (let sIdx = 0; sIdx < g.strokes.length; sIdx++) {
        const mapped = g.strokes[sIdx].map(([sx, sy]) => transformPt(cursorX + sx, sy, rowY));
        if (sIdx === 0 && canConnect && activeJoinedStroke) {
          const prevEnd = activeJoinedStroke[activeJoinedStroke.length - 1];
          const nextStart = mapped[0];
          if (Math.hypot(nextStart[0] - prevEnd[0], nextStart[1] - prevEnd[1]) < 9) {
            activeJoinedStroke.push(...mapped);
            continue;
          }
          out.push(activeJoinedStroke);
          activeJoinedStroke = null;
        }
        if (sIdx === 0 && isScript && g.joinOut) {
          activeJoinedStroke = [...mapped];
        } else {
          out.push(mapped);
        }
      }

      prevHasJoinOut = Boolean(isScript && g.joinOut && g.strokes.length > 0);
      if (!prevHasJoinOut && activeJoinedStroke) {
        out.push(activeJoinedStroke);
        activeJoinedStroke = null;
      }
      cursorX += g.w + (isScript ? 0 : gapPx);
    }

    if (activeJoinedStroke && activeJoinedStroke.length > 1) {
      out.push(activeJoinedStroke);
    }
  });

  return out;
}
