/**
 * Ehab Jasser — turn a product's tags into fragrance notes for the 3D stage.
 * The merchant tags a product in Salla with its notes (Arabic or English, e.g.
 * "برغموت", "ورد بلغاري", "Sandalwood"); each tag that names a known note becomes
 * a 3D object orbiting the bottle. Tags that are not notes are ignored.
 */
export interface StageNote {
  /** model id (see models.ts) */
  id: string;
  /** the merchant's own wording, shown on hover */
  label: string;
}

// Most specific first: "ورد بلغاري" must win over "ورد".
const WORDS: [string, string[]][] = [
  ['oudoil', ['دهن عود', 'دهن العود', 'oud oil']],
  ['rosewood', ['خشب الورد', 'rosewood', 'rose wood']],
  ['centifolia', ['سنتيفوليا', 'centifolia', 'ورد مايو', 'may rose']],
  ['bulgarian', ['ورد بلغاري', 'الورد البلغاري', 'bulgarian rose', 'damask', 'دمشقي', 'طائفي', 'taif']],
  ['whiterose', ['ورد ابيض', 'ورود بيضاء', 'ورد أبيض', 'white rose']],
  ['rummusk', ['مسك الروم', 'rum musk']],
  ['grapefruit', ['جريب فروت', 'جريبفروت', 'grapefruit']],
  ['mandarin', ['يوسفي', 'ماندرين', 'يوسف افندي', 'mandarin', 'tangerine', 'clementine']],
  ['bergamot', ['برغموت', 'برجموت', 'bergamot', 'ليمون', 'lemon', 'citrus', 'حمضيات']],
  ['jasmine', ['ياسمين', 'فل', 'jasmine']],
  ['iris', ['سوسن', 'ايريس', 'orris', 'iris']],
  ['patchouli', ['باتشولي', 'باتشول', 'patchouli']],
  ['sandalwood', ['صندل', 'sandalwood', 'sandal']],
  ['cedar', ['ارز', 'أرز', 'cedar']],
  ['berries', ['توت', 'berry', 'berries']],
  ['musk', ['مسك', 'musk']],
  ['amber', ['عنبر', 'amber', 'ambergris']],
  ['spices', ['توابل', 'بهارات', 'spice', 'spices', 'هيل', 'cardamom', 'فلفل', 'pepper']],
  ['oud', ['عود', 'oud', 'agarwood']],
  ['powder', ['بودر', 'بودرة', 'powder', 'powdery']],
  ['lavender', ['لافندر', 'خزامى', 'lavender']],
  ['cinnamon', ['قرفة', 'cinnamon']],
  ['ghada', ['غضا', 'ghada']],
  ['tobacco', ['توباكو', 'تبغ', 'tobacco']],
  ['vanilla', ['فانيليا', 'فانيلا', 'vanilla']],
  ['saffron', ['زعفران', 'saffron']],
  ['incense', ['بخور', 'incense', 'bakhoor', 'bukhoor']],
  ['frankincense', ['لبان', 'frankincense', 'olibanum']],
  ['tonka', ['تونكا', 'tonka']],
  ['rose', ['ورد', 'rose']],
];

/** Lowercase, drop Arabic diacritics / tatweel, unify alef forms and taa marbuta. */
export function normalise(s: string) {
  return ` ${s
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `;
}

/** The note a single tag names, or null. Matches whole words, with or without "ال". */
export function noteFor(tag: string): string | null {
  const t = normalise(tag);
  for (const [id, words] of WORDS) {
    for (const w of words) {
      const n = normalise(w).trim();
      if (t.includes(` ${n} `) || t.includes(` ال${n} `)) return id;
    }
  }
  return null;
}

/** Known notes among the tags, in the merchant's order, without repeats. */
export function notesFromTags(tags: (string | undefined | null)[]): StageNote[] {
  const seen = new Set<string>();
  const out: StageNote[] = [];
  for (const raw of tags) {
    if (!raw) continue;
    const id = noteFor(raw);
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push({ id, label: raw.trim() });
    }
  }
  return out;
}
