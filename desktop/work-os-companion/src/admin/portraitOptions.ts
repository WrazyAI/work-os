// Preview-only options. Only synthetic members are stored in this browser.
export const palettes = {
  skin: { walnut:"#673d30", chestnut:"#90492e", mahogany:"#ad6341", caramel:"#ca8050", honey:"#dc9965", sand:"#efaf78", peach:"#f5bf9a", ivory:"#ffdac0" },
  ink: { black:"#201e1b", espresso:"#513528", brown:"#855033", copper:"#b85d32", gold:"#dda94b", silver:"#acaca4", snow:"#f6f2e6", plum:"#814477" },
  shirt: { cobalt:"#354ce1", charcoal:"#242521", cream:"#fffdf1", pine:"#167760", coral:"#fa623d", rose:"#db5989", violet:"#7852be", denim:"#3778ac" },
  paper: { lime:"#d6fc72", apricot:"#ffd2bd", lilac:"#dad8ff", sky:"#a7dafa", butter:"#ffe39b", mint:"#c9e9c4", pink:"#fbc2cb", stone:"#e2dfd7" }
} as const;

export const features = {
  hair:["Curls","Crop","Sweep","Bob","Long","Bun","Coils","Bald"],
  face:["Oval","Round","Square"],
  smile:["Smile","Grin","Neutral"],
  beard:["None","Moustache","Goatee","Full"],
  glasses:["None","Round","Square","Sun"],
  earrings:["None","Studs","Hoops","Drops"],
} as const;

export type MemberPortrait = {
  [K in keyof typeof palettes]: keyof typeof palettes[K]
} & {
  [K in keyof typeof features]: typeof features[K][number]
};

export const starterPortrait: MemberPortrait = {
  skin:"chestnut", ink:"black", shirt:"cobalt", paper:"lime", hair:"Curls", face:"Oval",
  smile:"Smile", beard:"None", glasses:"None", earrings:"Drops",
};

export function readPortrait(value: unknown): MemberPortrait | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const obj = value as Record<string, unknown>;
  if (Object.keys(obj).length !== Object.keys(starterPortrait).length) return null;
  for (const [key, colors] of Object.entries(palettes)) {
    const color = obj[key];
    if (typeof color !== "string" || !Object.hasOwn(colors, color)) return null;
  }
  for (const [key, options] of Object.entries(features)) {
    const option = obj[key];
    if (typeof option !== "string" || !(options as readonly string[]).includes(option)) return null;
  }
  return value as MemberPortrait;
}
