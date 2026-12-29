import { Args } from "./GrimArgs";

export const args = Args.create(
  "crimbo_26",
  "A helper script for the ol' 26 Crimbo. To use these options, you'll want to either say their name eg 'crimbohell dump' or set them to an option such as 'crimbohell targetpoi=\"Sober Demon\"'. You can also set the preferences to set those options forever. To make the script target Gem Veins, which are the only effective way to farm diamonds, use 'targetpoi=\"Gem Vein\" element=physical' and you will get about 4.5 gem diamonds per adventure.",
  {
    targetpoi: Args.strings({
      help: "Comma separated names of the POIs to visit, beware they all take adventures. Can use partial names, but only exact matches & whole words. Eg 'targetpoi=\"sober demon, meat mound\"', you can change this to a lot of POI names, do 'targetpoi=\"abc\"' if you want to see possibilities. You can do partials 'targetpoi=\"stench gems\"' instead of typing it all out.",
      aliases: ["poi"],
      default: [
        "Pile of Spooky Gems",
        "Pile of Sleaze Gems",
        "Pile of Cold Gems",
        "Pile of Hot Gems",
        "Pile of Stench Gems",
      ],
    }),
    zone: Args.string({
      help: "Initials of a room to find, eg 'pdl' for 'The Polar Dry-Ice Library'. Letters can be in any order, use * or leave one out for any letter. Or the full zone name",
    }),
    element: Args.string({
      help: "Only visit the POI in this element",
      aliases: ["ele"],
      options: [
        ["hot"],
        ["cold"],
        ["stench"],
        ["spooky"],
        ["sleaze"],
        ["none", "May not be relevant as an option"],
        ["physical"],
      ],
    }),
    demonprice: Args.number({
      help: "Max mall price of an item for 'A Sober Demon'",
      default: 100,
    }),
    buy: Args.flag({
      help: "Buy drinks for 'Sober Demon'. Prioritizes demons you already have a drink for, will batch buy the remaining drinks as needed for the turns left. Will prioritize drinks on hand in buy limit.",
    }),
    turns: Args.number({
      help: "Turns to spend, eg 'turns=100'. Use a negative number to stop at that many adventures left instead, eg 'turns=-100'. Unlimited if not set",
    }),
    nofetch: Args.flag({
      help: "If using this flag, doesn't fetch cached pile resists from https://crimbo26.lib.co.nz/piles.json or demon drinks from https://crimbo26.lib.co.nz/sober.json",
    }),
    nopick: Args.flag({
      help: "Don't require a Dwarvern mattock, Merkin digpick or Dwarvish War Mattock in the weapon slot when visiting a Gem Vein",
    }),
    nomaximize: Args.flag({
      help: "Uses what you're wearing instead of running maximizer. Res buffs are still cast",
    }),
    pickaxes: Args.number({
      help: "Buy this many crimbo pickaxes. Uses post-holiday sale coupons, [designer sweatpants/Travoltan trousers], [sleaze jelly/sleaze jelly on toast] for discounts. To execute the plan, provide '!sim'",
    }),
    food: Args.number({
      help: "The max fullness we'll use when buying pickaxes (sleaze jelly). Valued at valueOfAdventure/4, set to 0 to never eat",
      default: 20,
    }),
    spleen: Args.number({
      help: "The max spleen we'll use when buying pickaxes (sleaze jelly), uses mojo filters if needed. Valued at valueOfAdventure/4, set to 0 to never spleen. Setting to 20 means it'll chew up to 20, using mojo filters as long as total amount remains less than 20",
      default: 20,
    }),
    sim: Args.flag({
      help: "Default is true, use '!sim' to actually buy pickaxes",
      default: true,
    }),
    force: Args.flag({
      help: "Makes 'pickaxes' ignore any buyer protections, you don't have enough meat (speculation) or when script doesn't get the expected price right",
    }),
    stomach: Args.number({
      help: "Visits the elves and eats each food once, checked against your consumption history. Will fill your stomach up to this number, eg 'stomach=15'. Smallest first to fit the most in, doesn't use cleaners",
    }),
    liver: Args.number({
      help: "Visits the elves and drinks each booze once, checked against your consumption history. Will fill your liver up to this number, eg 'liver=15'. Smallest first to fit the most in, doesn't use cleaners. Will not overdrink",
    }),
    dump: Args.flag({
      help: "Dumps all known POI into crimbo26_poi_dump.tsv",
    }),
    farm: Args.string({
      help: "NOT RECOMMENDED: Basic farming of a zone (provide zone initials or name) or guard tower (full name) by spamming saucegeyser, restoring hp, and going into the same zone over and over until one of [defeat, less than 100 mp, no adventures]",
    }),
  },
);
