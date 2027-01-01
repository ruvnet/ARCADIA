// How a wave breaks, worked out: a hump of water that comes in from deep water, runs up onto a shelving bed, steepens, stands up and throws its lip.
//
//   cc -O3 -march=native -ffast-math -fno-finite-math-only -o breaker breaker.c -lm
//   ./breaker <out.bin> <height> <shallow> <slope> [nodes] [round]
//     height: of the wave against the depth it comes from      shallow: the depth on the shelf, against the same      slope: of the bed between the two
//
// The sum. The water is taken as without friction and without eddies, so that its motion has a potential (phi) and is known everywhere from how it goes at
// its edge. The edge is a closed line: the surface, and the bed. (Longuet-Higgins and Cokelet, 1976, were the first to follow a wave past the moment it
// overturns in this way; Vinje and Brevig, 1981, and Dold and Peregrine, 1986, made it a sum in complex numbers, on which this one leans.) What is written here
// is my own working-out of that idea.
//   - The speed of the water, u - iv, is a smooth function of the place x + iy. Cauchy's theorem says what it is at one point of the edge from what it is at
//     all the others. Along the surface the part that goes with it is known (from phi); the part that goes through it is what is asked for. That is one real
//     equation at each node, well behaved, and solved by going round a few times (GMRES).
//   - The bed. The place is seen through a map, z = f(zeta), that makes the bed a straight line; the water below that line is the mirror image of the water above,
//     so the bed needs no nodes of its own. The map is a short Fourier series, which dies away upwards. (The idea is Cooker's, with Peregrine, Vidal and Dold, 1990.)
//   - The nodes are specks of water: they go where the water goes, and phi on each changes by Bernoulli's law. So they gather in the lip by themselves.
//   - The whole repeats itself after 2 pi / K metres, which is far enough off for the wave never to know it.
// Lengths are in depths of the deep part, times in roots of (that depth / g).
//
// Written out: a line of numbers for each moment kept: "WAV1", then ints N, then doubles; see put() at the foot.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <complex.h>
typedef double complex cx;
#define MAXN 1024
#define MODES 220
static int N; static double Len, K, Deep; static cx C[MODES + 1];      // the map's series
static cx Ze[MAXN], Zd[MAXN], Zdd[MAXN], W[MAXN], Fp[MAXN]; static double Phi[MAXN], Lab[MAXN], Jump, a[MAXN], ad[MAXN], b[MAXN]; static double *M, *R1;

// ---- a small Fourier transform, for slopes along the line of nodes
static cx tw[MAXN]; static void fft(cx *v, int n, int inv) { for (int i = 1, j = 0; i < n; i++) { int bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { cx t = v[i]; v[i] = v[j]; v[j] = t; } }
  for (int len = 2; len <= n; len <<= 1) { int h = len / 2, st = n / len; for (int i = 0; i < n; i += len) for (int k = 0; k < h; k++) { cx w = inv ? conj(tw[k * st]) : tw[k * st], x = v[i + k + h] * w; v[i + k + h] = v[i + k] - x; v[i + k] += x; } } if (inv) for (int i = 0; i < n; i++) v[i] /= n; }
static double cut = 0.72;      // (how much of the finest ripples along the line is kept: they are where rounding grows)
static double keep(int m) { double r = fabs((double)m) / (N / 2); return exp(-36 * pow(r / cut < 1.6 ? r / cut : 1.6, 24)); }
// the first and second slope of a repeating function, and itself with the finest ripples taken off
static void slopes(const cx *v, cx *d1, cx *d2, cx *smooth) { static cx t[MAXN], u[MAXN]; memcpy(t, v, N * sizeof(cx)); fft(t, N, 0); for (int i = 0; i < N; i++) { int m = i < N / 2 ? i : i - N; t[i] *= keep(m); }
  if (smooth) { memcpy(smooth, t, N * sizeof(cx)); fft(smooth, N, 1); } for (int i = 0; i < N; i++) { int m = i < N / 2 ? i : i - N; if (i == N / 2) m = 0; u[i] = t[i] * I * m; } if (d2) { for (int i = 0; i < N; i++) { int m = i < N / 2 ? i : i - N; if (i == N / 2) m = 0; d2[i] = u[i] * I * m; } fft(d2, N, 1); } if (d1) { memcpy(d1, u, N * sizeof(cx)); fft(d1, N, 1); } }

