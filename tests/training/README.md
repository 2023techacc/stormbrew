# Training the fight model

The planned player (`tests/helpers/plannedRun.ts`) chooses cards, relics, shops
and paths by asking a small neural network what the fights ahead would cost a
run. The network is `tests/helpers/fightModel.json`. Train it again after
changing cards, relics, enemies, weather levels or balance: adding or removing
content makes it refuse to load, but a changed number doesn't.

The network sees how many partners a few cards have in the deck. Add a new card
that builds on others to `BUILDS_ON` in `tests/helpers/fightFeatures.ts`.

You need Python with numpy and scikit-learn. On four cores it takes about 40
minutes.

1. Build the fight maker, and make fights with random decks (seeds must differ):

   ```bash
   npx vite build --ssr tests/training/makeFights.ts --outDir /tmp/fights --emptyOutDir
   ```

   ```bash
   for k in 1 2 3 4; do node /tmp/fights/makeFights.js /tmp/fights/a$k.txt $k 9 & done; wait
   ```

2. Train a first model:

   ```bash
   python3 tests/training/trainFights.py /tmp/fights/first.json /tmp/fights/a?.txt
   ```

3. Make fights with the decks that model builds, and train on everything:

   ```bash
   for k in 5 6 7 8; do node /tmp/fights/makeFights.js /tmp/fights/b$k.txt $k 18 /tmp/fights/first.json & done; wait
   ```

   ```bash
   python3 tests/training/trainFights.py tests/helpers/fightModel.json /tmp/fights/a?.txt /tmp/fights/b?.txt
   ```

   It trains three networks and saves their average: the same fights gave single
   networks that won 36% and 49% of runs, by luck alone.

4. Check that it plays at least as well as before, on the same seeds. A better
   fit (R2) doesn't always make a better player, and it can be worse:

   ```bash
   PLAYER=planned RUNS=200 npm run balance
   ```

## Measuring cards and relics

`measureContent.ts` plays the same fights with and without each card or relic.
Use it before and after a balance change (10 minutes on four cores gives about
±0.5 HP; name single ids to measure only those):

```bash
npx vite build --ssr tests/training/measureContent.ts --outDir /tmp/measure --emptyOutDir
```

```bash
for k in 1 2 3 4; do node /tmp/measure/measureContent.js /tmp/measure/c$k.txt $k 10 cards boss & done; wait
```

```bash
python3 tests/training/measureContent.py /tmp/measure/c?.txt
```
