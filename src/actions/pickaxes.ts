import {
  abort,
  buy,
  canEquip,
  chew,
  closetAmount,
  eat,
  equip,
  equippedItem,
  fullnessLimit,
  haveEquipped,
  haveSkill,
  Item,
  itemAmount,
  mallPrice,
  myFullness,
  myHash,
  myMeat,
  mySpleenUse,
  printHtml,
  spleenLimit,
  takeCloset,
  use,
  visitUrl,
} from "kolmafia";
import { $effect, $item, $items, $skill, $slot, get, have, sum } from "libram";

import { args } from "../args";

const PRICE_JUMP = 100_000;
// Five Finger Discount (5, skill) + pants (5) + coupon (10) + sleaze jelly (10)
const MAX_DISCOUNT_PERCENT = 30;

const PICKAXE = $item`Crimbonium pickaxe`;

type ItemSource = "alreadyActive" | "inventory" | "closet" | "mall";

type Discount = {
  item: Item;
  source: ItemSource;
  action: "use" | "chew" | "eat";
  // Mall price of item
  mallPrice: number;
  // Mall price + value of the organ
  totalCost: number;
  // When spleen is full and mojo should be used
  mojoFilter?: { source: ItemSource; mallPrice: number };
};

type Shop = {
  currentPrice: number;
  currentBasePrice: number;
  activeDiscount: number;
};

type PlannedPickaxe = {
  fullPrice: number;
  discountedPrice: number;
  fiveFingerDiscount: boolean;
  designerSweatpants?: Item;
  shouldEquipPants: boolean;
  coupon?: Discount;
  jelly?: Discount;
};

export function buyPickaxes(amount: number) {
  const pickaxeMallPrice = mallPrice(PICKAXE);
  const shop = readShop();

  let planAmount = amount;

  // Find the largest buy that works for us
  if (!args.force && pickaxeMallPrice > 0) {
    planAmount = 0;

    while (planAmount < amount) {
      const fullPrice = shop.currentBasePrice + planAmount * PRICE_JUMP;
      const bestPrice = (fullPrice * (100 - MAX_DISCOUNT_PERCENT)) / 100;

      if (bestPrice >= pickaxeMallPrice) {
        break;
      }

      planAmount++;
    }
  }

  const wanted = planPickaxes(planAmount, shop);
  let buying = wanted;

  // Iterate over the plan until we find something that we're comfortable with.
  while (
    !args.force &&
    pickaxeMallPrice > 0 &&
    buying.length > 0 &&
    totalCost(buying[buying.length - 1]) >= pickaxeMallPrice
  ) {
    buying = planPickaxes(buying.length - 1, shop);
  }

  // Print off the plan
  printPlan(amount, buying, wanted, pickaxeMallPrice);

  const meatNeeded = sum(buying, meatToSpend);

  if (meatNeeded > myMeat()) {
    printHtml(
      `<font color="red">This needs ${commas(meatNeeded)} meat but you have ${commas(myMeat())} meat</font>`,
    );
  }

  if (args.sim) {
    printHtml(
      'If this plan sounds good to you, run the command again with "!sim".',
    );

    return;
  }

  if (meatNeeded > myMeat() && !args.force) {
    abort(`Not enough meat to afford this, Use "force" if you know best.`);
  }

  const oldPants = equippedItem($slot`pants`);

  try {
    for (const pickaxe of buying) {
      buyPickaxe(pickaxe);
    }
  } finally {
    if (equippedItem($slot`pants`) !== oldPants) {
      equip($slot`pants`, oldPants);
    }
  }

  printHtml(`Bought ${buying.length} ${PICKAXE}`);
}