// ---- the map: where a point is, and how much the map stretches there
static cx place(cx zeta, cx *slope) { cx e = cexp(I * K * (zeta + I * Deep)), p = 1, s = 0, d = 0; for (int m = 1; m <= MODES; m++) { p *= e; s += C[m] * p; d += C[m] * p * m; } if (slope) *slope = 1 + I * K * d; return zeta + s; }
static cx unplace(cx z) { cx q = z; for (int k = 0; k < 60; k++) { cx s, f = place(q, &s), d = (f - z) / s; if (cabs(d) > 0.3) d *= 0.3 / cabs(d); q -= d; if (cabs(d) < 1e-14) break; } return q; }

// ---- how fast the water goes through the surface, from how it goes along it
static int rounds = 0;
static void solve(void) {
  static double er[MAXN], ei[MAXN], mr[MAXN], mi[MAXN], rhs[MAXN]; double dS = 2 * M_PI / N, g2 = exp(2 * K * Deep);
  for (int i = 0; i < N; i++) { cx e = cexp(I * K * Ze[i]), m = cexp(I * K * conj(Ze[i])) * g2; er[i] = creal(e); ei[i] = cimag(e); mr[i] = creal(m); mi[i] = cimag(m); }
  for (int i = 0; i < N; i++) {
    double *row = M + (size_t)i * N, *ro = R1; cx q = I * (K / 2) * Zd[i]; double qr = creal(q), qi = cimag(q), xr = er[i], xi = ei[i], sum = 0;
    for (int j = 0; j < N; j++) {      // i (K/2) z' (E_j + E_i) / (E_j - E_i): the speck's own, and its mirror image's
      double dr = er[j] - xr, di = ei[j] - xi, sr = er[j] + xr, si = ei[j] + xi, d = 1 / (dr * dr + di * di + (j == i)), tr = (sr * dr + si * di) * d, ti = (si * dr - sr * di) * d;
      double Dr = mr[j] - xr, Di = mi[j] - xi, Sr = mr[j] + xr, Si = mi[j] + xi, D = 1 / (Dr * Dr + Di * Di), Tr = (Sr * Dr + Si * Di) * D, Ti = (Si * Dr - Sr * Di) * D;
      double k1 = (j != i); row[j] = dS * (k1 * (qr * ti + qi * tr) + (qr * Ti + qi * Tr)); ro[j] = dS * (k1 * (qr * tr - qi * ti) - (qr * Tr - qi * Ti)); }
    for (int j = 0; j < N; j++) sum += ro[j] * a[j]; cx bend = Zdd[i] / (2 * Zd[i]); row[i] -= dS * cimag(bend); rhs[i] = (sum + dS * (ad[i] - a[i] * creal(bend))) / M_PI; for (int j = 0; j < N; j++) row[j] /= M_PI; row[i] += 1; }
  // GMRES, from the last answer
  enum { KRY = 40 }; static double V[KRY + 1][MAXN], H[KRY + 1][KRY], cs[KRY], sn[KRY], g[KRY + 1], w[MAXN]; double r0 = 0, bn = 0; for (int i = 0; i < N; i++) { double s = 0, *row = M + (size_t)i * N; for (int j = 0; j < N; j++) s += row[j] * b[j]; V[0][i] = rhs[i] - s; r0 += V[0][i] * V[0][i]; bn += rhs[i] * rhs[i]; } r0 = sqrt(r0); bn = sqrt(bn) + 1e-30; if (r0 / bn < 1e-11) return;
  for (int i = 0; i < N; i++) V[0][i] /= r0; memset(g, 0, sizeof g); g[0] = r0; int k = 0; for (; k < KRY; k++) { for (int i = 0; i < N; i++) { double s = 0, *row = M + (size_t)i * N, *v = V[k]; for (int j = 0; j < N; j++) s += row[j] * v[j]; w[i] = s; }
    for (int q = 0; q <= k; q++) { double s = 0; for (int i = 0; i < N; i++) s += w[i] * V[q][i]; H[q][k] = s; for (int i = 0; i < N; i++) w[i] -= s * V[q][i]; } double n = 0; for (int i = 0; i < N; i++) n += w[i] * w[i]; n = sqrt(n); H[k + 1][k] = n; if (n > 0) for (int i = 0; i < N; i++) V[k + 1][i] = w[i] / n;
    for (int q = 0; q < k; q++) { double t = cs[q] * H[q][k] + sn[q] * H[q + 1][k]; H[q + 1][k] = -sn[q] * H[q][k] + cs[q] * H[q + 1][k]; H[q][k] = t; } double l = hypot(H[k][k], H[k + 1][k]); cs[k] = H[k][k] / l; sn[k] = H[k + 1][k] / l; H[k][k] = l; g[k + 1] = -sn[k] * g[k]; g[k] *= cs[k]; rounds++; if (fabs(g[k + 1]) / bn < 1e-11) { k++; break; } }
  static double y[KRY]; for (int i = k - 1; i >= 0; i--) { double s = g[i]; for (int q = i + 1; q < k; q++) s -= H[i][q] * y[q]; y[i] = s / H[i][i]; } for (int q = 0; q < k; q++) for (int i = 0; i < N; i++) b[i] += y[q] * V[q][i];
}
// everything that follows from where the specks are and what phi is on them: how each moves
static void motion(cx *dz, double *dp) {
  static cx v[MAXN], p[MAXN], d[MAXN], e[MAXN]; double x1 = Len / (2 * M_PI); for (int i = 0; i < N; i++) v[i] = Ze[i] - x1 * 2 * M_PI * i / N; slopes(v, Zd, Zdd, NULL); for (int i = 0; i < N; i++) { Zd[i] += x1; p[i] = Phi[i]; } slopes(p, d, e, NULL); for (int i = 0; i < N; i++) { a[i] = creal(d[i]) + Jump / (2 * M_PI); ad[i] = creal(e[i]); }
  solve(); for (int i = 0; i < N; i++) { cx f, Z = place(Ze[i], &f); W[i] = (a[i] + I * b[i]) / Zd[i]; Fp[i] = f; double f2 = creal(f * conj(f)); dz[i] = conj(W[i]) / f2; dp[i] = 0.5 * creal(W[i] * conj(W[i])) / f2 - cimag(Z); }
}
static void smooth(void) { static cx v[MAXN], p[MAXN]; double x1 = Len / N; for (int i = 0; i < N; i++) { v[i] = Ze[i] - x1 * i; p[i] = Phi[i]; } slopes(v, NULL, NULL, v); slopes(p, NULL, NULL, p); for (int i = 0; i < N; i++) { Ze[i] = v[i] + x1 * i; Phi[i] = creal(p[i]); } }

