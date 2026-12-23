// These four published Storage objects no longer exist. Keep the replacement
// assets in the deployed application until the article's DB URLs can be migrated.
const prefix = "https://bozrdjbefmxldimfhrbn.supabase.co/storage/v1/object/public/images/content/";
const replacements = [
  ["1766039004911_7scov57.jpg", "fsd.jpg", "tesla-interior", "테슬라 차량 실내"],
  ["1766039677583_5mv4jk.jpg", "car-7037130_1280.jpg", "mini-interior", "미니쿠퍼 스티어링 휠과 실내"],
  ["1766039884474_qdb4oq.jpg", "cassettes-5148645_1280.jpg", "cassette-tapes", "빈티지 카세트테이프"],
  ["1766040058631_n9028.jpg", "bmw-3342135_1280.jpg", "mini-exterior", "클래식 미니쿠퍼"],
] as const;

export function restoreArticleImages(slug: string, content: string): string {
  if (slug !== "why-drive-mini-cooper-in-tesla-era") return content;
  let result = content;
  for (const [oldFile, oldAlt, newFile, newAlt] of replacements) {
    const oldImage = `![${oldAlt}](${prefix}${oldFile})`;
    if (!result.includes(oldImage)) continue;
    result = result.replaceAll(oldImage, `![${newAlt}](/images/mini-cooper/${newFile}.jpg)`);
    if (newFile === "tesla-interior") {
      result = result.replace("출처: 코리아중앙데일리", '사진: <a href="https://www.pexels.com/photo/interior-of-a-tesla-car-17219660/">Stephen Fuller / Pexels</a>');
    }
  }
  return result;
}