function planPickaxes(amount: number, shop: Shop): PlannedPickaxe[] {
  const hasFiveFinger = haveSkill($skill`Five Finger Discount`);
  const hasBlackDay = have($effect`Black Day`);
  const bothPants = $items`designer sweatpants, Travoltan trousers`;
  const wornPants = bothPants.find((pants) => haveEquipped(pants));
  const pantsToUse =
    wornPants ??
    bothPants.find((pants) => itemAmount(pants) > 0 && canEquip(pants));

  // Sleaze jelly can't be seen, so work it out from the shop's discount
  const knownPercent =
    (hasFiveFinger ? 5 : 0) + (wornPants ? 5 : 0) + (hasBlackDay ? 10 : 0);
  const hasSleazeJelly = shop.activeDiscount - knownPercent >= 10;

  const pickaxes: PlannedPickaxe[] = [];

  for (let i = 0; i < amount; i++) {
    pickaxes.push({
      fullPrice: shop.currentBasePrice + i * PRICE_JUMP,
      discountedPrice: 0,
      fiveFingerDiscount: hasFiveFinger,
      designerSweatpants: pantsToUse,
      // Pants only need equipping once
      shouldEquipPants:
        i === 0 && pantsToUse !== undefined && wornPants === undefined,
    });
  }
  const price = Math.max(mallPrice($item`post-holiday sale coupon`), 0);
  const options: Discount[] = [];

  for (const source of figureOutHowToAcquire(
    $item`post-holiday sale coupon`,
    amount,
  )) {
    options.push({
      item: $item`post-holiday sale coupon`,
      source: source,
      action: "use",
      mallPrice: price,
      totalCost: price,
    });
  }

  const coupons = chooseDiscounts(
    pickaxes,
    options,
    hasBlackDay
      ? {
          item: $item`post-holiday sale coupon`,
          source: "alreadyActive",
          action: "use",
          mallPrice: 0,
          totalCost: 0,
        }
      : undefined,
  );
  const jellies = chooseDiscounts(
    pickaxes,
    jellyOptions(amount),
    hasSleazeJelly
      ? {
          item: $item`sleaze jelly`,
          source: "alreadyActive",
          action: "use",
          mallPrice: 0,
          totalCost: 0,
        }
      : undefined,
  );

  for (let i = 0; i < pickaxes.length; i++) {
    const pickaxe = pickaxes[i];

    pickaxe.coupon = coupons[i];
    pickaxe.jelly = jellies[i];

    const percent =
      (pickaxe.fiveFingerDiscount ? 5 : 0) +
      (pickaxe.designerSweatpants ? 5 : 0) +
      (pickaxe.coupon ? 10 : 0) +
      (pickaxe.jelly ? 10 : 0);

    pickaxe.discountedPrice = Math.ceil(
      (pickaxe.fullPrice * (100 - percent)) / 100,
    );
  }

  return pickaxes;
}

function chooseDiscounts(
  pickaxes: PlannedPickaxe[],
  options: Discount[],
  active?: Discount,
): (Discount | undefined)[] {
  const chosen: (Discount | undefined)[] = pickaxes.map(() => undefined);
  let firstOpen = 0;

  // Assign any active discounts
  if (active !== undefined && pickaxes.length > 0) {
    chosen[0] = active;
    firstOpen = 1;
  }

  // Discounts are given to the last pickaxes being purchased
  let worthUsing = 0;

  while (
    worthUsing < options.length &&
    pickaxes.length - 1 - worthUsing >= firstOpen
  ) {
    const pickaxe = pickaxes[pickaxes.length - 1 - worthUsing];

    // If it's no longer worth it
    if (options[worthUsing].totalCost >= pickaxe.fullPrice / 10) {
      break;
    }

    worthUsing++;
  }

  for (let i = 0; i < worthUsing; i++) {
    chosen[pickaxes.length - worthUsing + i] = options[i];
  }

  return chosen;
}

// Sorted cheapest first
function jellyOptions(amount: number): Discount[] {
  const jellyPrice = Math.max(mallPrice($item`sleaze jelly`), 0);
  const toastPrice = Math.max(mallPrice($item`toast with sleaze jelly`), 0);
  const filterPrice = Math.max(mallPrice($item`mojo filter`), 0);
  // I forget how we value stuff properly. So lets just hardcode it in...
  const spleenValue = Math.round(get("valueOfAdventure") / 8);
  const fullnessValue = Math.round(get("valueOfAdventure") / 3);

  const availableSpleen = spleenLimit() - mySpleenUse();
  const jellySources = figureOutHowToAcquire(
    $item`sleaze jelly`,
    Math.min(amount, args.spleen),
  );
  const filterSources =
    spleenLimit() > 0
      ? figureOutHowToAcquire(
          $item`mojo filter`,
          Math.max(3 - get("currentMojoFilters"), 0),
        )
      : [];
  const options: Discount[] = [];

  for (let i = 0; i < jellySources.length; i++) {
    const jelly: Discount = {
      item: $item`sleaze jelly`,
      source: jellySources[i],
      action: "chew",
      mallPrice: jellyPrice,
      totalCost: jellyPrice + spleenValue,
    };

    if (i < availableSpleen) {
      options.push(jelly);
      continue;
    }

    // When spleen is full, need to clean
    const filterNumber = i - availableSpleen;

    if (filterNumber >= filterSources.length) {
      break;
    }

    jelly.totalCost += filterPrice;
    jelly.mojoFilter = {
      source: filterSources[filterNumber],
      mallPrice: filterPrice,
    };
    options.push(jelly);
  }

  const availableFullness = Math.min(args.food, fullnessLimit() - myFullness());
  const toastAmount = Math.min(
    amount,
    Math.floor(availableFullness / $item`toast with sleaze jelly`.fullness),
  );

  for (const source of figureOutHowToAcquire(
    $item`toast with sleaze jelly`,
    toastAmount,
  )) {
    options.push({
      item: $item`toast with sleaze jelly`,
      source: source,
      action: "eat",
      mallPrice: toastPrice,
      totalCost:
        toastPrice + $item`toast with sleaze jelly`.fullness * fullnessValue,
    });
  }

  return options.sort((a, b) => a.totalCost - b.totalCost);
}