// ---- the nodes laid out anew along the same line, when the water has carried too many of them into the tip of the lip (or too few): closer where the line bends
// and near the crest, further apart elsewhere. What each speck was called (Lab: where it lay at first) is carried over with it.
static double ahead = 1.2, behind = 1.6; static double x_side(double x) { return x > 0 ? ahead : behind; }
static double finest = 0.012, fine = 0.05, coarse = 0.35, turn = 0.16;
static void relay(void) {
  static cx Z[MAXN], v[MAXN], d1[MAXN], d2[MAXN], zn[MAXN]; static double m[MAXN], t[MAXN], Q[MAXN + 1], pn[MAXN], ln[MAXN]; double x1 = Len / N, top = -9, xt = 0; for (int i = 0; i < N; i++) { Z[i] = place(Ze[i], NULL); v[i] = Z[i] - x1 * i; if (cimag(Z[i]) > top) { top = cimag(Z[i]); xt = creal(Z[i]); } } slopes(v, d1, d2, NULL);
  for (int i = 0; i < N; i++) { cx d = d1[i] + Len / (2 * M_PI); double l = cabs(d), k = fabs(cimag(d2[i] * conj(d))) / (l * l * l), x = (creal(Z[i]) - xt) / (x_side(creal(Z[i]) - xt)), want = fine * 1.5 + (coarse - fine) * (1 - exp(-x * x)); if (want > turn / (k + 1e-6)) want = turn / (k + 1e-6); if (want < fine * 0.5) want = fine * 0.5; m[i] = log(l / want); }
  // (how thickly they are to lie, against how they lie: in logarithms, and evened out along the line. It is worked out in lengths first, so that the evening is of the wish alone)
  for (int i = 0; i < N; i++) t[i] = m[i] - log(cabs(d1[i] + Len / (2 * M_PI))); for (int q = 0; q < 30; q++) { for (int i = 0; i < N; i++) m[i] = 0.25 * t[(i + N - 1) % N] + 0.5 * t[i] + 0.25 * t[(i + 1) % N]; memcpy(t, m, N * sizeof(double)); }
  Q[0] = 0; for (int i = 0; i < N; i++) { int j = (i + 1) % N; double w0 = exp(t[i]) * cabs(d1[i] + Len / (2 * M_PI)), w1 = exp(t[j]) * cabs(d1[j] + Len / (2 * M_PI)); Q[i + 1] = Q[i] + (w0 + w1) / 2; }
  for (int k = 0, i = 0; k < N; k++) { double want = Q[N] * k / N; while (Q[i + 1] < want) i++; double h = Q[i + 1] - Q[i], u = (want - Q[i]) / h, g0 = h / ((Q[i + 1] - (i ? Q[i - 1] : Q[N - 1] - Q[N])) / 2), g1 = h / (((i + 2 <= N ? Q[i + 2] : Q[N] + Q[1]) - Q[i]) / 2), u2 = u * u, u3 = u2 * u, s = i + (u3 - 2 * u2 + u) * g0 + (3 * u2 - 2 * u3) + (u3 - u2) * g1;
    // ten nodes round the place, and the smoothest line through them
    int b0 = (int)floor(s) - 4; cx z = 0; double p = 0, l = 0; for (int q = 0; q < 10; q++) { double w = 1; for (int r = 0; r < 10; r++) if (r != q) w *= (s - b0 - r) / (q - r); int j = b0 + q, c = 0; while (j < 0) { j += N; c--; } while (j >= N) { j -= N; c++; } z += w * (Ze[j] + c * Len); p += w * Phi[j]; l += w * (Lab[j] + c * Len); }
    zn[k] = z; pn[k] = p + Jump * (s - k) / N; ln[k] = l; }
  memcpy(Ze, zn, sizeof(cx) * N); memcpy(Phi, pn, sizeof(double) * N); memcpy(Lab, ln, sizeof(double) * N); memset(b, 0, sizeof b);
}

