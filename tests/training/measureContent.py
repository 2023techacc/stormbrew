"""Sums up measureContent.ts: HP saved per fight by each card or relic, best first.

Usage: python3 measureContent.py content1.txt content2.txt ...
"""
import collections
import statistics as st
import sys

BOSS = ["stormVow", "skyAnchor", "philosophersStone", "grandGrimoire", "bottomlessFlask", "thunderDrum"]
fights = collections.defaultdict(dict)
for path in sys.argv[1:]:
    for line in open(path):
        fight, act, item, cost = line.split()
        fights[fight][item] = float(cost)
        fights[fight]["act"] = int(act)
saved = collections.defaultdict(list)
for f in fights.values():
    for item, cost in f.items():
        if item not in ("-", "noBoss", "act"):
            saved[item].append((f["act"], (f["noBoss"] if item in BOSS else f["-"]) - cost))
print(f"{len(fights)} fights; HP saved per fight (± 95%), then by act")
mean = lambda v: st.mean(v) if v else float("nan")
for item, v in sorted(saved.items(), key=lambda kv: -mean([x for _, x in kv[1]])):
    all_ = [x for _, x in v]
    err = 1.96 * st.stdev(all_) / len(all_) ** 0.5 if len(all_) > 1 else 0
    print(f"{item:22} {mean(all_):6.2f} ±{err:.2f}   " + "  ".join(f"{mean([x for a, x in v if a == act]):6.2f}" for act in (1, 2, 3)))
