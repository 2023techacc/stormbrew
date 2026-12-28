"""Trains the fight model on the fights from makeFights.ts and writes it as JSON.

Usage: python3 trainFights.py model.json fights1.txt fights2.txt ...
Needs numpy and scikit-learn. See README.md.
"""
import json
import sys

import numpy as np
from sklearn.linear_model import Ridge

out, files = sys.argv[1], sys.argv[2:]
rng = np.random.default_rng(1)

names, rows, y = None, [], []
for path in files:
    with open(path) as f:
        header = f.readline().strip().split(",")
        assert names in (None, header), f"{path} has other features"
        names = header
        for line in f:
            won, lost, potions, left, *features = line.split()
            x = np.zeros(len(names), np.float32)
            for pair in features:
                i, v = pair.split(":")
                x[int(i)] = float(v)
            rows.append(x)
            # A potion is worth about 5 HP. A lost fight would have cost more HP than there was.
            y.append((float(lost) + 5 * float(potions) + 60 * float(left), 1 - float(won)))
X, Y = np.array(rows), np.array(y, np.float32)
order = rng.permutation(len(X))
X, Y = X[order], Y[order]
held = max(500, len(X) // 8)
Xv, Yv, Xt, Yt = X[:held], Y[:held], X[held:], Y[held:]

SCALE = 20.0  # HP lost, in units that are easy to learn
sizes = [len(names), 48, 24, 2]
NETS = 3


def train(seed, Xt, Yt, Xv, Yv, epochs=60, decay=2e-3):
    rng = np.random.default_rng(seed)
    P = []
    for a, b in zip(sizes, sizes[1:]):
        P += [rng.normal(0, np.sqrt(2 / min(a, 40)), (a, b)).astype(np.float32) * (0.3 if a == sizes[0] else 1), np.zeros(b, np.float32)]
    M, V, step = [np.zeros_like(p) for p in P], [np.zeros_like(p) for p in P], 0
    avg = [p.copy() for p in P]

    def forward(X, P):
        h1 = np.maximum(X @ P[0] + P[1], 0)
        h2 = np.maximum(h1 @ P[2] + P[3], 0)
        return h1, h2, h2 @ P[4] + P[5]

    best = (1e9, None)
    for epoch in range(epochs):
        lr = 2e-3 * (1 - epoch / epochs) + 1e-5
        for idx in np.array_split(rng.permutation(len(Xt)), max(1, len(Xt) // 128)):
            x, y = Xt[idx], Yt[idx]
            h1, h2, o = forward(x, P)
            p = 1 / (1 + np.exp(-o[:, 1]))
            # Huber loss for the cost, log loss for losing.
            g = np.stack([np.clip(o[:, 0] - y[:, 0] / SCALE, -1, 1), p - y[:, 1]], 1) / len(idx)
            g2 = (g @ P[4].T) * (h2 > 0)
            g1 = (g2 @ P[2].T) * (h1 > 0)
            G = [x.T @ g1, g1.sum(0), h1.T @ g2, g2.sum(0), h2.T @ g, g.sum(0)]
            step += 1
            for i in range(6):
                M[i] = 0.9 * M[i] + 0.1 * G[i]
                V[i] = 0.999 * V[i] + 0.001 * G[i] ** 2
                P[i] = P[i] - lr * (M[i] / (1 - 0.9**step) / (np.sqrt(V[i] / (1 - 0.999**step)) + 1e-8) + (decay * 10 * P[i] if P[i].ndim == 2 else 0))
                avg[i] = 0.998 * avg[i] + 0.002 * P[i]
        o = forward(Xv, avg)[2]
        loss = report(o)[0]
        if loss < best[0]:
            best = (loss, [p.copy() for p in avg])
    return best[1], forward(Xv, best[1])[2]


def report(o):
    cost, p = o[:, 0] * SCALE, np.clip(1 / (1 + np.exp(-o[:, 1])), 1e-4, 1 - 1e-4)
    r2 = 1 - ((cost - Yv[:, 0]) ** 2).mean() / Yv[:, 0].var()
    log = -(Yv[:, 1] * np.log(p) + (1 - Yv[:, 1]) * np.log(1 - p)).mean()
    return log - r2, r2, log


ridge = Ridge(alpha=30).fit(Xt, Yt[:, 0])
base = Yt[:, 1].mean()
print(f"{len(X)} fights, {base:.1%} lost, {Y[:, 0].mean():.1f} HP on average")
print(f"straight line: R2 {ridge.score(Xv, Yv[:, 0]):.3f}; always guessing the average: log loss {-(Yv[:,1].mean()*np.log(base)+(1-Yv[:,1].mean())*np.log(1-base)):.3f}")
# The average of a few networks: one alone can make a good or a bad player by luck.
nets = []
for seed in range(1, NETS + 1):
    P, o = train(seed, Xt, Yt, Xv, Yv)
    _, r2, log = report(o)
    print(f"network {seed}: R2 {r2:.3f}, log loss {log:.3f}", flush=True)
    nets.append((P, o))
_, r2, log = report(sum(o for _, o in nets) / NETS)
print(f"together: R2 {r2:.3f}, log loss {log:.3f}")

r = lambda a: [[float(f"{v:.4g}") for v in row] for row in a]
vec = lambda a: r([a])[0]
# Side by side in one network, they give their average.
stack = lambda i: np.concatenate([P[i] for P, _ in nets], axis=-1)
w2 = np.zeros((sizes[1] * NETS, sizes[2] * NETS), np.float32)
for k, (P, _) in enumerate(nets):
    w2[k * sizes[1] : (k + 1) * sizes[1], k * sizes[2] : (k + 1) * sizes[2]] = P[2]
w3 = np.concatenate([P[4] for P, _ in nets]).T / NETS
b3 = sum(P[5] for P, _ in nets) / NETS
w3[0] *= SCALE; b3[0] *= SCALE
json.dump({"names": names, "w1": r(stack(0).T), "b1": vec(stack(1)), "w2": [[v or 0 for v in row] for row in r(w2.T)], "b2": vec(stack(3)), "w3": r(w3), "b3": vec(b3)}, open(out, "w"), separators=(",", ":"))
