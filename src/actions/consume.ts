import {
  cliExecute,
  fullnessLimit,
  handlingChoice,
  haveEffect,
  haveSkill,
  inebrietyLimit,
  myAdventures,
  myFullness,
  myInebriety,
  myMeat,
  print,
  printHtml,
  refreshStatus,
  runChoice,
  sessionStorage,
  visitUrl,
} from "kolmafia";
import { $effect, $skill, sum } from "libram";

import { args } from "../args";
import { reachedTurnLimit } from "../turns";

const ELVES_URL = "https://crimbo26.lib.co.nz/elves.json";

type CrimboElf = {
  full?: number;
  drunk?: number;
  name: string;
  x: number;
  y: number;
};

function getConsumed(): Set<string> {
  const page = visitUrl("showconsumption.php");

  return new Set(
    [...page.matchAll(/descitem\([^)]*\);?['"]>(.*?)<\/a>/g)].map(
      (match) => match[1].trim(),
    ),
  );
}

function getDamnedElves(): CrimboElf[] {
  let json = sessionStorage.getItem("crimbo26DamnedElves");

  if (json === null) {
    json = visitUrl(ELVES_URL, false);
    sessionStorage.setItem("crimbo26DamnedElves", json);
  }

  return JSON.parse(json).elves;
}

function hasRoom(elf: CrimboElf): boolean {
  return (
    myFullness() + (elf.full ?? 0) <=
      Math.min(args.stomach ?? 0, fullnessLimit()) &&
    myInebriety() + (elf.drunk ?? 0) <=
      Math.min(args.liver ?? 0, inebrietyLimit())
  );
}

function visitElf(elf: CrimboElf) {
  print(`Will consume ${elf.name} at ${elf.x},${elf.y}`, "blue");

  visitUrl("crimbo26.php?action=leave", false);

  // Buff ode if needed
  if (
    haveSkill($skill`Ode to Booze`) &&
    elf.drunk &&
    elf.drunk > haveEffect($effect`Ode to Booze`)
  ) {
    print("Seeems like we need some ode to booze", "blue");
    cliExecute("cast ode to booze");
  }

  visitUrl(`crimbo26.php?action=poi&pos=${elf.x},${elf.y}`, false);

  if (!handlingChoice()) {
    throw new Error(`No choice from the elf at ${elf.x},${elf.y}`);
  }

  runChoice(1);
  // Leave, just incase.
  visitUrl("crimbo26.php?action=leave", false);
  // Because I'm not checking
  refreshStatus();
}

export function consumeElves() {
  const elves = getDamnedElves();
  const consumed = getConsumed();

  if (!consumed.size) {
    throw new Error(`Consumption history is empty, something went wrong.`);
  }

  // Sort smallest first
  elves.sort(
    (a, b) => (a.full ?? 0) + (a.drunk ?? 0) - (b.full ?? 0) - (b.drunk ?? 0),
  );

  for (const elf of elves) {
    if (myAdventures() <= 0) {
      print(`Not continuing, you're out of adventures.`, "red");
      return;
    }

    if (myMeat() <= 500) {
      print(
        `You probably can't afford this, not continuing. Need at least 500 meat on hand.`,
        "red",
      );
      return;
    }

    if (reachedTurnLimit()) {
      print(`Reached turn limit of ${args.turns}`, "blue");
      return;
    }

    const state = `${myFullness()}|${myInebriety()}`;

    if (!consumed.has(elf.name) && hasRoom(elf)) {
      visitElf(elf);

      if (state === `${myFullness()}|${myInebriety()}`) {
        throw new Error(
          `Something went wrong, we didn't consume the elf at ${elf.x},${elf.y} for ${elf.name} with F:${elf.full ?? 0} and D:${elf.drunk ?? 0}`,
        );
      }
      consumed.add(elf.name);
    }
  }

  const items = [...new Map(elves.map((elf) => [elf.name, elf])).values()];
  const foods = items.filter((elf) => elf.full);
  const drinks = items.filter((elf) => elf.drunk);
  const uneaten = foods.filter((elf) => !consumed.has(elf.name));
  const undrunk = drinks.filter((elf) => !consumed.has(elf.name));
  const fullLeft = sum(uneaten, (elf) => elf.full ?? 0);
  const drunkLeft = sum(undrunk, (elf) => elf.drunk ?? 0);

  printHtml(`<font color="blue">Done consuming elves.</font>`);
  printHtml(
    `<font color="blue">You've eaten <font color="purple">${foods.length - uneaten.length} / ${foods.length}</font> foods, the remaining foods need <font color="purple">${fullLeft}</font> stomach total. You have <font color="purple">${myFullness()} / ${fullnessLimit()}</font> stomach.</font>`,
  );
  printHtml(
    `<font color="blue">You've drunk <font color="purple">${drinks.length - undrunk.length} / ${drinks.length}</font> boozes, the remaining boozes need <font color="purple">${drunkLeft}</font> liver total. You have <font color="purple">${myInebriety()} / ${inebrietyLimit()}</font> liver.</font>`,
  );
}