// ---- the hump it begins as: a solitary wave of the third order (Grimshaw, 1971), on water one deep. y from the bed
static double E = 0.4, From = 0;
static double hump(double x) { double al = sqrt(0.75 * E) * (1 - 0.625 * E + 71. / 128 * E * E), X = al * (x - From), s = 1 / cosh(X), q = tanh(X), s2 = s * s, q2 = q * q; return E * s2 - 0.75 * E * E * s2 * q2 + E * E * E * (0.625 * s2 * q2 - 101. / 80 * s2 * s2 * q2); }
static cx flow(double x, double y) { double al = sqrt(0.75 * E) * (1 - 0.625 * E + 71. / 128 * E * E), X = al * (x - From), s = 1 / cosh(X), q = tanh(X), s2 = s * s, s4 = s2 * s2, s6 = s4 * s2, y2 = y * y, y4 = y2 * y2;
  double u = E * s2 - E * E * (-0.25 * s2 + s4 + y2 * (1.5 * s2 - 2.25 * s4)) - E * E * E * (19. / 40 * s2 + 0.2 * s4 - 1.2 * s6 + y2 * (-1.5 * s2 - 3.75 * s4 + 7.5 * s6) + y4 * (-0.375 * s2 + 45. / 16 * s4 - 45. / 16 * s6));
  double v = sqrt(3 * E) * y * q * (E * s2 - E * E * (0.375 * s2 + 2 * s4 + y2 * (0.5 * s2 - 1.5 * s4)) - E * E * E * (49. / 640 * s2 - 17. / 20 * s4 - 18. / 5 * s6 + y2 * (-13. / 16 * s2 - 25. / 16 * s4 + 7.5 * s6) + y4 * (-3. / 40 * s2 + 9. / 8 * s4 - 27. / 16 * s6)));
  return u + I * v; }

static double begin = 0; static FILE *out; static int kept = 0;
static void put(double t) { double h[2] = { t, N }; fwrite(h, 8, 2, out); static double row[MAXN * 5]; for (int i = 0; i < N; i++) { cx f, Z = place(Ze[i], &f), v = conj(W[i] / f); row[i * 5] = creal(Z); row[i * 5 + 1] = cimag(Z); row[i * 5 + 2] = creal(v); row[i * 5 + 3] = cimag(v); row[i * 5 + 4] = Lab[i]; } fwrite(row, 8, N * 5, out); kept++; }
// does the lip touch the water in front of it? (two stretches of the line, far apart along it, that cross)
static cx Pz[MAXN]; static int touches(void) { for (int i = 0; i < N; i++) Pz[i] = place(Ze[i], NULL); for (int i = 0; i + 1 < N; i++) for (int j = i + 4; j + 1 < N; j++) { cx p = Pz[i], r = Pz[i + 1] - p, q = Pz[j], s = Pz[j + 1] - q; if (cabs(p - q) > cabs(r) + cabs(s)) continue; double d = creal(r) * cimag(s) - cimag(r) * creal(s); if (fabs(d) < 1e-15) continue; cx e = q - p; double t = (creal(e) * cimag(s) - cimag(e) * creal(s)) / d, u = (creal(e) * cimag(r) - cimag(e) * creal(r)) / d; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return 1; } return 0; }