function figureOutHowToAcquire(item: Item, amount: number): ItemSource[] {
  const inventory = itemAmount(item);
  const closet = closetAmount(item);
  const useMall = mallPrice(item) > 0;
  const sources: ItemSource[] = [];

  for (let i = 0; i < amount; i++) {
    if (i < inventory) {
      sources.push("inventory");
    } else if (i < inventory + closet) {
      sources.push("closet");
    } else if (useMall) {
      sources.push("mall");
    }
  }

  return sources;
}

function buyPickaxe(pickaxe: PlannedPickaxe) {
  if (pickaxe.shouldEquipPants && pickaxe.designerSweatpants) {
    equip($slot`pants`, pickaxe.designerSweatpants);
  }

  for (const discount of [pickaxe.coupon, pickaxe.jelly]) {
    if (discount === undefined) {
      continue;
    }

    // How much more than planned we can pay and still save meat
    const maxOverpay = pickaxe.fullPrice / 10 - discount.totalCost;

    useDiscount(discount, maxOverpay);
  }

  const shop = readShop();

  if (shop.currentPrice > pickaxe.discountedPrice) {
    abort(
      `Expected to pay ${commas(pickaxe.discountedPrice)} meat for ${PICKAXE}, but shop wants ${commas(shop.currentPrice)} meat`,
    );
  }

  const pickaxesBefore = itemAmount(PICKAXE);

  visitUrl(
    `shop.php?whichshop=unclep&action=buyitem&quantity=1&whichrow=1761&pwd=${myHash()}`,
  );

  if (itemAmount(PICKAXE) <= pickaxesBefore) {
    abort(`Failed to buy a ${PICKAXE} from Uncle P`);
  }
}

function useDiscount(discount: Discount, maxOverpay: number) {
  if (discount.source === "alreadyActive") {
    return;
  }

  if (discount.mojoFilter && mySpleenUse() > 0) {
    getItem(
      $item`mojo filter`,
      discount.mojoFilter.source,
      discount.mojoFilter.mallPrice + maxOverpay,
    );
    use(1, $item`mojo filter`);
  }

  getItem(discount.item, discount.source, discount.mallPrice + maxOverpay);

  if (discount.action === "use") {
    use(1, discount.item);
  } else if (discount.action === "chew") {
    chew(1, discount.item);
  } else {
    eat(1, discount.item);
  }
}

function getItem(item: Item, source: ItemSource, maxPrice: number) {
  if (source === "closet") {
    takeCloset(1, item);
  }

  if (
    (source === "mall" && !buy(item, 1, Math.floor(maxPrice))) ||
    itemAmount(item) < 1
  ) {
    abort(`Couldn't buy a ${item} for ${commas(maxPrice)} meat or less`);
  }
}

