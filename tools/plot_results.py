"""Plots one session of the maze study: top: the way walked while learning, per trial in the order played, with
that trial's landmarks (moving ones in colour) and its pointing error; bottom: pointing error per trial in order
and per view.

    python tools/plot_results.py <folder or pointing csv> [--show]

A folder (e.g. your clone of navigation-data/results) -> its newest complete session. Needs matplotlib
(pip install matplotlib). Saves <session>_summary.png next to the csv. The maze comes from data/maze.json, the
landmark positions of every trial from the meta csv."""
import csv
import json
import sys
from pathlib import Path

import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle

FIRST_PERSON, BIRD = "first-person", "bird"
MAZE = json.loads((Path(__file__).resolve().parents[1] / "data" / "maze.json").read_text(encoding="utf-8"))["geometry"]
FIXED = {lm["kind"] for lm in MAZE["landmarks"]}
CHANCE = 90.0  # mean absolute error when pointing at random

INK, INK2, GRID = "#191919", "#666666", "#e4e4e4"
BLUE, ORANGE, AQUA = "#257de0", "#f47230", "#00b894"
COLORS = {FIRST_PERSON: BLUE, BIRD: ORANGE}
LABELS = {FIRST_PERSON: "first person", BIRD: "bird's-eye"}


def read(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def newest_complete(folder):
    runs = sorted(folder.glob("*_pointing.csv"), key=lambda p: p.name[-28:], reverse=True)  # by session time
    for p in runs:
        path = p.with_name(p.name.replace("_pointing", "_path"))
        if path.exists() and any(r["event"] == "end" for r in read(path)):
            return p
    sys.exit(f"No complete session in {folder}")


def landmarks(text):
    """meta csv column 'kind:x:y|kind:x:y|...' -> {kind: (x, y)}"""
    out = {}
    for part in filter(None, text.split("|")):
        kind, x, y = part.split(":")
        out[kind] = (float(x), float(y))
    return out


def draw_maze(ax, maze, where):
    for x0, y0, x1, y1 in maze["walls"]:
        ax.add_patch(Rectangle((x0, y0), x1 - x0, y1 - y0, color="#9a9a9a", lw=0))
    for kind, (x, y) in where.items():
        color = INK if kind in FIXED else AQUA  # moving landmarks in colour
        ax.plot(x, y, "s", ms=9, color=color, zorder=4)
        ax.annotate(kind, (x, y), xytext=(0, 8), textcoords="offset points",
                    ha="center", fontsize=7.5, color=color, zorder=5)
    ax.set_aspect("equal")
    ax.set_xlim(-maze["width"] / 2 - 0.5, maze["width"] / 2 + 0.5)
    ax.set_ylim(-maze["depth"] / 2 - 0.5, maze["depth"] / 2 + 0.5)
    ax.axis("off")


def mean(values):
    return sum(values) / len(values) if values else float("nan")


def main(pointing_path):
    answers = [t for t in read(pointing_path) if t["abs_error"] != ""]  # skipped questions have no answer
    path = read(pointing_path.with_name(pointing_path.name.replace("_pointing", "_path")))
    meta_path = pointing_path.with_name(pointing_path.name.replace("_pointing", "_meta"))
    fixed = {lm["kind"]: tuple(lm["position"]) for lm in MAZE["landmarks"]}
    where = {int(r["trial"]): landmarks(r["landmarks"]) for r in read(meta_path)} if meta_path.exists() else {}
    who = path[0]["participant"]
    trials = []  # (trial number, mode) in the order played
    for r in path:
        key = (int(r["trial"]), r["mode"])
        if key not in trials:
            trials.append(key)

    fig = plt.figure(figsize=(18, 8), facecolor="white")
    gs = fig.add_gridspec(2, 6, height_ratios=[1, 0.85], hspace=0.45, wspace=0.12)

    # Top: way walked while learning, per trial
    for i, (number, mode) in enumerate(trials):
        ax = fig.add_subplot(gs[0, i])
        draw_maze(ax, MAZE, where.get(number, fixed))
        learn = [r for r in path if int(r["trial"]) == number and r["phase"] == "learning"]
        if learn:
            xs, ys = [float(r["x"]) for r in learn], [float(r["y"]) for r in learn]
            ax.plot(xs, ys, color=COLORS[mode], lw=1.6, alpha=0.85, zorder=3)
            ax.plot(xs[0], ys[0], "o", ms=7, color=AQUA, mec="white", mew=1.5, zorder=6)
            t0 = float(learn[0]["time"])
            done = next((float(r["time"]) for r in learn if r["event"] == "learning_complete"), None)
            total = float(learn[-1]["time"]) - t0
            explored = f"all explored after {done - t0:.0f} s" if done else f"{float(learn[-1]['explored']):.0%} explored"
        else:
            total, explored = 0, "no learning data"
        err = mean([float(t["abs_error"]) for t in answers if int(t["trial"]) == number])
        ax.set_title(f"Trial {number}: {LABELS[mode]}\n{explored}, learning {total:.0f} s\n"
                     f"mean pointing error {err:.0f}°", fontsize=9, color=INK, loc="left")

    # Bottom left: error per trial in the order played
    ax = fig.add_subplot(gs[1, :3])
    for number, mode in trials:
        errs = [float(t["abs_error"]) for t in answers if int(t["trial"]) == number]
        ax.scatter([number] * len(errs), errs, s=14, color=COLORS[mode], alpha=0.35, zorder=3, lw=0)
        m = mean(errs)
        ax.plot(number, m, "o", ms=10, color=COLORS[mode], zorder=4)
        ax.annotate(f"{m:.0f}°", (number, m), xytext=(10, 0), textcoords="offset points", va="center",
                    fontsize=9, color=INK)
    ax.plot([n for n, _ in trials],
            [mean([float(t["abs_error"]) for t in answers if int(t["trial"]) == n]) for n, _ in trials],
            color=INK2, lw=1, zorder=2)
    ax.axhline(CHANCE, color=INK2, lw=1, ls="--", zorder=1)
    ax.text(len(trials) + 0.4, CHANCE + 3, "chance (90°)", ha="right", fontsize=8, color=INK2)
    ax.set_xticks([n for n, _ in trials])
    ax.set_xticklabels([f"{n}\n{LABELS[m]}" for n, m in trials], fontsize=8)
    ax.set_xlim(0.5, len(trials) + 0.5)
    ax.set_ylim(0, 185)
    ax.set_ylabel("absolute pointing error (°)", color=INK2, fontsize=9)
    style(ax)
    ax.set_title("Pointing error per trial, in the order played (dots: single questions, big dot: mean)",
                 fontsize=10, color=INK, loc="left")

    # Bottom right: mean error per view
    ax = fig.add_subplot(gs[1, 3:])
    overall = {mode: mean([float(t["abs_error"]) for t in answers if t["mode"] == mode]) for mode in COLORS}
    for k, (mode, m) in enumerate(overall.items()):
        ax.bar(k, m, width=0.6, color=COLORS[mode], zorder=3)
        ax.text(k, m + 3, f"{m:.0f}°", ha="center", fontsize=8, color=INK)
    ax.axhline(CHANCE, color=INK2, lw=1, ls="--", zorder=1)
    ax.set_xticks(range(len(overall)))
    ax.set_xticklabels([LABELS[m] for m in overall], fontsize=9)
    ax.set_ylim(0, 185)
    style(ax)
    ax.set_title("Mean error per view — overall: "
                 + ", ".join(f"{LABELS[m]} {e:.1f}°" for m, e in overall.items()),
                 fontsize=10, color=INK, loc="left")

    fig.suptitle(f"Participant '{who}' — {pointing_path.stem.replace('_pointing', '')}",
                 fontsize=12, color=INK, x=0.06, ha="left")
    out = pointing_path.with_name(pointing_path.name.replace("_pointing.csv", "_summary.png"))
    fig.savefig(out, dpi=130, bbox_inches="tight")
    print("Saved", out)
    if "--show" in sys.argv:
        plt.show()


def style(ax):
    ax.yaxis.grid(True, color=GRID, lw=0.8, zorder=0)
    for side in ("top", "right", "bottom"):
        ax.spines[side].set_visible(False)
    ax.spines["left"].set_color(GRID)
    ax.tick_params(colors=INK2, labelsize=8)


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args:
        sys.exit(__doc__)
    target = Path(args[0])
    main(newest_complete(target) if target.is_dir() else target)
