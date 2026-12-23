// Editorial membership is curated; all visible titles, covers, dates and links come from published posts.
export const pauses = {
  path: "/series/daily-pauses",
  title: "일상의 여백",
  description: "점심시간과 퇴근 후의 저녁, 무언가를 해내지 않아도 되는 시간을 들여다봅니다.",
  slugs: ["a-lunch-in-the-meeting-room", "a-quiet-evening-after-work"],
};
export const hasSeries = (slugs: Iterable<string>) => {
  const published = new Set(slugs);
  return pauses.slugs.filter(slug => published.has(slug)).length >= 2;
};

// The table and lunch are at the very bottom of this square photograph.
export const coverFocus = (slug: string) => slug === "a-lunch-in-the-meeting-room" ? "center bottom" : "center";