function printPlan(
  amount: number,
  buying: PlannedPickaxe[],
  wanted: PlannedPickaxe[],
  pickaxeMallPrice: number,
) {
  for (let i = 0; i < wanted.length; i++) {
    const isBuying = i < buying.length;
    const pickaxe = isBuying ? buying[i] : wanted[i];
    const discounts: string[] = [];

    if (pickaxe.fiveFingerDiscount) {
      discounts.push(`Five Finger Discount <font color="green">-5%</font>`);
    }

    if (pickaxe.designerSweatpants) {
      const equipText = pickaxe.shouldEquipPants
        ? `(<font color="purple">equip</font>) `
        : "";

      discounts.push(
        `${equipText}${pickaxe.designerSweatpants} <font color="green">-5%</font>`,
      );
    }

    for (const discount of [pickaxe.coupon, pickaxe.jelly]) {
      if (discount !== undefined) {
        discounts.push(discountText(discount));
      }
    }

    const number = isBuying
      ? `<b>#${i + 1}</b>`
      : `<font color="red"><b>#${i + 1}</b></font>`;

    printHtml(
      `${number} <font color="blue">${commas(pickaxe.fullPrice)} &rarr; ${commas(pickaxe.discountedPrice)}</font> ${discounts.join(", ")}`,
    );
  }

  const fullMeat = sum(buying, (pickaxe) => pickaxe.fullPrice);
  const shopMeat = sum(buying, (pickaxe) => pickaxe.discountedPrice);
  const extraCost = sum(buying, totalCost) - shopMeat;
  const saved = fullMeat - shopMeat - extraCost;

  printHtml(
    `Buying <b>${buying.length}</b> pickaxes for <font color="blue">${commas(shopMeat)} meat</font> instead of <font color="blue">${commas(fullMeat)} meat</font>. Discounts (including rough organ value) costs <font color="blue">${commas(extraCost)} meat</font>, saving <font color="blue">${commas(saved)} meat</font> overall.`,
  );

  if (buying.length < amount) {
    printHtml(
      `The remaining ${amount - buying.length} pickaxes are cheaper in mall at <font color="blue">${commas(pickaxeMallPrice)} meat</font>, buy those instead? Or provide "force"`,
    );
  }
}

function discountText(discount: Discount): string {
  if (discount.source === "alreadyActive") {
    return `${discount.item} <font color="green">-10%</font>`;
  }

  const steps: string[] = [];

  if (discount.mojoFilter) {
    addGetItemStep(
      steps,
      discount.mojoFilter.source,
      discount.mojoFilter.mallPrice,
    );
    steps.push(`<font color="purple">use mojo filter</font>`);
  }

  addGetItemStep(steps, discount.source, discount.mallPrice);
  steps.push(`<font color="purple">${discount.action}</font>`);

  return `(${steps.join(", ")}) ${discount.item} <font color="green">-10%</font>`;
}

function addGetItemStep(steps: string[], source: ItemSource, price: number) {
  if (source === "mall") {
    steps.push(
      `<font color="purple">buy</font> @ <font color="blue">${commas(price)}</font>`,
    );
  } else if (source === "closet") {
    steps.push(`<font color="purple">uncloset</font>`);
  }
}

function totalCost(pickaxe: PlannedPickaxe): number {
  return (
    pickaxe.discountedPrice +
    (pickaxe.coupon?.totalCost ?? 0) +
    (pickaxe.jelly?.totalCost ?? 0)
  );
}

// Only meat spent
function meatToSpend(pickaxe: PlannedPickaxe): number {
  let meat = pickaxe.discountedPrice;

  for (const discount of [pickaxe.coupon, pickaxe.jelly]) {
    if (discount?.source === "mall") {
      meat += discount.mallPrice;
    }

    if (discount?.mojoFilter?.source === "mall") {
      meat += discount.mojoFilter.mallPrice;
    }
  }

  return meat;
}

function readShop(): Shop {
  const page = visitUrl("shop.php?whichshop=unclep");
  const pick = page.match(/Crimbonium pickaxe<\/b>[\s\S]*?<b>([\d,]+)<\/b>/);
  const villa = page.match(/'Villa' document<\/b>[\s\S]*?<b>([\d,]+)<\/b>/);

  if (pick === null || villa === null) {
    abort(`Couldn't read the pickaxe price from Uncle P's Antiques`);
  }

  // Price of the next pickaxe, with the current discounts
  const nextPrice = parseInt(pick[1].replaceAll(",", ""));
  // Villa is always 100m, so we know what discounts are active
  const villaPrice = parseInt(villa[1].replaceAll(",", ""));
  // Combine the two numbers and get the active discounts
  const priceMultiplier = villaPrice / 100_000_000;

  return {
    currentPrice: nextPrice,
    // Rounding incase of floating points
    currentBasePrice: Math.round(nextPrice / priceMultiplier / 1000) * 1000,
    activeDiscount: Math.round(100 - priceMultiplier * 100),
  };
}

function commas(number: number, trimAt: number = 2): string {
  const str = number.toString().split(".");

  if (str.length > 1 && str[1].length > trimAt) {
    str[1] = str[1].substring(0, trimAt);
  }

  str[0] = str[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  return str.join(".");
}
