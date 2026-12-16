export type WikiSummary = {
  title: string;
  extract: string;
  url: string;
  lang: 'th' | 'en';
};

const ALIASES: Record<string, string[]> = {
  ดอยสุเทพ: ['วัดพระธาตุดอยสุเทพ', 'Doi Suthep'],
  วัดพระธาตุดอยสุเทพ: ['Wat Phra That Doi Suthep'],
  ถนนคนเดินวันอาทิตย์: ['ถนนคนเดินเชียงใหม่', 'Chiang Mai Sunday Walking Street'],
  อุทยานดอยอินทนนท์: ['ดอยอินทนนท์', 'Doi Inthanon National Park'],
  วัดพระแก้ว: ['วัดพระศรีรัตนศาสดาราม', 'Wat Phra Kaew'],
  ตลาดนัดจตุจักร: ['จตุจักร', 'Chatuchak Weekend Market'],
  เกาะพีพี: ['หมู่เกาะพีพี', 'Ko Phi Phi'],
  อ่าวไร่เลย์: ['Railay Beach', 'อ่าวไร่เลย์'],
  วัดร่องขุ่น: ['Wat Rong Khun'],
  ทะเลบัวแดง: ['บึงบัวแดง', 'Red Lotus Sea'],
  บ้านเชียง: ['Ban Chiang'],
  ผาแต้ม: ['อุทยานแห่งชาติผาแต้ม', 'Pha Taem National Park'],
  อุทยานแห่งชาติผาแต้ม: ['Pha Taem National Park'],
  พระธาตุพนม: ['Phra That Phanom'],
  พระปฐมเจดีย์: ['Phra Pathommachedi'],
  ตลาดน้ำดำเนินสะดวก: ['Damnoen Saduak Floating Market'],
  ตลาดน้ำอัมพวา: ['Amphawa Floating Market'],
  เกาะสมุย: ['Ko Samui'],
  เกาะพะงัน: ['Ko Pha Ngan'],
  เกาะช้าง: ['Ko Chang'],
  เกาะเสม็ด: ['Ko Samet'],
  เกาะหลีเป๊ะ: ['Ko Lipe'],
  พัทยา: ['Pattaya'],
  หาดป่าตอง: ['Patong Beach'],
  อ่าวพังงา: ['Phang Nga Bay'],
  เกาะเจมส์บอนด์: ['เขาพิงกัน', 'Khao Phing Kan'],
  ปราสาทหินพนมรุ้ง: ['Phanom Rung Historical Park'],
  เขาค้อ: ['Khao Kho'],
  ภูกระดึง: ['Phu Kradueng National Park'],
};

async function fetchLang(title: string, lang: 'th' | 'en'): Promise<WikiSummary | null> {
  const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    type?: string;
    title?: string;
    extract?: string;
    content_urls?: { desktop?: { page?: string } };
    coordinates?: unknown;
  };
  if (data.type === 'disambiguation') return null;
  const extract = (data.extract || '').trim();
  if (!extract) return null;
  return {
    title: data.title || title,
    extract,
    url: data.content_urls?.desktop?.page || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title)}`,
    lang,
  };
}

export async function fetchWikiSummary(
  placeTitle: string,
  provinceNameTh?: string,
): Promise<WikiSummary | null> {
  const candidates = [
    placeTitle,
    ...(ALIASES[placeTitle] || []),
    provinceNameTh ? `${placeTitle} (${provinceNameTh})` : '',
    provinceNameTh ? `${placeTitle} จังหวัด${provinceNameTh}` : '',
  ].filter(Boolean);

  for (const title of candidates) {
    const th = await fetchLang(title, 'th');
    if (th) return th;
  }
  for (const title of candidates) {
    const en = await fetchLang(title, 'en');
    if (en) return en;
  }
  return null;
}
