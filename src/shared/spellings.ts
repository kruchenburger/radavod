// Approximate search spellings only. Never infer a translation or change a stored form.
const latin: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "h",
  ґ: "g",
  д: "d",
  ж: "ž",
  з: "z",
  и: "i",
  і: "i",
  й: "j",
  к: "k",
  л: "ł",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ў: "ŭ",
  ф: "f",
  х: "ch",
  ц: "c",
  ч: "č",
  ш: "š",
  щ: "šč",
  ъ: "",
  ы: "y",
  ь: "",
  э: "e",
};
const polish: Record<string, string> = {
  в: "w",
  г: "g",
  ж: "ż",
  ў: "ł",
  ч: "cz",
  ш: "sz",
  щ: "szcz",
};
const vowels: Record<string, string> = { е: "e", ё: "o", ю: "u", я: "a" };

function romanize(name: string, pl: boolean) {
  return name.replace(/[а-яёіўґ]/giu, (letter: string, index: number) => {
    const key = letter.toLowerCase();
    const next = name[index + 1]?.toLowerCase() ?? "";
    const previous = name[index - 1]?.toLowerCase() ?? "";
    let value = (pl ? polish[key] : undefined) ?? latin[key] ?? key;
    if (key === "л" && /[еёіюяьи]/u.test(next)) value = "l";
    if (vowels[key]) {
      const prefix = previous === "л" ? "" : /[бвгґджзкмнпрстфхцчшщ]/u.test(previous) ? "i" : "j";
      value = prefix + vowels[key];
    }
    return key === letter ? value : value.charAt(0).toUpperCase() + value.slice(1);
  });
}

export function spellings(name: string) {
  const modern = name
    .replace(/[ъЪ](?!\p{L})/gu, "")
    .replace(
      /[ѢѣІіѲѳ]/gu,
      (letter) => ({ Ѣ: "Е", ѣ: "е", І: "И", і: "и", Ѳ: "Ф", ѳ: "ф" })[letter] ?? letter,
    );
  return [...new Set([name, modern, romanize(modern, false), romanize(modern, true)])];
}