int main(int argc, char **argv) {
  if (argc < 5) { fprintf(stderr, "breaker <out.bin> <height> <shallow> <slope> [nodes] [round] [after]\n"); return 2; }
  if (getenv("CUT")) cut = atof(getenv("CUT")); if (getenv("FINE")) finest = atof(getenv("FINE")); if (getenv("COARSE")) coarse = atof(getenv("COARSE")); if (getenv("TURN")) turn = atof(getenv("TURN")); E = atof(argv[2]); double h1 = atof(argv[3]), slope = atof(argv[4]); N = argc > 5 ? atoi(argv[5]) : 512; double round_ = argc > 6 ? atof(argv[6]) : 0.6, after = argc > 7 ? atof(argv[7]) : 0; out = fopen(argv[1], "wb"); if (!out) return 1;
  for (int i = 0; i < N; i++) tw[i] = cexp(-2 * M_PI * I * i / N); M = malloc(sizeof(double) * N * N); R1 = malloc(sizeof(double) * N);
  // the bed: deep, a slope up to the shelf that begins at x = 0, the shelf, and down again far behind
  double run = (1 - h1) / slope, front = 16 + 4 / sqrt(E), shelf = argc > 8 ? atof(argv[8]) : 22; Len = front + run + shelf + 10; K = 2 * M_PI / Len; From = -front * 0.5; enum { FINE = 4096 }; static double dep[FINE]; double x0 = -front, mean = 0;
  for (int i = 0; i < FINE; i++) { double s = 0, all = 0; for (int q = -24; q <= 24; q++) { double x = x0 + Len * i / FINE + q / 8.0 * round_, wgt = exp(-q * q / 128.0 * 2); if (x < x0) x += Len; if (x > x0 + Len) x -= Len; double d = x < 0 ? 1 : x < run ? 1 - slope * x : x < run + shelf ? h1 : x < run + shelf + 6 ? h1 + (1 - h1) * (x - run - shelf) / 6 : 1; s += d * wgt; all += wgt; } dep[i] = s / all; mean += dep[i] / FINE; }
  Deep = mean; for (int m = 1; m <= MODES; m++) { double A = 0, B = 0; for (int i = 0; i < FINE; i++) { double x = x0 + Len * i / FINE, d = mean - dep[i]; A += d * cos(m * K * x); B += d * sin(m * K * x); } C[m] = (B + I * A) * 2 / FINE; }
  // the nodes: close together where the wave will break, and where the hump is now; phi from the hump's own flow
  double xb = argc > 9 ? atof(argv[9]) : run * 0.9, wide = argc > 10 ? atof(argv[10]) : 2.6, thick = argc > 11 ? atof(argv[11]) : 9; static double at[FINE + 1]; at[0] = 0; for (int i = 0; i < FINE; i++) { double x = x0 + Len * (i + 0.5) / FINE, r = 1 + thick * exp(-pow((x - xb) / wide, 2)) + 1.4 * exp(-pow((x - From) / 6, 2)); at[i + 1] = at[i] + r; }
  for (int i = 0, q = 0; i < N; i++) { double want = at[FINE] * i / N; while (at[q + 1] < want) q++; double x = x0 + Len * (q + (want - at[q]) / (at[q + 1] - at[q])) / FINE, y = hump(x); Ze[i] = unplace(x + I * y); Lab[i] = x; }
  { static cx v[MAXN], d[MAXN]; double x1 = Len / N; for (int i = 0; i < N; i++) v[i] = Ze[i] - x1 * i; slopes(v, d, NULL, NULL); double s = 0; for (int i = 0; i < N; i++) { cx f, Z = place(Ze[i], &f), Zs = f * (d[i] + Len / (2 * M_PI)), w = flow(creal(Z), cimag(Z) + 1); a[i] = creal(w) * creal(Zs) + cimag(w) * cimag(Zs); s += a[i] / N; } Jump = s * 2 * M_PI; for (int i = 0; i < N; i++) v[i] = a[i] - s; fft(v, N, 0); for (int i = 0; i < N; i++) { int m = i < N / 2 ? i : i - N; v[i] = m == 0 || i == N / 2 ? 0 : v[i] / (I * m); } fft(v, N, 1); for (int i = 0; i < N; i++) Phi[i] = creal(v[i]); }

  fwrite("WAV1", 1, 4, out); fwrite(&N, 4, 1, out); static cx z0[MAXN], k1[MAXN], k2[MAXN], k3[MAXN], k4[MAXN]; static double p0[MAXN], q1[MAXN], q2[MAXN], q3[MAXN], q4[MAXN]; double t = 0, next = 0, last = 1e9; int steps = 0, over = 0; double tover = 0, ttouch = -1, v0 = 0;
  for (; steps < 6000; steps++) {
    motion(k1, q1); double most = 0, tight = 1e9, vol = 0, top = -1, xt = 0, lean = 0; for (int i = 0; i < N; i++) { cx Z = place(Ze[i], NULL), Y = place(Ze[(i + 1) % N], NULL); if (i == N - 1) Y += Len; double d = cabs(Y - Z), v = cabs(W[i] / Fp[i]); if (v > most || v != v) most = v; if (d < tight) tight = d; vol += (cimag(Z) + cimag(Y)) / 2 * (creal(Y) - creal(Z)); if (cimag(Z) > top) { top = cimag(Z); xt = creal(Z); } if (creal(Y - Z) < cimag(Z - Y)) { double l = atan2(cimag(Z - Y), creal(Y - Z)); if (l > lean) lean = l; } else if (cimag(Z) > cimag(Y)) { double l = (cimag(Z - Y)) / (creal(Y - Z)); if (atan(l) > lean) lean = atan(l); } if (!over && creal(Y) < creal(Z)) { over = 1; tover = t; } } if (!steps) v0 = vol; { double r = (lean * 180 / M_PI - 25) / 50; r = r < 0 ? 0 : r > 1 ? 1 : r; if (over) r = 1; fine = finest * (1 + 5 * (1 - r)); }      // (nodes close together only once the front of the wave stands up: the closer they are the shorter the steps have to be)
   
    if (t >= next - 1e-9) { put(t); next = t + (over ? 0.04 : top > 0 ? 0.1 : 0.1); if (getenv("SAY")) fprintf(stderr, "t %.3f  top %.3f at %.2f  front %.0f deg  fastest %.3f  tight %.4f  volume %+.1e  %s\n", t, top, xt, lean * 180 / M_PI, most, tight, vol - v0, over ? "over" : ""); }
    if (!(most < 12)) { fprintf(stderr, "it flew apart at t %.3f\n", t); break; } if (over && ttouch < 0 && touches()) { ttouch = t; put(t); fprintf(stderr, "the lip lands\n"); } if (ttouch >= 0 && t >= ttouch + after) break; if (t > 60) break; if (xt > run + shelf * 0.8) break;
    double dt = 0.9 * tight / (most > 0.5 ? most : 0.5); if (dt > 0.05) dt = 0.05; if (getenv("DT")) dt *= atof(getenv("DT")); if (t + dt > next) dt = next - t; last = dt; (void)last;
    memcpy(z0, Ze, sizeof z0); memcpy(p0, Phi, sizeof p0); for (int i = 0; i < N; i++) { Ze[i] = z0[i] + k1[i] * dt / 2; Phi[i] = p0[i] + q1[i] * dt / 2; } motion(k2, q2); for (int i = 0; i < N; i++) { Ze[i] = z0[i] + k2[i] * dt / 2; Phi[i] = p0[i] + q2[i] * dt / 2; } motion(k3, q3); for (int i = 0; i < N; i++) { Ze[i] = z0[i] + k3[i] * dt; Phi[i] = p0[i] + q3[i] * dt; } motion(k4, q4);
    for (int i = 0; i < N; i++) { Ze[i] = z0[i] + dt / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]); Phi[i] = p0[i] + dt / 6 * (q1[i] + 2 * q2[i] + 2 * q3[i] + q4[i]); } smooth(); t += dt; if (steps % 8 == 7 && t > begin) relay(); }
  fclose(out); fprintf(stderr, "%d steps, %d kept, %d rounds, upright at %.3f, lands at %.3f\n", steps, kept, rounds, tover, ttouch); return 0;
}
